import { z } from 'zod';
import { EntityName } from '@shared/constants/app.constants';

export const UuidSchema = z.string().uuid();
export const IsoDateTimeSchema = z.string().datetime({ offset: true });
export const MoneyCentsSchema = z.number().int();
export const NonNegativeMoneySchema = z.number().int().min(0);
export const BasisPointsSchema = z.number().int().min(0).max(10000);
export const QuantitySchema = z
  .number()
  .finite()
  .refine(
    (v) => Math.abs(Math.round(v * 1000) - v * 1000) < 1e-6,
    'Máximo 3 decimales permitidos'
  );

export const SyncStatusSchema = z.enum(['pending', 'synced', 'conflict']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const BaseSyncEntitySchema = z.object({
  id: UuidSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  deletedAt: IsoDateTimeSchema.nullable(),
  syncStatus: SyncStatusSchema,
  syncedAt: IsoDateTimeSchema.nullable(),
  deviceId: UuidSchema,
  version: z.number().int().min(1),
});

export type BaseSyncEntity = z.infer<typeof BaseSyncEntitySchema>;

export function CollectionFileEnvelopeSchema<
  TEntity extends EntityName,
  TRecord extends z.ZodTypeAny,
>(entityName: TEntity, recordSchema: TRecord) {
  return z.object({
    schemaVersion: z.number().int().min(1),
    entity: z.literal(entityName),
    appVersion: z.string().min(1),
    lastModifiedAt: IsoDateTimeSchema,
    checksum: z.string().length(64),
    records: z.array(recordSchema),
  });
}

export function SingletonFileEnvelopeSchema<
  TEntity extends EntityName,
  TData extends z.ZodTypeAny,
>(entityName: TEntity, dataSchema: TData) {
  return z.object({
    schemaVersion: z.number().int().min(1),
    entity: z.literal(entityName),
    appVersion: z.string().min(1),
    lastModifiedAt: IsoDateTimeSchema,
    checksum: z.string().length(64),
    data: dataSchema,
  });
}

export interface CollectionFileEnvelope<T> {
  schemaVersion: number;
  entity: EntityName;
  appVersion: string;
  lastModifiedAt: string;
  checksum: string;
  records: T[];
}

export interface SingletonFileEnvelope<T> {
  schemaVersion: number;
  entity: EntityName;
  appVersion: string;
  lastModifiedAt: string;
  checksum: string;
  data: T;
}
