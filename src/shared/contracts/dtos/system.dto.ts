import { z } from 'zod';
import {
  BackupConfigSchema,
  CloudSyncConfigSchema,
  CurrencyConfigSchema,
  PrinterConfigSchema,
  TaxConfigSchema,
  UuidSchema,
} from '@shared/schemas';

export const UpdateStoreConfigDtoSchema = z.object({
  storeName: z.string().min(1).max(120).optional(),
  taxId: z.string().max(40).optional(),
  address: z.string().max(200).optional(),
  phone: z.string().max(40).optional(),
  receiptFooter: z.string().max(240).optional(),
  currency: CurrencyConfigSchema.optional(),
  tax: TaxConfigSchema.optional(),
  printer: PrinterConfigSchema.optional(),
  backup: BackupConfigSchema.partial().optional(),
  cloudSync: CloudSyncConfigSchema.omit({ encryptedApiKey: true })
    .partial()
    .extend({
      plainApiKey: z.string().max(512).nullable().optional(),
    })
    .optional(),
});

export type UpdateStoreConfigDto = z.infer<typeof UpdateStoreConfigDtoSchema>;

export interface PrinterDevice {
  name: string;
  displayName: string;
  isDefault: boolean;
}

export const TestPrintDtoSchema = z.object({
  deviceName: z.string().optional(),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]),
});

export type TestPrintDto = z.infer<typeof TestPrintDtoSchema>;

export const RestoreBackupDtoSchema = z.object({
  source: z.enum(['file-dialog', 'local-backup-id']),
  backupId: UuidSchema.optional(),
});

export type RestoreBackupDto = z.infer<typeof RestoreBackupDtoSchema>;

export interface RestoreBackupResult {
  restored: true;
  backupCreatedPath: string;
}

export interface SyncStatusSummary {
  enabled: boolean;
  provider: 'none' | 'rest' | 'supabase' | 'firebase';
  isOnline: boolean;
  pendingCount: number;
  conflictCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface SyncRunResult {
  pushedCount: number;
  pulledCount: number;
  conflictsDetected: number;
  completedAt: string;
}

export interface UpdaterStatusEvent {
  state: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface LowStockChangedEvent {
  count: number;
}
