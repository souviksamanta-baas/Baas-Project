import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { assertOrgMembership, isOwnerOrCoOwner, resolveAuthUser } from '../../auth/request-auth.helper';
import { encryptSecret } from '../../lib/token-crypto';
import { SupabaseService } from '../../supabase/supabase.service';
import { ArcaAuthService } from './arca-auth.service';
import { ArcaSoapClient } from './arca-soap.client';
import { ArcaWsfeService } from './arca-wsfe.service';
import type {
  ArcaAccountRow,
  ArcaAuthorizationStatus,
  ArcaConnectionSummary,
  ArcaEnvironment,
  ArcaEnvironmentStatus,
  TaxCondition,
} from './arca.types';
import { normalizeCuit } from './arca.types';

@Injectable()
export class ArcaConnectionService {
  constructor(
    private readonly configService: ConfigService,
    private readonly supabaseService: SupabaseService,
    private readonly authService: ArcaAuthService,
    private readonly wsfeService: ArcaWsfeService,
    private readonly soap: ArcaSoapClient,
  ) {}

  async getConnection(params: {
    authorizationHeader?: string;
    organizationId: string;
  }): Promise<ArcaConnectionSummary> {
    // Any org member can read connection status (needed to emit invoices from cobro).
    const user = await resolveAuthUser(this.supabaseService, params.authorizationHeader);
    await assertOrgMembership({
      organizationId: params.organizationId,
      supabaseService: this.supabaseService,
      userId: user.id,
    });
    const accounts = await this.listAccounts(params.organizationId);
    return this.toSummary(accounts);
  }

  async verifyStored(params: {
    authorizationHeader?: string;
    organizationId: string;
  }): Promise<ArcaConnectionSummary> {
    await this.requireOwner(params);
    await this.ensureProductionMirror(params.organizationId);
    const accounts = await this.listAccounts(params.organizationId);
    for (const account of accounts) {
      await this.probeAndStore(account);
    }
    return this.toSummary(await this.listAccounts(params.organizationId));
  }

  async upsertConnection(params: {
    authorizationHeader?: string;
    certificatePem?: string | null;
    cuit: string;
    environment?: ArcaEnvironment;
    makeActive?: boolean;
    organizationId: string;
    pointOfSale: number;
    privateKeyPem?: string | null;
    taxCondition: TaxCondition;
  }): Promise<ArcaConnectionSummary> {
    await this.requireOwner(params);

    const cuit = normalizeCuit(params.cuit);
    if (cuit.length !== 11) {
      throw new BadRequestException('CUIT inválido. Debe tener 11 dígitos.');
    }
    if (!Number.isInteger(params.pointOfSale) || params.pointOfSale < 1) {
      throw new BadRequestException('Punto de venta inválido.');
    }

    const encryptionKey = this.configService.get<string>('BAAS_TOKEN_ENCRYPTION_KEY');
    const environment = params.environment ?? 'homologacion';
    const hasOwnCert = Boolean(params.certificatePem?.trim() && params.privateKeyPem?.trim());

    const client = this.supabaseService.getServiceRoleClient();
    const payload: Record<string, unknown> = {
      organization_id: params.organizationId,
      cuit,
      tax_condition: params.taxCondition,
      environment,
      point_of_sale: params.pointOfSale,
      authorization_status: 'pending',
      last_error: null,
      updated_at: new Date().toISOString(),
      wsaa_sign_encrypted: null,
      wsaa_token_encrypted: null,
      wsaa_token_expires_at: null,
    };

    if (params.certificatePem?.trim()) {
      payload.certificate_encrypted = encryptSecret(params.certificatePem.trim(), encryptionKey);
    }
    if (params.privateKeyPem?.trim()) {
      payload.private_key_encrypted = encryptSecret(params.privateKeyPem.trim(), encryptionKey);
    }

    payload.representation_metadata = {
      onboarding: {
        steps: [
          'Ingresá a ARCA con tu Clave Fiscal',
          'Abrí Administrador de Relaciones de Clave Fiscal',
          'Buscá y autorizá a Nexolia como representante de Web Services (WSFE)',
          'Creá un Punto de Venta dedicado a Web Services (no compartas el de otro sistema)',
          'Volvé a Nexolia y confirmá la autorización',
        ],
        mode: hasOwnCert ? 'org_certificate' : 'nexolia_representation',
        environment,
        note:
          environment === 'production'
            ? 'En producción Nexolia opera con certificado de plataforma. No cargues ni compartas tu Clave Fiscal.'
            : 'Homologación usa ambiente de prueba ARCA. Podés emitir facturas de prueba sin autorización de producción.',
      },
    };

    const { data, error } = await client
      .from('arca_accounts')
      .upsert(payload, { onConflict: 'organization_id,environment' })
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }

    const saved = data as ArcaAccountRow;
    const probed = await this.probeAndStore(saved);
    if (params.makeActive !== false && probed.authorization_status === 'connected') {
      await this.activate(params.organizationId, environment);
    }

    // Keep org emitter fields in sync for invoice PDFs / UI.
    await client
      .from('organizations')
      .update({
        cuit,
        tax_condition: params.taxCondition,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.organizationId);

    return this.toSummary(await this.listAccounts(params.organizationId));
  }

  async markConnected(params: {
    authorizationHeader?: string;
    environment?: ArcaEnvironment;
    organizationId: string;
  }): Promise<ArcaConnectionSummary> {
    await this.requireOwner(params);
    const accounts = await this.listAccounts(params.organizationId);
    const account = params.environment
      ? accounts.find((row) => row.environment === params.environment)
      : (accounts.find((row) => row.is_active) ?? accounts[0]);
    if (!account) {
      throw new NotFoundException('ARCA no está configurado para este negocio.');
    }
    const probed = await this.probeAndStore(account);
    if (probed.authorization_status === 'connected') {
      await this.activate(params.organizationId, account.environment);
    }
    return this.toSummary(await this.listAccounts(params.organizationId));
  }

  async requireConnectedAccount(organizationId: string): Promise<ArcaAccountRow> {
    const account = await this.findAccount(organizationId);
    if (!account) {
      throw new BadRequestException('ARCA no está configurado para este negocio.');
    }
    if (account.authorization_status !== 'connected') {
      throw new BadRequestException(
        `ARCA no está listo (estado: ${account.authorization_status}). Completá la autorización.`,
      );
    }
    return account;
  }

  async findAccount(organizationId: string): Promise<ArcaAccountRow | null> {
    const accounts = await this.listAccounts(organizationId);
    return (
      accounts.find((row) => row.is_active && row.authorization_status === 'connected') ??
      accounts.find((row) => row.authorization_status === 'connected') ??
      accounts.find((row) => row.is_active) ??
      accounts[0] ??
      null
    );
  }

  private async ensureProductionMirror(organizationId: string): Promise<void> {
    const accounts = await this.listAccounts(organizationId);
    const homologacion = accounts.find((row) => row.environment === 'homologacion');
    const production = accounts.find((row) => row.environment === 'production');
    if (!homologacion || production) return;
    const client = this.supabaseService.getServiceRoleClient();
    const { error } = await client.from('arca_accounts').insert({
      authorization_status: 'pending',
      cuit: homologacion.cuit,
      environment: 'production',
      is_active: false,
      organization_id: organizationId,
      point_of_sale: homologacion.point_of_sale,
      representation_metadata: homologacion.representation_metadata ?? {},
      tax_condition: homologacion.tax_condition,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new BadRequestException(error.message);
  }

  private async listAccounts(organizationId: string): Promise<ArcaAccountRow[]> {
    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('arca_accounts')
      .select('*')
      .eq('organization_id', organizationId);

    if (error) {
      throw new BadRequestException(error.message);
    }
    return (data as ArcaAccountRow[] | null) ?? [];
  }

  private async activate(organizationId: string, environment: ArcaEnvironment): Promise<void> {
    const client = this.supabaseService.getServiceRoleClient();
    const now = new Date().toISOString();
    const { error: clearError } = await client
      .from('arca_accounts')
      .update({ is_active: false, updated_at: now })
      .eq('organization_id', organizationId);
    if (clearError) throw new BadRequestException(clearError.message);
    const { error } = await client
      .from('arca_accounts')
      .update({ is_active: true, updated_at: now })
      .eq('organization_id', organizationId)
      .eq('environment', environment);
    if (error) throw new BadRequestException(error.message);
  }

  private async probeAndStore(account: ArcaAccountRow): Promise<ArcaAccountRow> {
    let status: ArcaAuthorizationStatus = 'connected';
    let lastError: string | null = null;
    try {
      if (!this.soap.isMockMode()) {
        const ticket = await this.authService.getTicket(account);
        const voucherTypeCode =
          account.tax_condition === 'monotributo' || account.tax_condition === 'exento' ? 11 : 6;
        await this.wsfeService.getLastAuthorizedNumber({ account, ticket, voucherTypeCode });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      lastError = message.slice(0, 500);
      const needsDelegation = /represent|deleg|autoriz|relacion|computador/i.test(message);
      status = account.environment === 'production' && needsDelegation ? 'awaiting_delegation' : 'error';
    }

    const client = this.supabaseService.getServiceRoleClient();
    const { data, error } = await client
      .from('arca_accounts')
      .update({
        authorization_status: status,
        connected_at: status === 'connected' ? new Date().toISOString() : null,
        last_error: lastError,
        updated_at: new Date().toISOString(),
      })
      .eq('id', account.id)
      .select('*')
      .single();
    if (error || !data) {
      throw new BadRequestException(error?.message || 'No se pudo actualizar ARCA.');
    }
    return data as ArcaAccountRow;
  }

  private toSummary(accounts: ArcaAccountRow[]): ArcaConnectionSummary {
    const environments = {
      homologacion: this.environmentStatus(
        accounts.find((row) => row.environment === 'homologacion') ?? null,
        'homologacion',
      ),
      production: this.environmentStatus(
        accounts.find((row) => row.environment === 'production') ?? null,
        'production',
      ),
    };
    const active =
      accounts.find((row) => row.is_active && row.authorization_status === 'connected') ??
      accounts.find((row) => row.authorization_status === 'connected') ??
      accounts.find((row) => row.is_active) ??
      null;
    const current = active
      ? this.environmentStatus(active, active.environment)
      : environments.homologacion;
    return { ...current, environments };
  }

  private environmentStatus(
    account: ArcaAccountRow | null,
    environment: ArcaEnvironment,
  ): ArcaEnvironmentStatus {
    if (!account) {
      return {
        authorizationStatus: 'pending',
        connectedAt: null,
        cuit: null,
        environment,
        hasCredentials: false,
        lastError: null,
        pointOfSale: null,
        taxCondition: null,
      };
    }
    return {
      authorizationStatus: account.authorization_status,
      connectedAt: account.connected_at,
      cuit: account.cuit,
      environment: account.environment,
      hasCredentials: Boolean(account.certificate_encrypted) || account.authorization_status === 'connected',
      lastError: account.last_error,
      pointOfSale: account.point_of_sale,
      taxCondition: account.tax_condition,
    };
  }

  private async requireOwner(params: {
    authorizationHeader?: string;
    organizationId: string;
  }): Promise<string> {
    const user = await resolveAuthUser(this.supabaseService, params.authorizationHeader);
    const role = await assertOrgMembership({
      organizationId: params.organizationId,
      supabaseService: this.supabaseService,
      userId: user.id,
    });
    if (!isOwnerOrCoOwner(role)) {
      throw new ForbiddenException('Solo el dueño o un co-dueño puede configurar Facturación ARCA.');
    }
    return user.id;
  }
}
