import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  AddCashMovementDto,
  CashHistoryQueryDto,
  CashLiveSummary,
  CloseCashRegisterDto,
  OpenCashRegisterDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { calculateDiscrepancy, calculateExpectedCash } from '@shared/domain';
import {
  CashMovement,
  CashRegister,
  CustomerPayment,
  Sale,
  SyncState,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';

export class CashRegisterService {
  constructor(
    private readonly cashRegisterRepo: IDataRepository<CashRegister>,
    private readonly cashMovementRepo: IDataRepository<CashMovement>,
    private readonly saleRepo: IDataRepository<Sale>,
    private readonly customerPaymentRepo: IDataRepository<CustomerPayment>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>
  ) {}

  async findOpenSession(): Promise<CashRegister | null> {
    const openSessions = await this.cashRegisterRepo.query((c) => c.status === 'open');
    return openSessions[0] ?? null;
  }

  async requireOpenSession(): Promise<CashRegister> {
    const session = await this.findOpenSession();
    if (!session) {
      throw new AppDomainError(
        ERROR_CODES.CASH_REGISTER_CLOSED,
        'No hay una caja abierta. Debe abrir caja antes de operar.'
      );
    }
    return session;
  }

  async computeLiveSummary(session: CashRegister): Promise<CashLiveSummary> {
    const [sales, movements, payments] = await Promise.all([
      this.saleRepo.query(
        (s) => s.cashRegisterId === session.id && s.status === 'completed'
      ),
      this.cashMovementRepo.query((m) => m.cashRegisterId === session.id),
      this.customerPaymentRepo.query((p) => p.cashRegisterId === session.id),
    ]);

    let cashSalesCents = 0;
    let transferSalesCents = 0;
    let cardSalesCents = 0;
    let creditSalesCents = 0;

    for (const sale of sales) {
      for (const payment of sale.payments) {
        if (payment.method === 'cash') cashSalesCents += payment.amountCents;
        else if (payment.method === 'transfer') transferSalesCents += payment.amountCents;
        else if (payment.method === 'card') cardSalesCents += payment.amountCents;
        else if (payment.method === 'credit') creditSalesCents += payment.amountCents;
      }
    }

    let cashInCents = 0;
    let cashOutCents = 0;
    for (const mov of movements) {
      if (mov.type === 'cash_in') cashInCents += mov.amountCents;
      else cashOutCents += mov.amountCents;
    }

    let customerPaymentsCashCents = 0;
    for (const p of payments) {
      if (p.method === 'cash') {
        customerPaymentsCashCents += p.amountCents;
      }
    }

    const expectedCashCents = calculateExpectedCash({
      openingFloatCents: session.openingFloatCents,
      cashSalesCents,
      cashCustomerPaymentsCents: customerPaymentsCashCents,
      cashInCents,
      cashOutCents,
    });

    return {
      openingFloatCents: session.openingFloatCents,
      cashSalesCents,
      transferSalesCents,
      cardSalesCents,
      creditSalesCents,
      customerPaymentsCashCents,
      cashInCents,
      cashOutCents,
      expectedCashCents,
      salesCount: sales.length,
    };
  }

  async getCurrent(): Promise<{
    session: CashRegister | null;
    liveSummary: CashLiveSummary | null;
  }> {
    const session = await this.findOpenSession();
    if (!session) {
      return { session: null, liveSummary: null };
    }
    const liveSummary = await this.computeLiveSummary(session);
    return { session, liveSummary };
  }

  async open(dto: OpenCashRegisterDto, userId: string): Promise<CashRegister> {
    const existingOpen = await this.findOpenSession();
    if (existingOpen) {
      throw new AppDomainError(
        ERROR_CODES.CASH_REGISTER_ALREADY_OPEN,
        'Ya existe un turno de caja abierto.'
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    return this.cashRegisterRepo.upsert({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      openedByUserId: userId,
      closedByUserId: null,
      status: 'open',
      openedAt: now,
      closedAt: null,
      openingFloatCents: dto.openingFloatCents,
      expectedCashCents: null,
      countedCashCents: null,
      discrepancyCents: null,
      totalCashSalesCents: null,
      totalTransferSalesCents: null,
      totalCardSalesCents: null,
      totalCreditSalesCents: null,
      totalCustomerPaymentsCashCents: null,
      closingNotes: '',
    });
  }

  async addMovement(dto: AddCashMovementDto, userId: string): Promise<CashMovement> {
    const session = await this.requireOpenSession();
    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    return this.cashMovementRepo.upsert({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      cashRegisterId: session.id,
      userId,
      type: dto.type,
      reason: dto.reason.trim(),
      amountCents: dto.amountCents,
    });
  }

  async close(dto: CloseCashRegisterDto, userId: string): Promise<CashRegister> {
    const session = await this.requireOpenSession();
    const summary = await this.computeLiveSummary(session);
    const discrepancyCents = calculateDiscrepancy(
      dto.countedCashCents,
      summary.expectedCashCents
    );

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    return this.cashRegisterRepo.upsert({
      ...session,
      closedByUserId: userId,
      status: 'closed',
      closedAt: now,
      expectedCashCents: summary.expectedCashCents,
      countedCashCents: dto.countedCashCents,
      discrepancyCents,
      totalCashSalesCents: summary.cashSalesCents,
      totalTransferSalesCents: summary.transferSalesCents,
      totalCardSalesCents: summary.cardSalesCents,
      totalCreditSalesCents: summary.creditSalesCents,
      totalCustomerPaymentsCashCents: summary.customerPaymentsCashCents,
      closingNotes: dto.closingNotes?.trim() ?? '',
      updatedAt: now,
      syncStatus: 'pending',
      deviceId: syncState.deviceId,
      version: session.version + 1,
    });
  }

  async listHistory(dto: CashHistoryQueryDto): Promise<CashRegister[]> {
    const all = await this.cashRegisterRepo.findAll();
    return all
      .filter((c) => {
        if (dto.userId && c.openedByUserId !== dto.userId) return false;
        if (dto.fromDate && c.openedAt < dto.fromDate) return false;
        if (dto.toDate && c.openedAt > dto.toDate) return false;
        return true;
      })
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  }
}
