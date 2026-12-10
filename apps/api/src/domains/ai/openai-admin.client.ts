import { Injectable, Logger } from '@nestjs/common';

interface OpenAiProject {
  id: string;
  name: string;
  object: string;
}

interface OpenAiServiceAccount {
  api_key?: {
    id?: string;
    name?: string;
    value?: string;
  } | null;
  id: string;
  name: string;
}

@Injectable()
export class OpenAiAdminClient {
  private readonly logger = new Logger(OpenAiAdminClient.name);
  private readonly baseUrl = 'https://api.openai.com/v1';

  isConfigured(): boolean {
    return Boolean(process.env.OPENAI_ADMIN_KEY?.trim());
  }

  async createProject(name: string): Promise<OpenAiProject> {
    return this.requestJson<OpenAiProject>('/organization/projects', {
      body: JSON.stringify({ name }),
      method: 'POST',
    });
  }

  async createProjectServiceAccount(params: {
    name: string;
    projectId: string;
    spendLimitUsd: number;
  }): Promise<OpenAiServiceAccount> {
    return this.requestJson<OpenAiServiceAccount>(
      `/organization/projects/${encodeURIComponent(params.projectId)}/service_accounts`,
      {
        body: JSON.stringify({
          name: params.name,
          spend_limit: this.spendLimitBody(params.spendLimitUsd),
        }),
        method: 'POST',
      },
    );
  }

  async updateProject(params: { name: string; projectId: string }): Promise<void> {
    await this.requestJson(`/organization/projects/${encodeURIComponent(params.projectId)}`, {
      body: JSON.stringify({ name: params.name }),
      method: 'POST',
    });
  }

  async updateProjectServiceAccount(params: {
    name: string;
    projectId: string;
    serviceAccountId: string;
  }): Promise<void> {
    await this.requestJson(
      `/organization/projects/${encodeURIComponent(params.projectId)}/service_accounts/${encodeURIComponent(params.serviceAccountId)}`,
      {
        body: JSON.stringify({ name: params.name }),
        method: 'POST',
      },
    );
  }

  async setApiKeySpendLimit(params: {
    apiKeyId: string;
    projectId: string;
    thresholdUsd: number;
  }): Promise<void> {
    await this.requestJson(
      `/organization/projects/${encodeURIComponent(params.projectId)}/api_keys/${encodeURIComponent(params.apiKeyId)}`,
      {
        body: JSON.stringify({ spend_limit: this.spendLimitBody(params.thresholdUsd) }),
        method: 'POST',
      },
    );
  }

  /**
   * Hard monthly spend limit. threshold_amount is in cents.
   * @see https://developers.openai.com/api/docs/guides/spend-limits
   */
  async setProjectSpendLimit(params: {
    projectId: string;
    thresholdUsd: number;
  }): Promise<void> {
    await this.requestJson(`/organization/projects/${encodeURIComponent(params.projectId)}/spend_limit`, {
      body: JSON.stringify(this.spendLimitBody(params.thresholdUsd)),
      method: 'POST',
    });
  }

  private spendLimitBody(thresholdUsd: number): {
    currency: 'USD';
    interval: 'month';
    threshold_amount: number;
  } {
    return {
      currency: 'USD',
      interval: 'month',
      threshold_amount: Math.max(1, Math.round(thresholdUsd * 100)),
    };
  }

  async deleteProjectApiKey(params: {
    apiKeyId: string;
    projectId: string;
  }): Promise<void> {
    await this.requestJsonAllowingGone(
      `/organization/projects/${encodeURIComponent(params.projectId)}/api_keys/${encodeURIComponent(params.apiKeyId)}`,
      { method: 'DELETE' },
    );
  }

  async deleteProjectServiceAccount(params: {
    projectId: string;
    serviceAccountId: string;
  }): Promise<void> {
    await this.requestJsonAllowingGone(
      `/organization/projects/${encodeURIComponent(params.projectId)}/service_accounts/${encodeURIComponent(params.serviceAccountId)}`,
      { method: 'DELETE' },
    );
  }

  /**
   * Archives the project so its keys can no longer be used.
   * OpenAI's archive route is `POST /organization/projects/{id}/archive`.
   */
  async archiveProject(projectId: string): Promise<void> {
    await this.requestJsonAllowingGone(
      `/organization/projects/${encodeURIComponent(projectId)}/archive`,
      {
        body: '{}',
        method: 'POST',
      },
    );
  }

  private async requestJsonAllowingGone<T>(path: string, init: RequestInit): Promise<T | undefined> {
    try {
      return await this.requestJson<T>(path, init);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (/\(404\)/.test(message) || (/\((400|409)\)/.test(message) && /archiv/i.test(message))) {
        this.logger.warn(`OpenAI resource already gone for ${init.method ?? 'GET'} ${path}`);
        return undefined;
      }
      throw error;
    }
  }

  private async requestJson<T>(path: string, init: RequestInit): Promise<T> {
    const adminKey = process.env.OPENAI_ADMIN_KEY?.trim();
    if (!adminKey) {
      throw new Error('OPENAI_ADMIN_KEY is not configured');
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${adminKey}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `OpenAI Admin API ${init.method ?? 'GET'} ${path} failed (${response.status}): ${errorBody.slice(0, 400)}`,
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  }
}
