import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import { PublicUser } from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { createAppRepositories } from '@main/persistence/repositories.factory';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { CashRegisterService } from '@main/services/cash-register.service';
import { CustomerService } from '@main/services/customer.service';
import { ProductService } from '@main/services/product.service';
import { renderReceiptHtml } from '@main/services/print.service';
import { SaleService } from '@main/services/sale.service';

function makeActor(role: 'admin' | 'cashier'): PublicUser {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'pending',
    syncedAt: null,
    deviceId: randomUUID(),
    version: 1,
    username: role,
    fullName: role === 'admin' ? 'Carlos Dueño' : 'María Cajera',
    role,
    pinEnabled: false,
    isActive: true,
    lastLoginAt: now,
  };
}

describe('SaleService & Receipt HTML', () => {
  let tempDir: string;
  let cashService: CashRegisterService;
  let productService: ProductService;
  let customerService: CustomerService;
  let saleService: SaleService;
  let repos: ReturnType<typeof createAppRepositories>;
  const admin = makeActor('admin');
  const cashier = makeActor('cashier');

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-sale-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    const mutex = new FileMutex();
    const txCoordinator = new TransactionCoordinator(paths, mutex);
    repos = createAppRepositories(paths, mutex);

    cashService = new CashRegisterService(
      repos.cashRegisterRepo,
      repos.cashMovementRepo,
      repos.saleRepo,
      repos.customerPaymentRepo,
      repos.syncStateRepo
    );
    productService = new ProductService(
      repos.productRepo,
      repos.inventoryMovementRepo,
      repos.syncStateRepo,
      txCoordinator
    );
    customerService = new CustomerService(
      repos.customerRepo,
      repos.customerPaymentRepo,
      repos.syncStateRepo,
      cashService,
      txCoordinator
    );
    saleService = new SaleService(
      repos.saleRepo,
      repos.productRepo,
      repos.inventoryMovementRepo,
      repos.customerRepo,
      repos.configRepo,
      repos.syncStateRepo,
      cashService,
      txCoordinator
    );
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('commits atomic sale (sales + stock + kardex + customer credit + receipt sequence) and voids cleanly', async () => {
    const product = await productService.upsert(
      {
        sku: 'PAN-01',
        name: 'Pan Tajado',
        costPriceCents: 3000,
        salePriceCents: 5000,
        stock: 10,
        minStock: 2,
      },
      admin.id
    );
    const customer = await customerService.upsert(
      { fullName: 'Juan Fiado', creditLimitCents: 20000, allowCredit: true },
      'admin'
    );

    // Closed cash register blocks sale
    await expect(
      saleService.create(
        {
          items: [{ productId: product.id, quantity: 1 }],
          payments: [{ method: 'cash', amountCents: 5000, tenderedCents: 5000 }],
        },
        cashier
      )
    ).rejects.toMatchObject({ code: 'CASH_REGISTER_CLOSED' });

    await cashService.open({ openingFloatCents: 50000 }, cashier.id);

    // Mixed payment: 2x5000 = 10000 -> 6000 cash (tendered 10000, change 4000) + 4000 credit
    const { sale } = await saleService.create(
      {
        customerId: customer.id,
        items: [{ productId: product.id, quantity: 2 }],
        payments: [
          { method: 'cash', amountCents: 6000, tenderedCents: 10000 },
          { method: 'credit', amountCents: 4000 },
        ],
      },
      cashier
    );

    expect(sale.receiptNumber).toBe('T1-000001');
    expect(sale.totalCents).toBe(10000);
    expect(sale.payments[0]?.changeCents).toBe(4000);

    const updatedProduct = await repos.productRepo.findById(product.id);
    expect(updatedProduct?.stock).toBe(8);

    const updatedCustomer = await repos.customerRepo.findById(customer.id);
    expect(updatedCustomer?.currentDebtCents).toBe(4000);

    const movements = await repos.inventoryMovementRepo.query((m) => m.productId === product.id);
    expect(movements.some((m) => m.type === 'sale_out' && m.quantityDelta === -2)).toBe(true);

    const liveCash = await cashService.getCurrent();
    // 50000 float + 6000 cash sale = 56000
    expect(liveCash.liveSummary?.expectedCashCents).toBe(56000);
    expect(liveCash.liveSummary?.creditSalesCents).toBe(4000);

    // Receipt HTML renders properly
    const config = await repos.configRepo.get();
    const html = renderReceiptHtml(sale, config, cashier.fullName);
    expect(html).toContain('T1-000001');
    expect(html).toContain('Pan Tajado');
    expect(html).toContain('Vuelto');

    // Void sale restores stock, kardex, and customer credit
    const voided = await saleService.voidSale({ saleId: sale.id, reason: 'Error de digitación' }, admin);
    expect(voided.status).toBe('voided');
    expect((await repos.productRepo.findById(product.id))?.stock).toBe(10);
    expect((await repos.customerRepo.findById(customer.id))?.currentDebtCents).toBe(0);
    expect(
      (await repos.inventoryMovementRepo.query((m) => m.type === 'sale_void_in')).length
    ).toBe(1);
  });

  it('blocks insufficient stock, credit limit exceeded, and scopes cashier sales list to open shift', async () => {
    expect(CURRENT_SCHEMA_VERSIONS.sales).toBe(1);
    const prod = await productService.upsert(
      {
        sku: 'LECHE-1',
        name: 'Leche 1L',
        costPriceCents: 2500,
        salePriceCents: 4000,
        stock: 3,
        minStock: 1,
      },
      admin.id
    );
    const customer = await customerService.upsert(
      { fullName: 'Cliente Tope', creditLimitCents: 5000, allowCredit: true },
      'admin'
    );

    await cashService.open({ openingFloatCents: 0 }, cashier.id);

    await expect(
      saleService.create(
        {
          items: [{ productId: prod.id, quantity: 5 }],
          payments: [{ method: 'cash', amountCents: 20000, tenderedCents: 20000 }],
        },
        cashier
      )
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });

    await expect(
      saleService.create(
        {
          customerId: customer.id,
          items: [{ productId: prod.id, quantity: 2 }],
          payments: [{ method: 'credit', amountCents: 8000 }],
        },
        cashier
      )
    ).rejects.toMatchObject({ code: 'CREDIT_LIMIT_EXCEEDED' });

    await saleService.create(
      {
        items: [{ productId: prod.id, quantity: 1 }],
        payments: [{ method: 'cash', amountCents: 4000, tenderedCents: 4000 }],
      },
      cashier
    );

    expect(await saleService.list({}, cashier)).toHaveLength(1);
    await cashService.close({ countedCashCents: 4000 }, cashier.id);
    // After shift closes, cashier sees 0 open-shift sales, admin sees 1 historical sale
    expect(await saleService.list({}, cashier)).toHaveLength(0);
    expect(await saleService.list({}, admin)).toHaveLength(1);
  });
});
