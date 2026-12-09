import { randomUUID } from 'node:crypto';
import {
  APP_NAME,
  CURRENT_SCHEMA_VERSIONS,
  DEFAULT_BACKUP_RETENTION_DAYS,
  DEFAULT_CURRENCY,
  DEFAULT_TAX,
} from '@shared/constants/app.constants';
import {
  CashMovement,
  CashMovementSchema,
  CashRegister,
  CashRegisterSchema,
  Category,
  CategorySchema,
  Customer,
  CustomerPayment,
  CustomerPaymentSchema,
  CustomerSchema,
  InventoryMovement,
  InventoryMovementSchema,
  Product,
  ProductSchema,
  Sale,
  SaleSchema,
  StoreConfig,
  StoreConfigSchema,
  SyncState,
  SyncStateSchema,
  User,
  UserSchema,
} from '@shared/schemas';
import { FileMutex } from './file-mutex';
import { LocalJsonRepository } from './local-json.repository';
import { LocalSingletonRepository } from './local-singleton.repository';
import { PersistencePaths } from './paths';

export interface AppRepositories {
  configRepo: LocalSingletonRepository<StoreConfig>;
  syncStateRepo: LocalSingletonRepository<SyncState>;
  userRepo: LocalJsonRepository<User>;
  categoryRepo: LocalJsonRepository<Category>;
  productRepo: LocalJsonRepository<Product>;
  inventoryMovementRepo: LocalJsonRepository<InventoryMovement>;
  saleRepo: LocalJsonRepository<Sale>;
  cashRegisterRepo: LocalJsonRepository<CashRegister>;
  cashMovementRepo: LocalJsonRepository<CashMovement>;
  customerRepo: LocalJsonRepository<Customer>;
  customerPaymentRepo: LocalJsonRepository<CustomerPayment>;
}

function createDefaultStoreConfig(): StoreConfig {
  return {
    id: randomUUID(),
    storeName: APP_NAME,
    taxId: '',
    address: '',
    phone: '',
    receiptFooter: '¡Gracias por su compra!',
    currency: { ...DEFAULT_CURRENCY },
    tax: { ...DEFAULT_TAX },
    printer: { enabled: false, deviceName: '', paperWidthMm: 80, autoPrintOnSale: false, copies: 1 },
    backup: {
      autoDailyEnabled: true,
      retentionDays: DEFAULT_BACKUP_RETENTION_DAYS,
      lastAutoBackupAt: null,
    },
    cloudSync: {
      enabled: false,
      provider: 'none',
      endpointUrl: null,
      encryptedApiKey: null,
      autoSyncIntervalMinutes: 5,
    },
    updatedAt: new Date().toISOString(),
    syncStatus: 'pending',
  };
}

export function createAppRepositories(
  paths: PersistencePaths,
  mutex: FileMutex
): AppRepositories {
  return {
    configRepo: new LocalSingletonRepository<StoreConfig>({
      entity: 'config',
      filePath: paths.getEntityFilePath('config'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.config,
      dataSchema: StoreConfigSchema,
      mutex,
      createDefault: createDefaultStoreConfig,
    }),
    syncStateRepo: new LocalSingletonRepository<SyncState>({
      entity: 'sync_state',
      filePath: paths.getEntityFilePath('sync_state'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sync_state,
      dataSchema: SyncStateSchema,
      mutex,
      createDefault: () => ({
        deviceId: randomUUID(),
        terminalCode: 'T1',
        lastReceiptSequence: 0,
        lastPullCursor: null,
        lastSuccessfulSyncAt: null,
        lastSyncError: null,
        conflicts: [],
      }),
    }),
    userRepo: new LocalJsonRepository<User>({
      entity: 'users',
      filePath: paths.getEntityFilePath('users'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.users,
      recordSchema: UserSchema,
      mutex,
    }),
    categoryRepo: new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    }),
    productRepo: new LocalJsonRepository<Product>({
      entity: 'products',
      filePath: paths.getEntityFilePath('products'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.products,
      recordSchema: ProductSchema,
      mutex,
    }),
    inventoryMovementRepo: new LocalJsonRepository<InventoryMovement>({
      entity: 'inventory_movements',
      filePath: paths.getEntityFilePath('inventory_movements'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.inventory_movements,
      recordSchema: InventoryMovementSchema,
      mutex,
    }),
    saleRepo: new LocalJsonRepository<Sale>({
      entity: 'sales',
      filePath: paths.getEntityFilePath('sales'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sales,
      recordSchema: SaleSchema,
      mutex,
    }),
    cashRegisterRepo: new LocalJsonRepository<CashRegister>({
      entity: 'cash_registers',
      filePath: paths.getEntityFilePath('cash_registers'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.cash_registers,
      recordSchema: CashRegisterSchema,
      mutex,
    }),
    cashMovementRepo: new LocalJsonRepository<CashMovement>({
      entity: 'cash_movements',
      filePath: paths.getEntityFilePath('cash_movements'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.cash_movements,
      recordSchema: CashMovementSchema,
      mutex,
    }),
    customerRepo: new LocalJsonRepository<Customer>({
      entity: 'customers',
      filePath: paths.getEntityFilePath('customers'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.customers,
      recordSchema: CustomerSchema,
      mutex,
    }),
    customerPaymentRepo: new LocalJsonRepository<CustomerPayment>({
      entity: 'customer_payments',
      filePath: paths.getEntityFilePath('customer_payments'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.customer_payments,
      recordSchema: CustomerPaymentSchema,
      mutex,
    }),
  };
}
