import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import { IpcChannelMap } from './ipc-contract';
import { IpcResult } from './ipc-result';
import {
  LowStockChangedEvent,
  SyncStatusSummary,
  UpdaterStatusEvent,
} from './dtos/system.dto';

type Invoker<K extends keyof IpcChannelMap> = IpcChannelMap[K]['req'] extends void
  ? () => Promise<IpcResult<IpcChannelMap[K]['res']>>
  : (dto: IpcChannelMap[K]['req']) => Promise<IpcResult<IpcChannelMap[K]['res']>>;

export interface PreloadApi {
  auth: {
    getBootstrapStatus: Invoker<typeof IPC_CHANNELS.AUTH_GET_BOOTSTRAP_STATUS>;
    initialSetup: Invoker<typeof IPC_CHANNELS.AUTH_INITIAL_SETUP>;
    loginPassword: Invoker<typeof IPC_CHANNELS.AUTH_LOGIN_PASSWORD>;
    loginPin: Invoker<typeof IPC_CHANNELS.AUTH_LOGIN_PIN>;
    logout: Invoker<typeof IPC_CHANNELS.AUTH_LOGOUT>;
  };
  users: {
    list: Invoker<typeof IPC_CHANNELS.USERS_LIST>;
    create: Invoker<typeof IPC_CHANNELS.USERS_CREATE>;
    update: Invoker<typeof IPC_CHANNELS.USERS_UPDATE>;
  };
  catalog: {
    categories: {
      list: Invoker<typeof IPC_CHANNELS.CATEGORIES_LIST>;
      upsert: Invoker<typeof IPC_CHANNELS.CATEGORIES_UPSERT>;
      delete: Invoker<typeof IPC_CHANNELS.CATEGORIES_DELETE>;
    };
    products: {
      list: Invoker<typeof IPC_CHANNELS.PRODUCTS_LIST>;
      findByCode: Invoker<typeof IPC_CHANNELS.PRODUCTS_FIND_BY_CODE>;
      upsert: Invoker<typeof IPC_CHANNELS.PRODUCTS_UPSERT>;
      delete: Invoker<typeof IPC_CHANNELS.PRODUCTS_DELETE>;
    };
  };
  inventory: {
    listMovements: Invoker<typeof IPC_CHANNELS.INVENTORY_LIST_MOVEMENTS>;
    adjustStock: Invoker<typeof IPC_CHANNELS.INVENTORY_ADJUST_STOCK>;
    lowStockAlerts: Invoker<typeof IPC_CHANNELS.INVENTORY_LOW_STOCK_ALERTS>;
  };
  sales: {
    create: Invoker<typeof IPC_CHANNELS.SALES_CREATE>;
    list: Invoker<typeof IPC_CHANNELS.SALES_LIST>;
    getById: Invoker<typeof IPC_CHANNELS.SALES_GET_BY_ID>;
    void: Invoker<typeof IPC_CHANNELS.SALES_VOID>;
    reprintTicket: Invoker<typeof IPC_CHANNELS.SALES_REPRINT_TICKET>;
  };
  cash: {
    getCurrent: Invoker<typeof IPC_CHANNELS.CASH_GET_CURRENT>;
    open: Invoker<typeof IPC_CHANNELS.CASH_OPEN>;
    addMovement: Invoker<typeof IPC_CHANNELS.CASH_ADD_MOVEMENT>;
    close: Invoker<typeof IPC_CHANNELS.CASH_CLOSE>;
    listHistory: Invoker<typeof IPC_CHANNELS.CASH_LIST_HISTORY>;
  };
  customers: {
    list: Invoker<typeof IPC_CHANNELS.CUSTOMERS_LIST>;
    upsert: Invoker<typeof IPC_CHANNELS.CUSTOMERS_UPSERT>;
    recordPayment: Invoker<typeof IPC_CHANNELS.CUSTOMERS_RECORD_PAYMENT>;
    listPayments: Invoker<typeof IPC_CHANNELS.CUSTOMERS_LIST_PAYMENTS>;
  };
  reports: {
    dashboard: Invoker<typeof IPC_CHANNELS.REPORTS_DASHBOARD>;
    export: Invoker<typeof IPC_CHANNELS.REPORTS_EXPORT>;
  };
  system: {
    getConfig: Invoker<typeof IPC_CHANNELS.CONFIG_GET>;
    updateConfig: Invoker<typeof IPC_CHANNELS.CONFIG_UPDATE>;
    listPrinters: Invoker<typeof IPC_CHANNELS.PRINTER_LIST_DEVICES>;
    testPrint: Invoker<typeof IPC_CHANNELS.PRINTER_TEST_TICKET>;
    listBackups: Invoker<typeof IPC_CHANNELS.BACKUP_LIST>;
    createManualBackup: Invoker<typeof IPC_CHANNELS.BACKUP_CREATE_MANUAL>;
    exportBackup: Invoker<typeof IPC_CHANNELS.BACKUP_EXPORT_FILE>;
    restoreBackup: Invoker<typeof IPC_CHANNELS.BACKUP_RESTORE_FILE>;
    getSyncStatus: Invoker<typeof IPC_CHANNELS.SYNC_GET_STATUS>;
    triggerSync: Invoker<typeof IPC_CHANNELS.SYNC_TRIGGER_NOW>;
    checkForUpdates: Invoker<typeof IPC_CHANNELS.UPDATER_CHECK>;
    installUpdate: Invoker<typeof IPC_CHANNELS.UPDATER_INSTALL_AND_RESTART>;
  };
  events: {
    onSyncStatus: (cb: (status: SyncStatusSummary) => void) => () => void;
    onUpdaterStatus: (cb: (status: UpdaterStatusEvent) => void) => () => void;
    onLowStockChanged: (cb: (payload: LowStockChangedEvent) => void) => () => void;
  };
}
