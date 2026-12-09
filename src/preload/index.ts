import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS, IPC_EVENT_CHANNELS } from '@shared/constants/ipc-channels';
import { IpcChannelMap, IpcResult, PreloadApi } from '@shared/contracts';

function invokeChannel<K extends keyof IpcChannelMap>(
  channel: K,
  ...args: IpcChannelMap[K]['req'] extends void ? [] : [IpcChannelMap[K]['req']]
): Promise<IpcResult<IpcChannelMap[K]['res']>> {
  return ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<IpcChannelMap[K]['res']>>;
}

function subscribeChannel<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => {
    cb(payload);
  };
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: PreloadApi = {
  auth: {
    getBootstrapStatus: () => invokeChannel(IPC_CHANNELS.AUTH_GET_BOOTSTRAP_STATUS),
    initialSetup: (dto) => invokeChannel(IPC_CHANNELS.AUTH_INITIAL_SETUP, dto),
    loginPassword: (dto) => invokeChannel(IPC_CHANNELS.AUTH_LOGIN_PASSWORD, dto),
    loginPin: (dto) => invokeChannel(IPC_CHANNELS.AUTH_LOGIN_PIN, dto),
    logout: () => invokeChannel(IPC_CHANNELS.AUTH_LOGOUT),
  },
  users: {
    list: (dto) => invokeChannel(IPC_CHANNELS.USERS_LIST, dto),
    create: (dto) => invokeChannel(IPC_CHANNELS.USERS_CREATE, dto),
    update: (dto) => invokeChannel(IPC_CHANNELS.USERS_UPDATE, dto),
  },
  catalog: {
    categories: {
      list: (dto) => invokeChannel(IPC_CHANNELS.CATEGORIES_LIST, dto),
      upsert: (dto) => invokeChannel(IPC_CHANNELS.CATEGORIES_UPSERT, dto),
      delete: (dto) => invokeChannel(IPC_CHANNELS.CATEGORIES_DELETE, dto),
    },
    products: {
      list: (dto) => invokeChannel(IPC_CHANNELS.PRODUCTS_LIST, dto),
      findByCode: (dto) => invokeChannel(IPC_CHANNELS.PRODUCTS_FIND_BY_CODE, dto),
      upsert: (dto) => invokeChannel(IPC_CHANNELS.PRODUCTS_UPSERT, dto),
      delete: (dto) => invokeChannel(IPC_CHANNELS.PRODUCTS_DELETE, dto),
    },
  },
  inventory: {
    listMovements: (dto) => invokeChannel(IPC_CHANNELS.INVENTORY_LIST_MOVEMENTS, dto),
    adjustStock: (dto) => invokeChannel(IPC_CHANNELS.INVENTORY_ADJUST_STOCK, dto),
    lowStockAlerts: () => invokeChannel(IPC_CHANNELS.INVENTORY_LOW_STOCK_ALERTS),
  },
  sales: {
    create: (dto) => invokeChannel(IPC_CHANNELS.SALES_CREATE, dto),
    list: (dto) => invokeChannel(IPC_CHANNELS.SALES_LIST, dto),
    getById: (dto) => invokeChannel(IPC_CHANNELS.SALES_GET_BY_ID, dto),
    void: (dto) => invokeChannel(IPC_CHANNELS.SALES_VOID, dto),
    reprintTicket: (dto) => invokeChannel(IPC_CHANNELS.SALES_REPRINT_TICKET, dto),
  },
  cash: {
    getCurrent: () => invokeChannel(IPC_CHANNELS.CASH_GET_CURRENT),
    open: (dto) => invokeChannel(IPC_CHANNELS.CASH_OPEN, dto),
    addMovement: (dto) => invokeChannel(IPC_CHANNELS.CASH_ADD_MOVEMENT, dto),
    close: (dto) => invokeChannel(IPC_CHANNELS.CASH_CLOSE, dto),
    listHistory: (dto) => invokeChannel(IPC_CHANNELS.CASH_LIST_HISTORY, dto),
  },
  customers: {
    list: (dto) => invokeChannel(IPC_CHANNELS.CUSTOMERS_LIST, dto),
    upsert: (dto) => invokeChannel(IPC_CHANNELS.CUSTOMERS_UPSERT, dto),
    recordPayment: (dto) => invokeChannel(IPC_CHANNELS.CUSTOMERS_RECORD_PAYMENT, dto),
    listPayments: (dto) => invokeChannel(IPC_CHANNELS.CUSTOMERS_LIST_PAYMENTS, dto),
  },
  reports: {
    dashboard: (dto) => invokeChannel(IPC_CHANNELS.REPORTS_DASHBOARD, dto),
    export: (dto) => invokeChannel(IPC_CHANNELS.REPORTS_EXPORT, dto),
  },
  system: {
    getConfig: () => invokeChannel(IPC_CHANNELS.CONFIG_GET),
    updateConfig: (dto) => invokeChannel(IPC_CHANNELS.CONFIG_UPDATE, dto),
    listPrinters: () => invokeChannel(IPC_CHANNELS.PRINTER_LIST_DEVICES),
    testPrint: (dto) => invokeChannel(IPC_CHANNELS.PRINTER_TEST_TICKET, dto),
    listBackups: () => invokeChannel(IPC_CHANNELS.BACKUP_LIST),
    createManualBackup: () => invokeChannel(IPC_CHANNELS.BACKUP_CREATE_MANUAL),
    exportBackup: () => invokeChannel(IPC_CHANNELS.BACKUP_EXPORT_FILE),
    restoreBackup: (dto) => invokeChannel(IPC_CHANNELS.BACKUP_RESTORE_FILE, dto),
    getSyncStatus: () => invokeChannel(IPC_CHANNELS.SYNC_GET_STATUS),
    triggerSync: () => invokeChannel(IPC_CHANNELS.SYNC_TRIGGER_NOW),
    checkForUpdates: () => invokeChannel(IPC_CHANNELS.UPDATER_CHECK),
    installUpdate: () => invokeChannel(IPC_CHANNELS.UPDATER_INSTALL_AND_RESTART),
  },
  events: {
    onSyncStatus: (cb) => subscribeChannel(IPC_EVENT_CHANNELS.SYNC_STATUS, cb),
    onUpdaterStatus: (cb) => subscribeChannel(IPC_EVENT_CHANNELS.UPDATER_STATUS, cb),
    onLowStockChanged: (cb) => subscribeChannel(IPC_EVENT_CHANNELS.LOW_STOCK_CHANGED, cb),
  },
};

contextBridge.exposeInMainWorld('api', api);
