import { z } from 'zod';
import {
  APP_NAME,
  DEFAULT_BACKUP_RETENTION_DAYS,
  DEFAULT_CURRENCY,
  DEFAULT_TAX,
} from '@shared/constants/app.constants';
import {
  BasisPointsSchema,
  IsoDateTimeSchema,
  SingletonFileEnvelopeSchema,
  SyncStatusSchema,
  UuidSchema,
} from './common.schema';

export const CurrencyConfigSchema = z.object({
  code: z.string().length(3).default(DEFAULT_CURRENCY.code),
  symbol: z.string().min(1).max(5).default(DEFAULT_CURRENCY.symbol),
  decimals: z.union([z.literal(0), z.literal(2)]).default(DEFAULT_CURRENCY.decimals),
  locale: z.string().default(DEFAULT_CURRENCY.locale),
});

export type CurrencyConfig = z.infer<typeof CurrencyConfigSchema>;

export const TaxConfigSchema = z.object({
  enabled: z.boolean().default(DEFAULT_TAX.enabled),
  pricesIncludeTax: z.boolean().default(DEFAULT_TAX.pricesIncludeTax),
  defaultRateBps: BasisPointsSchema.default(DEFAULT_TAX.defaultRateBps),
  label: z.string().max(20).default(DEFAULT_TAX.label),
});

export type TaxConfig = z.infer<typeof TaxConfigSchema>;

export const PrinterConfigSchema = z.object({
  enabled: z.boolean().default(false),
  deviceName: z.string().default(''),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]).default(80),
  autoPrintOnSale: z.boolean().default(false),
  copies: z.number().int().min(1).max(3).default(1),
});

export type PrinterConfig = z.infer<typeof PrinterConfigSchema>;

export const BackupConfigSchema = z.object({
  autoDailyEnabled: z.boolean().default(true),
  retentionDays: z.number().int().min(1).max(30).default(DEFAULT_BACKUP_RETENTION_DAYS),
  lastAutoBackupAt: IsoDateTimeSchema.nullable().default(null),
});

export type BackupConfig = z.infer<typeof BackupConfigSchema>;

export const CloudSyncConfigSchema = z.object({
  enabled: z.boolean().default(false),
  provider: z.enum(['none', 'rest', 'supabase', 'firebase']).default('none'),
  endpointUrl: z.string().url().nullable().default(null),
  encryptedApiKey: z.string().nullable().default(null),
  autoSyncIntervalMinutes: z.number().int().min(1).max(120).default(5),
});

export type CloudSyncConfig = z.infer<typeof CloudSyncConfigSchema>;

export const StoreConfigSchema = z.object({
  id: UuidSchema,
  storeName: z.string().min(1).max(120).default(APP_NAME),
  taxId: z.string().max(40).default(''),
  address: z.string().max(200).default(''),
  phone: z.string().max(40).default(''),
  receiptFooter: z.string().max(240).default('¡Gracias por su compra!'),
  currency: CurrencyConfigSchema,
  tax: TaxConfigSchema,
  printer: PrinterConfigSchema,
  backup: BackupConfigSchema,
  cloudSync: CloudSyncConfigSchema,
  updatedAt: IsoDateTimeSchema,
  syncStatus: SyncStatusSchema,
});

export type StoreConfig = z.infer<typeof StoreConfigSchema>;

export const PublicCloudSyncConfigSchema = CloudSyncConfigSchema.omit({
  encryptedApiKey: true,
}).extend({
  hasApiKey: z.boolean(),
});

export const PublicStoreConfigSchema = StoreConfigSchema.omit({
  cloudSync: true,
}).extend({
  cloudSync: PublicCloudSyncConfigSchema,
});

export type PublicStoreConfig = z.infer<typeof PublicStoreConfigSchema>;

export const ConfigFileEnvelopeSchema = SingletonFileEnvelopeSchema('config', StoreConfigSchema);
