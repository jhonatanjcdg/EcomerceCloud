export const APP_NAME = 'EcomerceCloud';
export const APP_ID = 'com.ecomercecloud.pos';
export const APP_VERSION = '1.0.0';

export const DEFAULT_CURRENCY = {
  code: 'COP',
  symbol: '$',
  decimals: 0 as const,
  locale: 'es-CO',
} as const;

export const DEFAULT_TAX = {
  enabled: false,
  pricesIncludeTax: true,
  defaultRateBps: 1900,
  label: 'IVA',
} as const;

export const ENTITY_NAMES = [
  'config',
  'sync_state',
  'users',
  'categories',
  'products',
  'inventory_movements',
  'sales',
  'cash_registers',
  'cash_movements',
  'customers',
  'customer_payments',
] as const;

export type EntityName = (typeof ENTITY_NAMES)[number];

export const CURRENT_SCHEMA_VERSIONS: Record<EntityName, number> = {
  config: 1,
  sync_state: 1,
  users: 1,
  categories: 1,
  products: 1,
  inventory_movements: 1,
  sales: 1,
  cash_registers: 1,
  cash_movements: 1,
  customers: 1,
  customer_payments: 1,
};

export const ENTITY_FILENAMES: Record<EntityName, string> = {
  config: 'config.json',
  sync_state: 'sync_state.json',
  users: 'users.json',
  categories: 'categories.json',
  products: 'products.json',
  inventory_movements: 'inventory_movements.json',
  sales: 'sales.json',
  cash_registers: 'cash_registers.json',
  cash_movements: 'cash_movements.json',
  customers: 'customers.json',
  customer_payments: 'customer_payments.json',
};

export const DEFAULT_BACKUP_RETENTION_DAYS = 7;

export const POS_SHORTCUTS = {
  SEARCH_PRODUCT: 'F2',
  CHECKOUT: 'F12',
  CANCEL: 'Escape',
} as const;
