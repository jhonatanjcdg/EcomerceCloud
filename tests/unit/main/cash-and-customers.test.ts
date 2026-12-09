import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import {
  CashMovement,
  CashMovementSchema,
  CashRegister,
  CashRegisterSchema,
  Customer,
  CustomerPayment,
  CustomerPaymentSchema,
  CustomerSchema,
  Sale,
  SaleSchema,
  SyncState,
  SyncStateSchema,
} from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { LocalSingletonRepository } from '@main/persistence/local-singleton.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { CashRegisterService } from '@main/services/cash-register.service';
import { CustomerService } from '@main/services/customer.service';

describe('CashRegisterService & CustomerService', () => {
  let tempDir: string;
  let customerRepo: LocalJsonRepository<Customer>;
  let cashRegisterService: CashRegisterService;
  let customerService: CustomerService;
  const userId = randomUUID();
  const deviceId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-cash-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    const mutex = new FileMutex();
    const txCoordinator = new TransactionCoordinator(paths, mutex);

    const cashRegisterRepo = new LocalJsonRepository<CashRegister>({
      entity: 'cash_registers',
      filePath: paths.getEntityFilePath('cash_registers'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.cash_registers,
      recordSchema: CashRegisterSchema,
      mutex,
    });
    const cashMovementRepo = new LocalJsonRepository<CashMovement>({
      entity: 'cash_movements',
      filePath: paths.getEntityFilePath('cash_movements'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.cash_movements,
      recordSchema: CashMovementSchema,
      mutex,
    });
    const saleRepo = new LocalJsonRepository<Sale>({
      entity: 'sales',
      filePath: paths.getEntityFilePath('sales'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sales,
      recordSchema: SaleSchema,
      mutex,
    });
    customerRepo = new LocalJsonRepository<Customer>({
      entity: 'customers',
      filePath: paths.getEntityFilePath('customers'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.customers,
      recordSchema: CustomerSchema,
      mutex,
    });
    const customerPaymentRepo = new LocalJsonRepository<CustomerPayment>({
      entity: 'customer_payments',
      filePath: paths.getEntityFilePath('customer_payments'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.customer_payments,
      recordSchema: CustomerPaymentSchema,
      mutex,
    });
    const syncStateRepo = new LocalSingletonRepository<SyncState>({
      entity: 'sync_state',
      filePath: paths.getEntityFilePath('sync_state'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sync_state,
      dataSchema: SyncStateSchema,
      mutex,
      createDefault: () => ({
        deviceId,
        terminalCode: 'T1',
        lastReceiptSequence: 0,
        lastPullCursor: null,
        lastSuccessfulSyncAt: null,
        lastSyncError: null,
        conflicts: [],
      }),
    });

    cashRegisterService = new CashRegisterService(
      cashRegisterRepo,
      cashMovementRepo,
      saleRepo,
      customerPaymentRepo,
      syncStateRepo
    );
    customerService = new CustomerService(
      customerRepo,
      customerPaymentRepo,
      syncStateRepo,
      cashRegisterService,
      txCoordinator
    );
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('enforces open/close rules, calculates cash movements + customer payments, and computes discrepancy', async () => {
    await expect(
      cashRegisterService.addMovement(
        { type: 'cash_in', amountCents: 10000, reason: 'Sin caja' },
        userId
      )
    ).rejects.toMatchObject({ code: 'CASH_REGISTER_CLOSED' });

    const opened = await cashRegisterService.open({ openingFloatCents: 100000 }, userId);
    expect(opened.status).toBe('open');

    await expect(
      cashRegisterService.open({ openingFloatCents: 50000 }, userId)
    ).rejects.toMatchObject({ code: 'CASH_REGISTER_ALREADY_OPEN' });

    await cashRegisterService.addMovement(
      { type: 'cash_in', amountCents: 20000, reason: 'Sencillo' },
      userId
    );
    await cashRegisterService.addMovement(
      { type: 'cash_out', amountCents: 15000, reason: 'Domicilio' },
      userId
    );

    const customer = await customerService.upsert(
      { fullName: 'Don Pedro', creditLimitCents: 200000, allowCredit: true },
      'admin'
    );
    await customerRepo.upsert({ ...customer, currentDebtCents: 50000 });

    await customerService.recordPayment(
      { customerId: customer.id, method: 'cash', amountCents: 30000, note: 'Abono parcial' },
      userId
    );

    const current = await cashRegisterService.getCurrent();
    // 100000 + 20000 - 15000 + 30000 = 135000
    expect(current.liveSummary?.expectedCashCents).toBe(135000);

    const closed = await cashRegisterService.close(
      { countedCashCents: 133000, closingNotes: 'Faltaron 2000' },
      userId
    );
    expect(closed.status).toBe('closed');
    expect(closed.expectedCashCents).toBe(135000);
    expect(closed.discrepancyCents).toBe(-2000);
  });

  it('enforces RBAC on customer credit limits and validates debt payments atomically', async () => {
    await expect(
      customerService.upsert(
        { fullName: 'Cliente X', creditLimitCents: 100000 },
        'cashier'
      )
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const customer = await customerService.upsert({ fullName: 'Cliente Y' }, 'cashier');
    await customerRepo.upsert({ ...customer, currentDebtCents: 40000 });

    // Closed cash register blocks payment
    await expect(
      customerService.recordPayment(
        { customerId: customer.id, method: 'cash', amountCents: 10000 },
        userId
      )
    ).rejects.toMatchObject({ code: 'CASH_REGISTER_CLOSED' });

    await cashRegisterService.open({ openingFloatCents: 0 }, userId);

    // Overpayment blocked
    await expect(
      customerService.recordPayment(
        { customerId: customer.id, method: 'cash', amountCents: 50000 },
        userId
      )
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    const paymentRes = await customerService.recordPayment(
      { customerId: customer.id, method: 'transfer', amountCents: 25000, reference: 'TRF-99' },
      userId
    );
    expect(paymentRes.customer.currentDebtCents).toBe(15000);
    expect(paymentRes.payment.previousDebtCents).toBe(40000);
    expect(paymentRes.payment.newDebtCents).toBe(15000);

    const payments = await customerService.listPayments({ customerId: customer.id });
    expect(payments).toHaveLength(1);
  });
});
