export const IPC_CHANNELS = {
  AUTH_GET_BOOTSTRAP_STATUS: 'auth:get-bootstrap-status',
  AUTH_INITIAL_SETUP: 'auth:initial-setup',
  AUTH_LOGIN_PASSWORD: 'auth:login-password',
  AUTH_LOGIN_PIN: 'auth:login-pin',
  AUTH_LOGOUT: 'auth:logout',

  USERS_LIST: 'users:list',
  USERS_CREATE: 'users:create',
  USERS_UPDATE: 'users:update',

  CATEGORIES_LIST: 'categories:list',
  CATEGORIES_UPSERT: 'categories:upsert',
  CATEGORIES_DELETE: 'categories:delete',

  PRODUCTS_LIST: 'products:list',
  PRODUCTS_FIND_BY_CODE: 'products:find-by-code',
  PRODUCTS_UPSERT: 'products:upsert',
  PRODUCTS_DELETE: 'products:delete',

  INVENTORY_LIST_MOVEMENTS: 'inventory:list-movements',
  INVENTORY_ADJUST_STOCK: 'inventory:adjust-stock',
  INVENTORY_LOW_STOCK_ALERTS: 'inventory:low-stock-alerts',

  SALES_CREATE: 'sales:create',
  SALES_LIST: 'sales:list',
  SALES_GET_BY_ID: 'sales:get-by-id',
  SALES_VOID: 'sales:void',
  SALES_REPRINT_TICKET: 'sales:reprint-ticket',

  CASH_GET_CURRENT: 'cash:get-current',
  CASH_OPEN: 'cash:open',
  CASH_ADD_MOVEMENT: 'cash:add-movement',
  CASH_CLOSE: 'cash:close',
  CASH_LIST_HISTORY: 'cash:list-history',

  CUSTOMERS_LIST: 'customers:list',
  CUSTOMERS_UPSERT: 'customers:upsert',
  CUSTOMERS_RECORD_PAYMENT: 'customers:record-payment',
  CUSTOMERS_LIST_PAYMENTS: 'customers:list-payments',

  REPORTS_DASHBOARD: 'reports:dashboard',
  REPORTS_EXPORT: 'reports:export',

  CONFIG_GET: 'config:get',
  CONFIG_UPDATE: 'config:update',
  PRINTER_LIST_DEVICES: 'printer:list-devices',
  PRINTER_TEST_TICKET: 'printer:test-ticket',
  BACKUP_LIST: 'backup:list',
  BACKUP_CREATE_MANUAL: 'backup:create-manual',
  BACKUP_EXPORT_FILE: 'backup:export-file',
  BACKUP_RESTORE_FILE: 'backup:restore-file',
  SYNC_GET_STATUS: 'sync:get-status',
  SYNC_TRIGGER_NOW: 'sync:trigger-now',
  UPDATER_CHECK: 'updater:check',
  UPDATER_INSTALL_AND_RESTART: 'updater:install-and-restart',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export const IPC_EVENT_CHANNELS = {
  SYNC_STATUS: 'events:sync-status',
  UPDATER_STATUS: 'events:updater-status',
  LOW_STOCK_CHANGED: 'events:low-stock-changed',
} as const;

export type IpcEventChannel = (typeof IPC_EVENT_CHANNELS)[keyof typeof IPC_EVENT_CHANNELS];
