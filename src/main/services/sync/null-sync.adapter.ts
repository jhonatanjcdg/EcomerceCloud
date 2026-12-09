import { EntityName } from '@shared/constants/app.constants';
import { BaseSyncEntity } from '@shared/schemas';
import { ICloudSyncAdapter, PullChangesResult, PushBatchResult } from './cloud-sync.interface';

export class NullCloudSyncAdapter implements ICloudSyncAdapter {
  public readonly providerName = 'none';

  async healthCheck(): Promise<boolean> {
    return false;
  }

  async pushRecords(
    _entity: EntityName,
    _records: readonly BaseSyncEntity[]
  ): Promise<PushBatchResult> {
    return { syncedIds: [], conflictIds: [] };
  }

  async pullChanges(cursor: string | null): Promise<PullChangesResult> {
    return { nextCursor: cursor, changes: [] };
  }
}
