import { z } from 'zod';
import { IsoDateTimeSchema, UuidSchema } from './common.schema';

export const BackupReasonSchema = z.enum(['daily', 'manual', 'pre-migration', 'pre-restore']);
export type BackupReason = z.infer<typeof BackupReasonSchema>;

export const BackupFileEntrySchema = z.object({
  filename: z.string().min(1),
  checksum: z.string().length(64),
  sizeBytes: z.number().int().min(0),
});

export type BackupFileEntry = z.infer<typeof BackupFileEntrySchema>;

export const BackupManifestSchema = z.object({
  id: UuidSchema,
  reason: BackupReasonSchema,
  createdAt: IsoDateTimeSchema,
  appVersion: z.string().min(1),
  files: z.array(BackupFileEntrySchema),
});

export type BackupManifest = z.infer<typeof BackupManifestSchema>;

export const BackupEntrySchema = z.object({
  id: UuidSchema,
  reason: BackupReasonSchema,
  createdAt: IsoDateTimeSchema,
  appVersion: z.string().min(1),
  directoryPath: z.string().min(1),
  fileCount: z.number().int().min(0),
  totalSizeBytes: z.number().int().min(0),
});

export type BackupEntry = z.infer<typeof BackupEntrySchema>;

export const BackupBundleSchema = z.object({
  manifest: BackupManifestSchema,
  files: z.record(z.string(), z.unknown()),
});

export type BackupBundle = z.infer<typeof BackupBundleSchema>;
