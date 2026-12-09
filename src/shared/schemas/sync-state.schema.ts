import { z } from 'zod';
import {
  IsoDateTimeSchema,
  SingletonFileEnvelopeSchema,
  UuidSchema,
} from './common.schema';

export const SyncConflictEntrySchema = z.object({
  id: UuidSchema,
  entity: z.string(),
  recordId: UuidSchema,
  detectedAt: IsoDateTimeSchema,
  localVersion: z.number().int(),
  remoteVersion: z.number().int(),
  resolvedAt: IsoDateTimeSchema.nullable(),
  resolution: z.enum(['pending', 'keep_local', 'keep_remote']).default('pending'),
});

export type SyncConflictEntry = z.infer<typeof SyncConflictEntrySchema>;

export const SyncStateSchema = z.object({
  deviceId: UuidSchema,
  terminalCode: z.string().min(1).max(8).default('T1'),
  lastReceiptSequence: z.number().int().min(0).default(0),
  lastPullCursor: z.string().nullable().default(null),
  lastSuccessfulSyncAt: IsoDateTimeSchema.nullable().default(null),
  lastSyncError: z.string().nullable().default(null),
  conflicts: z.array(SyncConflictEntrySchema).default([]),
});

export type SyncState = z.infer<typeof SyncStateSchema>;

export const SyncStateFileEnvelopeSchema = SingletonFileEnvelopeSchema(
  'sync_state',
  SyncStateSchema
);
