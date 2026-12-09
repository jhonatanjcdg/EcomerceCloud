import { EntityName } from '@shared/constants/app.constants';
import { BaseSyncEntity } from '@shared/schemas';

export interface PushBatchResult {
  syncedIds: string[];
  conflictIds: string[];
}

export interface PullChangesResult {
  nextCursor: string | null;
  changes: Array<{
    entity: EntityName;
    records: BaseSyncEntity[];
  }>;
}

export interface ICloudSyncAdapter {
  readonly providerName: string;
  healthCheck(): Promise<boolean>;
  pushRecords(entity: EntityName, records: readonly BaseSyncEntity[]): Promise<PushBatchResult>;
  pullChanges(cursor: string | null): Promise<PullChangesResult>;
}
