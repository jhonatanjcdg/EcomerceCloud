import { randomUUID } from 'node:crypto';
import {
  APP_NAME,
  CURRENT_SCHEMA_VERSIONS,
  DEFAULT_BACKUP_RETENTION_DAYS,
  DEFAULT_CURRENCY,
  DEFAULT_TAX,
} from '@shared/constants/app.constants';
import {
  Category,
  CategorySchema,
  InventoryMovement,
  InventoryMovementSchema,
  Product,
  ProductSchema,
  StoreConfig,
  StoreConfigSchema,
  SyncState,
  SyncStateSchema,
  User,
  UserSchema,
} from '@shared/schemas';
import { MigrationService } from '@main/migrations/migration.service';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { LocalSingletonRepository } from '@main/persistence/local-singleton.repository';
import {
  PersistencePaths,
  ensurePersistenceDirectories,
  resolveElectronUserDataPaths,
} from '@main/persistence/paths';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { AuthService } from '@main/services/auth.service';
import { BackupService } from '@main/services/backup.service';
import { CategoryService } from '@main/services/category.service';
import { CryptoService } from '@main/services/crypto.service';
import { InventoryService } from '@main/services/inventory.service';
import { ProductService } from '@main/services/product.service';
import { SessionService } from '@main/services/session.service';
import { UserService } from '@main/services/user.service';

export interface AppContainer {
  paths: PersistencePaths;
  mutex: FileMutex;
  txCoordinator: TransactionCoordinator;
  backupService: BackupService;
  migrationService: MigrationService;
  cryptoService: CryptoService;
  sessionService: SessionService;
  configRepo: LocalSingletonRepository<StoreConfig>;
  syncStateRepo: LocalSingletonRepository<SyncState>;
  userRepo: LocalJsonRepository<User>;
  categoryRepo: LocalJsonRepository<Category>;
  productRepo: LocalJsonRepository<Product>;
  inventoryMovementRepo: LocalJsonRepository<InventoryMovement>;
  authService: AuthService;
  userService: UserService;
  categoryService: CategoryService;
  productService: ProductService;
  inventoryService: InventoryService;
}

export async function createAppContainer(): Promise<AppContainer> {
  const paths = await resolveElectronUserDataPaths();
  await ensurePersistenceDirectories(paths);

  const mutex = new FileMutex();
  const txCoordinator = new TransactionCoordinator(paths, mutex);
  await txCoordinator.recoverPendingTransaction();

  const backupService = new BackupService(paths, mutex);
  const migrationService = new MigrationService({
    mutex,
    createPreMigrationBackup: (reason) => backupService.createBackup(reason),
  });

  await migrationService.runMigrationsForDirectory(paths.dataDir);
  await backupService.runDailyBackupIfNeeded(DEFAULT_BACKUP_RETENTION_DAYS);

  const configRepo = new LocalSingletonRepository<StoreConfig>({
    entity: 'config',
    filePath: paths.getEntityFilePath('config'),
    schemaVersion: CURRENT_SCHEMA_VERSIONS.config,
    dataSchema: StoreConfigSchema,
    mutex,
    createDefault: () => ({
      id: randomUUID(),
      storeName: APP_NAME,
      taxId: '',
      address: '',
      phone: '',
      receiptFooter: '¡Gracias por su compra!',
      currency: { ...DEFAULT_CURRENCY },
      tax: { ...DEFAULT_TAX },
      printer: {
        enabled: false,
        deviceName: '',
        paperWidthMm: 80,
        autoPrintOnSale: false,
        copies: 1,
      },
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
    }),
  });

  const syncStateRepo = new LocalSingletonRepository<SyncState>({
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
  });

  const userRepo = new LocalJsonRepository<User>({
    entity: 'users',
    filePath: paths.getEntityFilePath('users'),
    schemaVersion: CURRENT_SCHEMA_VERSIONS.users,
    recordSchema: UserSchema,
    mutex,
  });

  const categoryRepo = new LocalJsonRepository<Category>({
    entity: 'categories',
    filePath: paths.getEntityFilePath('categories'),
    schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
    recordSchema: CategorySchema,
    mutex,
  });

  const productRepo = new LocalJsonRepository<Product>({
    entity: 'products',
    filePath: paths.getEntityFilePath('products'),
    schemaVersion: CURRENT_SCHEMA_VERSIONS.products,
    recordSchema: ProductSchema,
    mutex,
  });

  const inventoryMovementRepo = new LocalJsonRepository<InventoryMovement>({
    entity: 'inventory_movements',
    filePath: paths.getEntityFilePath('inventory_movements'),
    schemaVersion: CURRENT_SCHEMA_VERSIONS.inventory_movements,
    recordSchema: InventoryMovementSchema,
    mutex,
  });

  const cryptoService = new CryptoService();
  const sessionService = new SessionService();

  const authService = new AuthService(
    userRepo,
    configRepo,
    syncStateRepo,
    cryptoService,
    sessionService
  );
  const userService = new UserService(userRepo, syncStateRepo, cryptoService);
  const categoryService = new CategoryService(categoryRepo, productRepo, syncStateRepo);
  const productService = new ProductService(
    productRepo,
    inventoryMovementRepo,
    syncStateRepo,
    txCoordinator
  );
  const inventoryService = new InventoryService(
    productRepo,
    inventoryMovementRepo,
    syncStateRepo,
    txCoordinator
  );

  return {
    paths,
    mutex,
    txCoordinator,
    backupService,
    migrationService,
    cryptoService,
    sessionService,
    configRepo,
    syncStateRepo,
    userRepo,
    categoryRepo,
    productRepo,
    inventoryMovementRepo,
    authService,
    userService,
    categoryService,
    productService,
    inventoryService,
  };
}
