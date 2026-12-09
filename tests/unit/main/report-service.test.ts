import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Sale } from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { createAppRepositories } from '@main/persistence/repositories.factory';
import { ReportService } from '@main/services/report.service';

describe('ReportService', () => {
  let tempDir: string;
  let repos: ReturnType<typeof createAppRepositories>;
  let reportService: ReportService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-rep-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    const mutex = new FileMutex();
    repos = createAppRepositories(paths, mutex);
    reportService = new ReportService(
      repos.saleRepo,
      repos.productRepo,
      repos.inventoryMovementRepo,
      repos.customerRepo,
      repos.configRepo
    );
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('aggregates KPIs excluding voided and soft-deleted sales, and exports UTF-8 BOM CSV', async () => {
    const now = new Date().toISOString();
    const deviceId = randomUUID();
    const cashRegisterId = randomUUID();
    const cashierUserId = randomUUID();
    const prodId = randomUUID();

    const makeSale = (
      receiptNumber: string,
      status: 'completed' | 'voided',
      totalCents: number,
      totalCostCents: number,
      deletedAt: string | null = null
    ): Sale => ({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
      receiptNumber,
      cashRegisterId,
      cashierUserId,
      customerId: null,
      status,
      items: [
        {
          id: randomUUID(),
          productId: prodId,
          sku: 'SKU-1',
          productName: 'Café Molido',
          unitOfMeasure: 'unit',
          quantity: 1,
          unitCostCents: totalCostCents,
          unitPriceCents: totalCents,
          discountCents: 0,
          taxRateBps: 0,
          subtotalCents: totalCents,
          taxCents: 0,
          totalCents,
        },
      ],
      payments: [
        {
          id: randomUUID(),
          method: 'cash',
          amountCents: totalCents,
          tenderedCents: totalCents,
          changeCents: 0,
          reference: '',
        },
      ],
      subtotalCents: totalCents,
      discountCents: 0,
      taxCents: 0,
      totalCents,
      totalCostCents,
      notes: '',
      voidedAt: null,
      voidedByUserId: null,
      voidReason: null,
    });

    await repos.saleRepo.upsertMany([
      makeSale('T1-000001', 'completed', 10000, 6000),
      makeSale('T1-000002', 'voided', 50000, 30000),
      makeSale('T1-000003', 'completed', 20000, 12000, now),
    ]);

    await repos.customerRepo.upsert({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
      fullName: 'Cliente Deudor',
      documentId: '',
      phone: '',
      address: '',
      creditLimitCents: 50000,
      allowCredit: true,
      currentDebtCents: 15000,
      notes: '',
      isActive: true,
    });

    const metrics = await reportService.getDashboardMetrics({ range: 'today' });
    expect(metrics.salesCount).toBe(1);
    expect(metrics.grossSalesCents).toBe(10000);
    expect(metrics.estimatedProfitCents).toBe(4000);
    expect(metrics.totalReceivablesCents).toBe(15000);
    expect(metrics.topProducts[0]?.productName).toBe('Café Molido');

    const exportPath = path.join(tempDir, 'sales.csv');
    const exported = await reportService.exportReport(
      { dataset: 'sales', format: 'csv' },
      exportPath
    );
    expect(exported.rowCount).toBe(2); // completed + voided (non-deleted)
    const content = await fs.readFile(exportPath, 'utf8');
    expect(content.startsWith('\uFEFF')).toBe(true);
    expect(content).toContain('T1-000001');
  });
});
