import { EntityName } from '@shared/constants/app.constants';
import {
  BaseSyncEntity,
  CollectionFileEnvelope,
  SingletonFileEnvelope,
} from '@shared/schemas';

export interface FindOptions {
  includeDeleted?: boolean;
}

export interface IDataRepository<T extends BaseSyncEntity> {
  readonly entity: EntityName;
  readonly filePath: string;
  findAll(options?: FindOptions): Promise<T[]>;
  findById(id: string, options?: FindOptions): Promise<T | null>;
  query(predicate: (record: T) => boolean, options?: FindOptions): Promise<T[]>;
  upsert(record: T): Promise<T>;
  upsertMany(records: readonly T[]): Promise<T[]>;
  softDelete(id: string, deletedAtIso: string, deviceId: string): Promise<T>;
  findPendingSync(): Promise<T[]>;
  markSynced(ids: readonly string[], syncedAtIso: string): Promise<number>;
  markConflict(id: string, updatedAtIso: string): Promise<T>;
  reload(): Promise<void>;
  readCurrentEnvelope(): Promise<CollectionFileEnvelope<T> | null>;
  buildNextEnvelope(mutator: (currentRecords: readonly T[]) => T[]): Promise<{
    beforeEnvelope: CollectionFileEnvelope<T> | null;
    afterEnvelope: CollectionFileEnvelope<T>;
  }>;
}

export interface ISingletonRepository<T> {
  readonly entity: EntityName;
  readonly filePath: string;
  exists(): Promise<boolean>;
  get(): Promise<T>;
  save(data: T): Promise<T>;
  reload(): Promise<void>;
  readCurrentEnvelope(): Promise<SingletonFileEnvelope<T> | null>;
  buildEnvelope(data: T): SingletonFileEnvelope<T>;
}
