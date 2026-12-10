export type LlmCredentialStatus = 'pending' | 'active' | 'failed' | 'revoked';

export interface OrganizationLlmCredentialRow {
  api_key_encrypted: string | null;
  created_at: string;
  id: string;
  last_error: string | null;
  monthly_spend_limit_usd: number | null;
  openai_api_key_id: string | null;
  openai_project_id: string | null;
  openai_service_account_id: string | null;
  organization_id: string;
  provider: 'openai';
  provisioned_at: string | null;
  provisioned_by_user_id: string | null;
  status: LlmCredentialStatus;
  updated_at: string;
}

export interface OrganizationLlmCredentialStatusDto {
  lastError: string | null;
  monthlySpendLimitUsd: number | null;
  openaiProjectId: string | null;
  provisionedAt: string | null;
  status: LlmCredentialStatus | 'missing';
}

/** Monthly hard spend cap (USD) for every Copi plan. */
export const DEFAULT_MONTHLY_SPEND_LIMIT_USD = 25;

export function defaultSpendLimitUsdForPlan(_planSlug?: string | null): number {
  return DEFAULT_MONTHLY_SPEND_LIMIT_USD;
}

/** OpenAI service-account name shown in the dashboard, e.g. `copi-Estación Champaquí`. */
export function openAiServiceAccountName(orgName: string): string {
  const cleaned = orgName
    .replace(/[^\p{L}\p{N} -]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const label = cleaned.length > 0 ? cleaned : 'org';
  return `copi-${label}`.slice(0, 80);
}
