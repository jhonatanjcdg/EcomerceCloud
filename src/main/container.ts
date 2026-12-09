import { DEFAULT_BACKUP_RETENTION_DAYS } from '@shared/constants/app.constants';
import { MigrationService } from '@main/migrations/migration.service';
import { FileMutex } from '@main/persistence/file-mutex';
import {
  PersistencePaths,
  ensurePersistenceDirectories,
  resolveElectronUserDataPaths,
} from '@main/persistence/paths';
import {
  AppRepositories,
  createAppRepositories,
} from '@main/persistence/repositories.factory';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { AuthService } from '@main/services/auth.service';
import { BackupService } from '@main/services/backup.service';
import { CashRegisterService } from '@main/services/cash-register.service';
import { CategoryService } from '@main/services/category.service';
import { CryptoService } from '@main/services/crypto.service';
import { CustomerService } from '@main/services/customer.service';
import { InventoryService } from '@main/services/inventory.service';
import { PrintService } from '@main/services/print.service';
import { ProductService } from '@main/services/product.service';
import { ReportService } from '@main/services/report.service';
import { SaleService } from '@main/services/sale.service';
import { SessionService } from '@main/services/session.service';
import { CloudSyncService } from '@main/services/sync/cloud-sync.service';
import { UpdaterService } from '@main/services/updater.service';
import { UserService } from '@main/services/user.service';

export interface AppContainer extends AppRepositories {
  paths: PersistencePaths;
  mutex: FileMutex;
  txCoordinator: TransactionCoordinator;
  backupService: BackupService;
  migrationService: MigrationService;
  cryptoService: CryptoService;
  sessionService: SessionService;
  authService: AuthService;
  userService: UserService;
  categoryService: CategoryService;
  productService: ProductService;
  inventoryService: InventoryService;
  cashRegisterService: CashRegisterService;
  customerService: CustomerService;
  printService: PrintService;
  saleService: SaleService;
  reportService: ReportService;
  cloudSyncService: CloudSyncService;
  updaterService: UpdaterService;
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

  const repos = createAppRepositories(paths, mutex);
  const cryptoService = new CryptoService();
  const sessionService = new SessionService();

  const authService = new AuthService(
    repos.userRepo,
    repos.configRepo,
    repos.syncStateRepo,
    cryptoService,
    sessionService
  );
  const userService = new UserService(repos.userRepo, repos.syncStateRepo, cryptoService);
  const categoryService = new CategoryService(
    repos.categoryRepo,
    repos.productRepo,
    repos.syncStateRepo
  );
  const productService = new ProductService(
    repos.productRepo,
    repos.inventoryMovementRepo,
    repos.syncStateRepo,
    txCoordinator
  );
  const inventoryService = new InventoryService(
    repos.productRepo,
    repos.inventoryMovementRepo,
    repos.syncStateRepo,
    txCoordinator
  );
  const cashRegisterService = new CashRegisterService(
    repos.cashRegisterRepo,
    repos.cashMovementRepo,
    repos.saleRepo,
    repos.customerPaymentRepo,
    repos.syncStateRepo
  );
  const customerService = new CustomerService(
    repos.customerRepo,
    repos.customerPaymentRepo,
    repos.syncStateRepo,
    cashRegisterService,
    txCoordinator
  );
  const printService = new PrintService();
  const saleService = new SaleService(
    repos.saleRepo,
    repos.productRepo,
    repos.inventoryMovementRepo,
    repos.customerRepo,
    repos.configRepo,
    repos.syncStateRepo,
    cashRegisterService,
    txCoordinator,
    printService
  );
  const reportService = new ReportService(
    repos.saleRepo,
    repos.productRepo,
    repos.inventoryMovementRepo,
    repos.customerRepo,
    repos.configRepo
  );
  const cloudSyncService = new CloudSyncService(
    repos.configRepo,
    repos.syncStateRepo,
    {
      users: repos.userRepo,
      categories: repos.categoryRepo,
      products: repos.productRepo,
      inventory_movements: repos.inventoryMovementRepo,
      sales: repos.saleRepo,
      cash_registers: repos.cashRegisterRepo,
      cash_movements: repos.cashMovementRepo,
      customers: repos.customerRepo,
      customer_payments: repos.customerPaymentRepo,
    },
    cryptoService
  );
  const updaterService = new UpdaterService();

  return {
    paths,
    mutex,
    txCoordinator,
    backupService,
    migrationService,
    cryptoService,
    sessionService,
    ...repos,
    authService,
    userService,
    categoryService,
    productService,
    inventoryService,
    cashRegisterService,
    customerService,
    printService,
    saleService,
    reportService,
    cloudSyncService,
    updaterService,
  };
}
