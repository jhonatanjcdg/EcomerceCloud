import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { CreateSaleDto, SalesListQueryDto, VoidSaleDto } from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { calculatePaymentSummary, calculateSaleTotals } from '@shared/domain';
import {
  Customer,
  InventoryMovement,
  Product,
  PublicUser,
  Sale,
  SalePayment,
  StoreConfig,
  SyncState,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { CashRegisterService } from './cash-register.service';
import { PrintService } from './print.service';
import {
  commitSaleBatch,
  prepareSaleItemsAndStock,
  prepareVoidStockRestore,
} from './sale-tx.helper';

export class SaleService {
  constructor(
    private readonly saleRepo: IDataRepository<Sale>,
    private readonly productRepo: IDataRepository<Product>,
    private readonly movementRepo: IDataRepository<InventoryMovement>,
    private readonly customerRepo: IDataRepository<Customer>,
    private readonly configRepo: ISingletonRepository<StoreConfig>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly cashRegisterService: CashRegisterService,
    private readonly txCoordinator: TransactionCoordinator,
    private readonly printService?: PrintService
  ) {}

  private get repos() {
    return {
      saleRepo: this.saleRepo,
      productRepo: this.productRepo,
      movementRepo: this.movementRepo,
      customerRepo: this.customerRepo,
      syncStateRepo: this.syncStateRepo,
    };
  }

  async create(
    dto: CreateSaleDto,
    actor: PublicUser
  ): Promise<{ sale: Sale; printed: boolean }> {
    const openSession = await this.cashRegisterService.requireOpenSession();
    const config = await this.configRepo.get();
    const syncState = await this.syncStateRepo.get();
    const now = new Date().toISOString();
    const saleId = randomUUID();

    const { saleItems, calculatedLines, productUpdates, newMovements } =
      await prepareSaleItemsAndStock(
        this.productRepo,
        dto,
        config,
        saleId,
        actor.id,
        syncState.deviceId,
        now
      );

    const totals = calculateSaleTotals(calculatedLines, dto.cartDiscountCents ?? 0);
    const paymentSummary = calculatePaymentSummary(totals.totalCents, dto.payments);
    const updatedCustomer = await this.resolveCustomerCreditUpdate(
      dto.customerId ?? null,
      paymentSummary.creditAmountCents,
      now,
      syncState.deviceId
    );

    const nextSeq = syncState.lastReceiptSequence + 1;
    const receiptNumber = `${syncState.terminalCode}-${String(nextSeq).padStart(6, '0')}`;
    const payments: SalePayment[] = paymentSummary.payments.map((p, idx) => ({
      id: randomUUID(),
      method: p.method,
      amountCents: p.amountCents,
      tenderedCents: p.tenderedCents,
      changeCents: p.changeCents,
      reference: dto.payments[idx]?.reference?.trim() ?? '',
    }));

    const sale: Sale = {
      id: saleId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      receiptNumber,
      cashRegisterId: openSession.id,
      cashierUserId: actor.id,
      customerId: dto.customerId ?? null,
      status: 'completed',
      items: saleItems,
      payments,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      totalCostCents: totals.totalCostCents,
      notes: dto.notes?.trim() ?? '',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    };

    await commitSaleBatch(this.repos, this.txCoordinator, {
      sale,
      isNewSale: true,
      nextSyncState: { ...syncState, lastReceiptSequence: nextSeq },
      productUpdates,
      newMovements,
      updatedCustomer,
    });

    let printed = false;
    const shouldPrint =
      (dto.printTicket ?? config.printer.autoPrintOnSale) &&
      config.printer.enabled &&
      this.printService;
    if (shouldPrint) {
      try {
        printed = await this.printService.printSaleReceipt(sale, config, actor.fullName);
      } catch {
        printed = false;
      }
    }

    return { sale, printed };
  }

  private async resolveCustomerCreditUpdate(
    customerId: string | null,
    creditAmountCents: number,
    now: string,
    deviceId: string
  ): Promise<Customer | null> {
    if (creditAmountCents <= 0) return null;
    if (!customerId) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Debe seleccionar un cliente para ventas con fiado / crédito.'
      );
    }
    const customer = await this.customerRepo.findById(customerId);
    if (!customer || !customer.isActive || !customer.allowCredit) {
      throw new AppDomainError(
        ERROR_CODES.FORBIDDEN,
        'El cliente seleccionado no existe o no tiene crédito habilitado.'
      );
    }
    const nextDebt = customer.currentDebtCents + creditAmountCents;
    if (customer.creditLimitCents > 0 && nextDebt > customer.creditLimitCents) {
      throw new AppDomainError(
        ERROR_CODES.CREDIT_LIMIT_EXCEEDED,
        `El fiado excede el cupo máximo del cliente (${customer.fullName}).`
      );
    }
    return {
      ...customer,
      currentDebtCents: nextDebt,
      updatedAt: now,
      syncStatus: 'pending',
      deviceId,
      version: customer.version + 1,
    };
  }

  async list(dto: SalesListQueryDto, actor: PublicUser): Promise<Sale[]> {
    const all = await this.saleRepo.findAll();
    let cashRegisterFilter = dto.cashRegisterId;

    if (actor.role === 'cashier') {
      const openSession = await this.cashRegisterService.findOpenSession();
      if (!openSession) return [];
      cashRegisterFilter = openSession.id;
    }

    const search = dto.search?.trim().toLowerCase() ?? '';
    return all
      .filter((s) => {
        if (cashRegisterFilter && s.cashRegisterId !== cashRegisterFilter) return false;
        if (dto.customerId && s.customerId !== dto.customerId) return false;
        if (dto.status && s.status !== dto.status) return false;
        if (dto.fromDate && s.createdAt < dto.fromDate) return false;
        if (dto.toDate && s.createdAt > dto.toDate) return false;
        if (search && !s.receiptNumber.toLowerCase().includes(search)) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getById(id: string): Promise<Sale> {
    const sale = await this.saleRepo.findById(id);
    if (!sale) {
      throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Venta no encontrada.');
    }
    return sale;
  }

  async voidSale(dto: VoidSaleDto, actor: PublicUser): Promise<Sale> {
    const sale = await this.getById(dto.saleId);
    if (sale.status === 'voided') {
      throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La venta ya se encuentra anulada.');
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    const { productUpdates, voidMovements } = await prepareVoidStockRestore(
      this.productRepo,
      sale,
      actor.id,
      syncState.deviceId,
      now
    );

    const voidedSale: Sale = {
      ...sale,
      status: 'voided',
      voidedAt: now,
      voidedByUserId: actor.id,
      voidReason: dto.reason.trim(),
      updatedAt: now,
      syncStatus: 'pending',
      deviceId: syncState.deviceId,
      version: sale.version + 1,
    };

    const creditTotal = sale.payments
      .filter((p) => p.method === 'credit')
      .reduce((acc, p) => acc + p.amountCents, 0);

    let updatedCustomer: Customer | null = null;
    if (creditTotal > 0 && sale.customerId) {
      const customer = await this.customerRepo.findById(sale.customerId);
      if (customer) {
        updatedCustomer = {
          ...customer,
          currentDebtCents: Math.max(0, customer.currentDebtCents - creditTotal),
          updatedAt: now,
          syncStatus: 'pending',
          deviceId: syncState.deviceId,
          version: customer.version + 1,
        };
      }
    }

    await commitSaleBatch(this.repos, this.txCoordinator, {
      sale: voidedSale,
      isNewSale: false,
      productUpdates,
      newMovements: voidMovements,
      updatedCustomer,
    });

    return voidedSale;
  }

  async reprintTicket(saleId: string, actor: PublicUser): Promise<{ printed: boolean }> {
    if (!this.printService) {
      throw new AppDomainError(ERROR_CODES.PRINT_ERROR, 'Servicio de impresión no disponible.');
    }
    const sale = await this.getById(saleId);
    const config = await this.configRepo.get();
    const printed = await this.printService.printSaleReceipt(sale, config, actor.fullName);
    return { printed };
  }
}
