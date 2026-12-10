import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';

import { decryptSecret, encryptSecret } from '../../lib/token-crypto';
import { SupabaseService } from '../../supabase/supabase.service';
import {
  normalizePlanSlug,
  planIncludesCopiPro,
} from '../organizations/organization-feature-flags.util';
import { OpenAiAdminClient } from './openai-admin.client';
import {
  DEFAULT_MONTHLY_SPEND_LIMIT_USD,
  defaultSpendLimitUsdForPlan,
  openAiServiceAccountName,
  type OrganizationLlmCredentialRow,
  type OrganizationLlmCredentialStatusDto,
} from './organization-llm-credentials.types';

const CACHE_TTL_MS = 60_000;

@Injectable()
export class OrganizationLlmCredentialsService implements OnModuleInit {
  private readonly logger = new Logger(OrganizationLlmCredentialsService.name);
  private readonly keyCache = new Map<string, { expiresAt: number; value: string }>();

  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly openAiAdminClient: OpenAiAdminClient,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.reconcileOutdatedSpendLimits();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`OpenAI spend-limit reconcile on startup failed: ${message}`);
    }
  }

  private async reconcileOutdatedSpendLimits(): Promise<void> {
    if (!this.openAiAdminClient.isConfigured()) {
      return;
    }
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organization_llm_credentials')
      .select('*')
      .eq('provider', 'openai')
      .eq('status', 'active');
    if (error) {
      this.logger.error(`Failed to list LLM credentials for spend reconcile: ${error.message}`);
      return;
    }
    for (const row of (data ?? []) as OrganizationLlmCredentialRow[]) {
      if (Number(row.monthly_spend_limit_usd) === DEFAULT_MONTHLY_SPEND_LIMIT_USD) {
        continue;
      }
      await this.reconcileActiveCredential(row);
    }
  }

  async getStatus(organizationId: string): Promise<OrganizationLlmCredentialStatusDto> {
    const loaded = await this.findRow(organizationId);
    if (!loaded) {
      return {
        lastError: null,
        monthlySpendLimitUsd: null,
        openaiProjectId: null,
        provisionedAt: null,
        status: 'missing',
      };
    }

    const row = await this.reconcileActiveCredential(loaded);

    return {
      lastError: row.last_error,
      monthlySpendLimitUsd:
        row.monthly_spend_limit_usd == null ? null : Number(row.monthly_spend_limit_usd),
      openaiProjectId: row.openai_project_id,
      provisionedAt: row.provisioned_at,
      status: row.status,
    };
  }

  /**
   * Dedicated encrypted key when active; otherwise shared OPENAI_API_KEY (may be empty).
   * Paused / archived orgs get no key (including shared fallback).
   */
  async getApiKeyForOrganization(organizationId: string): Promise<string | null> {
    if (await this.isOrganizationBlockedFromLlm(organizationId)) {
      this.keyCache.delete(organizationId);
      return null;
    }

    const cached = this.keyCache.get(organizationId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    const row = await this.findRow(organizationId);
    if (row?.status === 'active' && row.api_key_encrypted) {
      try {
        const decrypted = decryptSecret(
          row.api_key_encrypted,
          process.env.BAAS_TOKEN_ENCRYPTION_KEY,
        ).trim();
        if (decrypted) {
          this.keyCache.set(organizationId, {
            expiresAt: Date.now() + CACHE_TTL_MS,
            value: decrypted,
          });
          return decrypted;
        }
      } catch (error) {
        this.logger.error(
          `Failed to decrypt LLM key for org ${organizationId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    const shared = process.env.OPENAI_API_KEY?.trim() || null;
    if (shared) {
      this.keyCache.set(organizationId, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        value: shared,
      });
    }
    return shared;
  }

  async provision(params: {
    actorUserId: string;
    organizationId: string;
  }): Promise<OrganizationLlmCredentialStatusDto> {
    if (!this.openAiAdminClient.isConfigured()) {
      throw new ServiceUnavailableException(
        'OPENAI_ADMIN_KEY no está configurada en el API. Agregala en Railway para provisionar claves.',
      );
    }

    if (!process.env.BAAS_TOKEN_ENCRYPTION_KEY?.trim()) {
      throw new ServiceUnavailableException(
        'BAAS_TOKEN_ENCRYPTION_KEY is required to store OpenAI keys.',
      );
    }

    const org = await this.loadOrgWithPlan(params.organizationId);
    if (!planIncludesCopiPro(org.planSlug)) {
      throw new BadRequestException(
        'Solo se pueden provisionar claves OpenAI para planes Pro o Enterprise.',
      );
    }

    const spendLimitUsd = defaultSpendLimitUsdForPlan(org.planSlug);
    const accountName = openAiServiceAccountName(org.name);
    const existing = await this.findRow(params.organizationId);
    if (existing?.status === 'active' && existing.api_key_encrypted) {
      await this.alignActiveCredential({
        accountName,
        organizationId: params.organizationId,
        row: existing,
        spendLimitUsd,
      });
      return this.getStatus(params.organizationId);
    }

    const client = this.supabaseService.getServiceRoleClient();
    const projectName = accountName;

    await client.from('organization_llm_credentials').upsert(
      {
        last_error: null,
        monthly_spend_limit_usd: spendLimitUsd,
        organization_id: params.organizationId,
        provider: 'openai',
        provisioned_by_user_id: params.actorUserId,
        status: 'pending',
      },
      { onConflict: 'organization_id,provider' },
    );

    try {
      const project = await this.openAiAdminClient.createProject(projectName);
      const serviceAccount = await this.openAiAdminClient.createProjectServiceAccount({
        name: accountName,
        projectId: project.id,
        spendLimitUsd,
      });
      const apiKeyValue = serviceAccount.api_key?.value?.trim();
      if (!apiKeyValue) {
        throw new Error('OpenAI did not return a service-account API key');
      }

      await this.openAiAdminClient.setProjectSpendLimit({
        projectId: project.id,
        thresholdUsd: spendLimitUsd,
      });
      if (serviceAccount.api_key?.id) {
        await this.openAiAdminClient.setApiKeySpendLimit({
          apiKeyId: serviceAccount.api_key.id,
          projectId: project.id,
          thresholdUsd: spendLimitUsd,
        });
      }

      const encrypted = encryptSecret(apiKeyValue, process.env.BAAS_TOKEN_ENCRYPTION_KEY);
      const { error } = await client
        .from('organization_llm_credentials')
        .update({
          api_key_encrypted: encrypted,
          last_error: null,
          monthly_spend_limit_usd: spendLimitUsd,
          openai_api_key_id: serviceAccount.api_key?.id ?? null,
          openai_project_id: project.id,
          openai_service_account_id: serviceAccount.id,
          provisioned_at: new Date().toISOString(),
          provisioned_by_user_id: params.actorUserId,
          status: 'active',
        })
        .eq('organization_id', params.organizationId)
        .eq('provider', 'openai');

      if (error) {
        throw new Error(error.message);
      }

      this.keyCache.delete(params.organizationId);
      this.logger.log(
        `Provisioned OpenAI project ${project.id} for org ${params.organizationId} (limit $${spendLimitUsd}/mo)`,
      );
      return this.getStatus(params.organizationId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await client
        .from('organization_llm_credentials')
        .update({
          last_error: message.slice(0, 1000),
          status: 'failed',
        })
        .eq('organization_id', params.organizationId)
        .eq('provider', 'openai');
      this.logger.error(
        `OpenAI provision failed for org ${params.organizationId}: ${message}`,
      );
      throw new BadRequestException(
        `No se pudo provisionar la clave OpenAI: ${message.slice(0, 280)}`,
      );
    }
  }

  async revoke(params: {
    actorUserId: string;
    organizationId: string;
  }): Promise<OrganizationLlmCredentialStatusDto> {
    const row = await this.findRow(params.organizationId);
    if (!row) {
      return this.getStatus(params.organizationId);
    }

    if (row.openai_project_id) {
      if (!this.openAiAdminClient.isConfigured()) {
        throw new ServiceUnavailableException(
          'OPENAI_ADMIN_KEY no está configurada en el API. No se pudo quitar la clave en OpenAI.',
        );
      }
      await this.removeOpenAiAccess(row);
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('organization_llm_credentials')
      .update({
        api_key_encrypted: null,
        last_error: null,
        openai_api_key_id: null,
        openai_project_id: null,
        openai_service_account_id: null,
        provisioned_by_user_id: params.actorUserId,
        status: 'revoked',
      })
      .eq('organization_id', params.organizationId)
      .eq('provider', 'openai');

    if (error) {
      throw new BadRequestException(error.message);
    }

    this.keyCache.delete(params.organizationId);
    return this.getStatus(params.organizationId);
  }

  private async removeOpenAiAccess(row: OrganizationLlmCredentialRow): Promise<void> {
    const projectId = row.openai_project_id;
    if (!projectId) {
      return;
    }

    try {
      if (row.openai_api_key_id) {
        await this.openAiAdminClient.deleteProjectApiKey({
          apiKeyId: row.openai_api_key_id,
          projectId,
        });
      }
      if (row.openai_service_account_id) {
        await this.openAiAdminClient.deleteProjectServiceAccount({
          projectId,
          serviceAccountId: row.openai_service_account_id,
        });
      }
      await this.openAiAdminClient.archiveProject(projectId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (this.openAiResourceAlreadyGone(message)) {
        this.logger.warn(
          `OpenAI project ${projectId} for org ${row.organization_id} was already removed: ${message}`,
        );
        return;
      }
      throw new BadRequestException(
        `No se pudo quitar la clave en OpenAI: ${message.slice(0, 280)}`,
      );
    }
  }

  private openAiResourceAlreadyGone(message: string): boolean {
    if (/\(404\)/.test(message)) {
      return true;
    }
    return /\((400|409)\)/.test(message) && /archiv/i.test(message);
  }

  /**
   * The admin portal reads this status. Keys created before the $25 / copi-<org>
   * rule still show the old cap until OpenAI is updated, so correct them here.
   */
  private async reconcileActiveCredential(
    row: OrganizationLlmCredentialRow,
  ): Promise<OrganizationLlmCredentialRow> {
    if (row.status !== 'active' || !row.openai_project_id || !this.openAiAdminClient.isConfigured()) {
      return row;
    }
    if (Number(row.monthly_spend_limit_usd) === DEFAULT_MONTHLY_SPEND_LIMIT_USD) {
      return row;
    }

    try {
      const org = await this.loadOrgWithPlan(row.organization_id);
      await this.alignActiveCredential({
        accountName: openAiServiceAccountName(org.name),
        organizationId: row.organization_id,
        row,
        spendLimitUsd: DEFAULT_MONTHLY_SPEND_LIMIT_USD,
      });
      return (await this.findRow(row.organization_id)) ?? row;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to align OpenAI credential for ${row.organization_id}: ${message}`,
      );
      await this.supabaseService
        .getServiceRoleClient()
        .from('organization_llm_credentials')
        .update({ last_error: message.slice(0, 1000) })
        .eq('organization_id', row.organization_id)
        .eq('provider', 'openai');
      return row;
    }
  }

  private async alignActiveCredential(params: {
    accountName: string;
    organizationId: string;
    row: OrganizationLlmCredentialRow;
    spendLimitUsd: number;
  }): Promise<void> {
    const projectId = params.row.openai_project_id;
    if (!projectId) {
      return;
    }

    try {
      await this.openAiAdminClient.setProjectSpendLimit({
        projectId,
        thresholdUsd: params.spendLimitUsd,
      });
      if (params.row.openai_api_key_id) {
        await this.openAiAdminClient.setApiKeySpendLimit({
          apiKeyId: params.row.openai_api_key_id,
          projectId,
          thresholdUsd: params.spendLimitUsd,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new BadRequestException(
        `No se pudo actualizar el tope de OpenAI: ${message.slice(0, 280)}`,
      );
    }

    const renameErrors: string[] = [];
    try {
      await this.openAiAdminClient.updateProject({
        name: params.accountName,
        projectId,
      });
    } catch (error) {
      renameErrors.push(error instanceof Error ? error.message : String(error));
    }
    if (params.row.openai_service_account_id) {
      try {
        await this.openAiAdminClient.updateProjectServiceAccount({
          name: params.accountName,
          projectId,
          serviceAccountId: params.row.openai_service_account_id,
        });
      } catch (error) {
        renameErrors.push(error instanceof Error ? error.message : String(error));
      }
    }
    if (renameErrors.length > 0) {
      this.logger.warn(
        `OpenAI spend cap updated but rename failed for ${params.organizationId}: ${renameErrors.join(' | ')}`,
      );
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client
      .from('organization_llm_credentials')
      .update({
        last_error: null,
        monthly_spend_limit_usd: params.spendLimitUsd,
      })
      .eq('organization_id', params.organizationId)
      .eq('provider', 'openai');

    if (error) {
      throw new BadRequestException(error.message);
    }

    this.logger.log(
      `Aligned OpenAI project ${params.row.openai_project_id ?? 'unknown'} for org ${params.organizationId} to $${params.spendLimitUsd}/mo as ${params.accountName}`,
    );
  }

  private async isOrganizationBlockedFromLlm(organizationId: string): Promise<boolean> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organizations')
      .select('archived_at, license_status')
      .eq('id', organizationId)
      .maybeSingle<{ archived_at: string | null; license_status: string | null }>();

    if (error) {
      this.logger.error(
        `Failed to load org status for LLM gate ${organizationId}: ${error.message}`,
      );
      return true;
    }
    if (!data) {
      return true;
    }
    return Boolean(data.archived_at) || data.license_status === 'paused';
  }

  private async findRow(
    organizationId: string,
  ): Promise<OrganizationLlmCredentialRow | null> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organization_llm_credentials')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('provider', 'openai')
      .maybeSingle();

    if (error) {
      this.logger.error(
        `Failed to load LLM credentials for ${organizationId}: ${error.message}`,
      );
      return null;
    }

    return (data as OrganizationLlmCredentialRow | null) ?? null;
  }

  private async loadOrgWithPlan(
    organizationId: string,
  ): Promise<{ name: string; planSlug: string | null }> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('organizations')
      .select('id, name, plan_id, plans(slug)')
      .eq('id', organizationId)
      .maybeSingle();

    if (error || !data) {
      throw new BadRequestException('Organización no encontrada');
    }

    const plans = data.plans as { slug?: string } | { slug?: string }[] | null;
    const planSlug = Array.isArray(plans)
      ? normalizePlanSlug(plans[0]?.slug)
      : normalizePlanSlug(plans?.slug);

    return {
      name: String(data.name ?? ''),
      planSlug: planSlug || null,
    };
  }
}
