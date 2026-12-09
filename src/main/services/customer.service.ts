import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  CustomersListQueryDto,
  ListCustomerPaymentsDto,
  RecordCustomerPaymentDto,
  UpsertCustomerDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { hasPermission } from '@shared/domain';
import {
  Customer,
  CustomerPayment,
  SyncState,
  UserRole,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { CashRegisterService } from './cash-register.service';

export class CustomerService {
  constructor(
    private readonly customerRepo: IDataRepository<Customer>,
    private readonly paymentRepo: IDataRepository<CustomerPayment>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly cashRegisterService: CashRegisterService,
    private readonly txCoordinator: TransactionCoordinator
  ) {}

  async list(dto: CustomersListQueryDto): Promise<Customer[]> {
    const all = await this.customerRepo.findAll();
    const search = dto.search?.trim().toLowerCase() ?? '';

    return all
      .filter((c) => {
        if (!dto.includeInactive && !c.isActive) return false;
        if (dto.withDebtOnly && c.currentDebtCents <= 0) return false;
        if (search.length > 0) {
          const matchesName = c.fullName.toLowerCase().includes(search);
          const matchesDoc = c.documentId.toLowerCase().includes(search);
          const matchesPhone = c.phone.toLowerCase().includes(search);
          if (!matchesName && !matchesDoc && !matchesPhone) return false;
        }
        return true;
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'es'));
  }

  async upsert(dto: UpsertCustomerDto, actorRole: UserRole): Promise<Customer> {
    const canEditCredit = hasPermission(actorRole, 'customers:edit_credit_limit');
    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    if (dto.id) {
      const existing = await this.customerRepo.findById(dto.id);
      if (!existing) {
        throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Cliente no encontrado.');
      }

      const creditChanged =
        (dto.creditLimitCents !== undefined && dto.creditLimitCents !== existing.creditLimitCents) ||
        (dto.allowCredit !== undefined && dto.allowCredit !== existing.allowCredit);

      if (creditChanged && !canEditCredit) {
        throw new AppDomainError(
          ERROR_CODES.FORBIDDEN,
          'Solo el administrador puede modificar el cupo o permiso de fiado.'
        );
      }

      return this.customerRepo.upsert({
        ...existing,
        fullName: dto.fullName.trim(),
        documentId: dto.documentId?.trim() ?? existing.documentId,
        phone: dto.phone?.trim() ?? existing.phone,
        address: dto.address?.trim() ?? existing.address,
        creditLimitCents: dto.creditLimitCents ?? existing.creditLimitCents,
        allowCredit: dto.allowCredit ?? existing.allowCredit,
        notes: dto.notes?.trim() ?? existing.notes,
        isActive: dto.isActive ?? existing.isActive,
        updatedAt: now,
        syncStatus: 'pending',
        deviceId: syncState.deviceId,
        version: existing.version + 1,
      });
    }

    if ((dto.creditLimitCents ?? 0) > 0 && !canEditCredit) {
      throw new AppDomainError(
        ERROR_CODES.FORBIDDEN,
        'Solo el administrador puede asignar un límite de crédito.'
      );
    }

    return this.customerRepo.upsert({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      fullName: dto.fullName.trim(),
      documentId: dto.documentId?.trim() ?? '',
      phone: dto.phone?.trim() ?? '',
      address: dto.address?.trim() ?? '',
      creditLimitCents: dto.creditLimitCents ?? 0,
      allowCredit: dto.allowCredit ?? true,
      currentDebtCents: 0,
      notes: dto.notes?.trim() ?? '',
      isActive: dto.isActive ?? true,
    });
  }

  async recordPayment(
    dto: RecordCustomerPaymentDto,
    userId: string
  ): Promise<{ customer: Customer; payment: CustomerPayment }> {
    const openSession = await this.cashRegisterService.requireOpenSession();
    const customer = await this.customerRepo.findById(dto.customerId);
    if (!customer || !customer.isActive) {
      throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Cliente no encontrado o inactivo.');
    }
    if (customer.currentDebtCents <= 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'El cliente no tiene deuda pendiente.'
      );
    }
    if (dto.amountCents > customer.currentDebtCents) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'El monto del abono no puede superar la deuda actual del cliente.'
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    const previousDebtCents = customer.currentDebtCents;
    const newDebtCents = previousDebtCents - dto.amountCents;

    const updatedCustomer: Customer = {
      ...customer,
      currentDebtCents: newDebtCents,
      updatedAt: now,
      syncStatus: 'pending',
      deviceId: syncState.deviceId,
      version: customer.version + 1,
    };

    const payment: CustomerPayment = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      customerId: customer.id,
      cashRegisterId: openSession.id,
      userId,
      saleId: dto.saleId ?? null,
      method: dto.method,
      amountCents: dto.amountCents,
      previousDebtCents,
      newDebtCents,
      reference: dto.reference?.trim() ?? '',
      note: dto.note?.trim() ?? '',
    };

    const custBatch = await this.customerRepo.buildNextEnvelope((curr) =>
      curr.map((c) => (c.id === updatedCustomer.id ? updatedCustomer : c))
    );
    const payBatch = await this.paymentRepo.buildNextEnvelope((curr) => [...curr, payment]);

    await this.txCoordinator.runAtomicBatch(
      [
        TransactionCoordinator.createOperation(
          'customers',
          this.customerRepo.filePath,
          custBatch.beforeEnvelope,
          custBatch.afterEnvelope
        ),
        TransactionCoordinator.createOperation(
          'customer_payments',
          this.paymentRepo.filePath,
          payBatch.beforeEnvelope,
          payBatch.afterEnvelope
        ),
      ],
      async () => {
        await this.customerRepo.reload();
        await this.paymentRepo.reload();
      }
    );

    return { customer: updatedCustomer, payment };
  }

  async listPayments(dto: ListCustomerPaymentsDto): Promise<CustomerPayment[]> {
    const all = await this.paymentRepo.findAll();
    return all
      .filter((p) => {
        if (dto.customerId && p.customerId !== dto.customerId) return false;
        if (dto.fromDate && p.createdAt < dto.fromDate) return false;
        if (dto.toDate && p.createdAt > dto.toDate) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
