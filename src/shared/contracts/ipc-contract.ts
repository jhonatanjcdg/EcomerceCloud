import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  BackupEntry,
  CashMovement,
  CashRegister,
  Category,
  Customer,
  CustomerPayment,
  InventoryMovement,
  Product,
  PublicStoreConfig,
  PublicUser,
  Sale,
} from '@shared/schemas';
import {
  BootstrapStatusDto,
  CreateUserDto,
  InitialSetupDto,
  InitialSetupResponse,
  LoginPasswordDto,
  LoginPinDto,
  UpdateUserDto,
  UsersListQueryDto,
} from './dtos/auth.dto';
import {
  AdjustStockDto,
  CategoriesListQueryDto,
  DeleteByIdDto,
  FindProductByCodeDto,
  InventoryListMovementsDto,
  ProductsListQueryDto,
  UpsertCategoryDto,
  UpsertProductDto,
} from './dtos/catalog.dto';
import {
  AddCashMovementDto,
  CashHistoryQueryDto,
  CashLiveSummary,
  CloseCashRegisterDto,
  CreateSaleDto,
  CustomersListQueryDto,
  DashboardMetrics,
  DashboardReportQueryDto,
  ExportReportDto,
  ListCustomerPaymentsDto,
  OpenCashRegisterDto,
  RecordCustomerPaymentDto,
  ReprintTicketDto,
  SaleByIdDto,
  SalesListQueryDto,
  UpsertCustomerDto,
  VoidSaleDto,
} from './dtos/commerce.dto';
import {
  PrinterDevice,
  RestoreBackupDto,
  RestoreBackupResult,
  SyncRunResult,
  SyncStatusSummary,
  TestPrintDto,
  UpdateStoreConfigDto,
} from './dtos/system.dto';

export interface IpcChannelMap {
  [IPC_CHANNELS.AUTH_GET_BOOTSTRAP_STATUS]: { req: void; res: BootstrapStatusDto };
  [IPC_CHANNELS.AUTH_INITIAL_SETUP]: { req: InitialSetupDto; res: InitialSetupResponse };
  [IPC_CHANNELS.AUTH_LOGIN_PASSWORD]: { req: LoginPasswordDto; res: { user: PublicUser } };
  [IPC_CHANNELS.AUTH_LOGIN_PIN]: { req: LoginPinDto; res: { user: PublicUser } };
  [IPC_CHANNELS.AUTH_LOGOUT]: { req: void; res: { loggedOut: true } };

  [IPC_CHANNELS.USERS_LIST]: { req: UsersListQueryDto; res: PublicUser[] };
  [IPC_CHANNELS.USERS_CREATE]: { req: CreateUserDto; res: PublicUser };
  [IPC_CHANNELS.USERS_UPDATE]: { req: UpdateUserDto; res: PublicUser };

  [IPC_CHANNELS.CATEGORIES_LIST]: { req: CategoriesListQueryDto; res: Category[] };
  [IPC_CHANNELS.CATEGORIES_UPSERT]: { req: UpsertCategoryDto; res: Category };
  [IPC_CHANNELS.CATEGORIES_DELETE]: { req: DeleteByIdDto; res: { deletedId: string } };

  [IPC_CHANNELS.PRODUCTS_LIST]: { req: ProductsListQueryDto; res: Product[] };
  [IPC_CHANNELS.PRODUCTS_FIND_BY_CODE]: { req: FindProductByCodeDto; res: Product | null };
  [IPC_CHANNELS.PRODUCTS_UPSERT]: { req: UpsertProductDto; res: Product };
  [IPC_CHANNELS.PRODUCTS_DELETE]: { req: DeleteByIdDto; res: { deletedId: string } };

  [IPC_CHANNELS.INVENTORY_LIST_MOVEMENTS]: {
    req: InventoryListMovementsDto;
    res: InventoryMovement[];
  };
  [IPC_CHANNELS.INVENTORY_ADJUST_STOCK]: {
    req: AdjustStockDto;
    res: { product: Product; movement: InventoryMovement };
  };
  [IPC_CHANNELS.INVENTORY_LOW_STOCK_ALERTS]: { req: void; res: Product[] };

  [IPC_CHANNELS.SALES_CREATE]: {
    req: CreateSaleDto;
    res: { sale: Sale; printed: boolean };
  };
  [IPC_CHANNELS.SALES_LIST]: { req: SalesListQueryDto; res: Sale[] };
  [IPC_CHANNELS.SALES_GET_BY_ID]: { req: SaleByIdDto; res: Sale };
  [IPC_CHANNELS.SALES_VOID]: { req: VoidSaleDto; res: Sale };
  [IPC_CHANNELS.SALES_REPRINT_TICKET]: { req: ReprintTicketDto; res: { printed: boolean } };

  [IPC_CHANNELS.CASH_GET_CURRENT]: {
    req: void;
    res: { session: CashRegister | null; liveSummary: CashLiveSummary | null };
  };
  [IPC_CHANNELS.CASH_OPEN]: { req: OpenCashRegisterDto; res: CashRegister };
  [IPC_CHANNELS.CASH_ADD_MOVEMENT]: { req: AddCashMovementDto; res: CashMovement };
  [IPC_CHANNELS.CASH_CLOSE]: { req: CloseCashRegisterDto; res: CashRegister };
  [IPC_CHANNELS.CASH_LIST_HISTORY]: { req: CashHistoryQueryDto; res: CashRegister[] };

  [IPC_CHANNELS.CUSTOMERS_LIST]: { req: CustomersListQueryDto; res: Customer[] };
  [IPC_CHANNELS.CUSTOMERS_UPSERT]: { req: UpsertCustomerDto; res: Customer };
  [IPC_CHANNELS.CUSTOMERS_RECORD_PAYMENT]: {
    req: RecordCustomerPaymentDto;
    res: { customer: Customer; payment: CustomerPayment };
  };
  [IPC_CHANNELS.CUSTOMERS_LIST_PAYMENTS]: {
    req: ListCustomerPaymentsDto;
    res: CustomerPayment[];
  };

  [IPC_CHANNELS.REPORTS_DASHBOARD]: { req: DashboardReportQueryDto; res: DashboardMetrics };
  [IPC_CHANNELS.REPORTS_EXPORT]: {
    req: ExportReportDto;
    res: { savedPath: string; rowCount: number };
  };

  [IPC_CHANNELS.CONFIG_GET]: { req: void; res: PublicStoreConfig };
  [IPC_CHANNELS.CONFIG_UPDATE]: { req: UpdateStoreConfigDto; res: PublicStoreConfig };
  [IPC_CHANNELS.PRINTER_LIST_DEVICES]: { req: void; res: PrinterDevice[] };
  [IPC_CHANNELS.PRINTER_TEST_TICKET]: { req: TestPrintDto; res: { printed: boolean } };
  [IPC_CHANNELS.BACKUP_LIST]: { req: void; res: BackupEntry[] };
  [IPC_CHANNELS.BACKUP_CREATE_MANUAL]: { req: void; res: BackupEntry };
  [IPC_CHANNELS.BACKUP_EXPORT_FILE]: { req: void; res: { exportedPath: string } };
  [IPC_CHANNELS.BACKUP_RESTORE_FILE]: { req: RestoreBackupDto; res: RestoreBackupResult };
  [IPC_CHANNELS.SYNC_GET_STATUS]: { req: void; res: SyncStatusSummary };
  [IPC_CHANNELS.SYNC_TRIGGER_NOW]: { req: void; res: SyncRunResult };
  [IPC_CHANNELS.UPDATER_CHECK]: { req: void; res: { status: string } };
  [IPC_CHANNELS.UPDATER_INSTALL_AND_RESTART]: { req: void; res: void };
}
