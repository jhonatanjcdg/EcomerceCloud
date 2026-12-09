import { EntityName } from '@shared/constants/app.constants';
import { BaseSyncEntity } from '@shared/schemas';
import { ICloudSyncAdapter, PullChangesResult, PushBatchResult } from './cloud-sync.interface';

export class RestCloudSyncAdapter implements ICloudSyncAdapter {
  public readonly providerName = 'rest';

  constructor(
    private readonly endpointUrl: string,
    private readonly apiKey: string | null
  ) {}

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }
    return headers;
  }

  async healthCheck(): Promise<boolean> {
    try {
      const res = await fetch(`${this.endpointUrl.replace(/\/$/, '')}/health`, {
        method: 'GET',
        headers: this.buildHeaders(),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async pushRecords(
    entity: EntityName,
    records: readonly BaseSyncEntity[]
  ): Promise<PushBatchResult> {
    const res = await fetch(`${this.endpointUrl.replace(/\/$/, '')}/sync/push`, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify({ entity, records }),
    });
    if (!res.ok) {
      throw new Error(`Sync push falló (${res.status}) para ${entity}`);
    }
    return (await res.json()) as PushBatchResult;
  }

  async pullChanges(cursor: string | null): Promise<PullChangesResult> {
    const url = new URL(`${this.endpointUrl.replace(/\/$/, '')}/sync/pull`);
    if (cursor) url.searchParams.set('cursor', cursor);
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: this.buildHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Sync pull falló (${res.status})`);
    }
    return (await res.json()) as PullChangesResult;
  }
}
