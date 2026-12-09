import * as fs from 'node:fs/promises';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  DashboardMetrics,
  DashboardReportQueryDto,
  ExportReportDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { fromMinorUnits } from '@shared/domain';
import {
  Customer,
  InventoryMovement,
  Product,
  Sale,
  StoreConfig,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';

function resolveDateRange(dto: DashboardReportQueryDto, now = new Date()): {
  fromIso: string;
  toIso: string;
} {
  if (dto.range === 'custom' && dto.fromDate && dto.toDate) {
    return { fromIso: dto.fromDate, toIso: dto.toDate };
  }

  const end = new Date(now);
  end.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (dto.range === 'week') {
    start.setDate(start.getDate() - 6);
  } else if (dto.range === 'month') {
    start.setDate(1);
  }

  return { fromIso: start.toISOString(), toIso: end.toISOString() };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export class ReportService {
  constructor(
    private readonly saleRepo: IDataRepository<Sale>,
    private readonly productRepo: IDataRepository<Product>,
    private readonly movementRepo: IDataRepository<InventoryMovement>,
    private readonly customerRepo: IDataRepository<Customer>,
    private readonly configRepo: ISingletonRepository<StoreConfig>
  ) {}

  async getDashboardMetrics(
    dto: DashboardReportQueryDto,
    now = new Date()
  ): Promise<DashboardMetrics> {
    const { fromIso, toIso } = resolveDateRange(dto, now);
    const [allSales, allCustomers] = await Promise.all([
      this.saleRepo.findAll(),
      this.customerRepo.findAll(),
    ]);

    const completedSales = allSales.filter(
      (s) => s.status === 'completed' && s.createdAt >= fromIso && s.createdAt <= toIso
    );

    let grossSalesCents = 0;
    let totalTaxCents = 0;
    let totalCostCents = 0;
    const paymentBreakdown = {
      cashCents: 0,
      transferCents: 0,
      cardCents: 0,
      creditCents: 0,
    };
    const productStats = new Map<
      string,
      { productId: string; productName: string; quantitySold: number; revenueCents: number }
    >();

    for (const sale of completedSales) {
      grossSalesCents += sale.totalCents;
      totalTaxCents += sale.taxCents;
      totalCostCents += sale.totalCostCents;

      for (const p of sale.payments) {
        if (p.method === 'cash') paymentBreakdown.cashCents += p.amountCents;
        else if (p.method === 'transfer') paymentBreakdown.transferCents += p.amountCents;
        else if (p.method === 'card') paymentBreakdown.cardCents += p.amountCents;
        else if (p.method === 'credit') paymentBreakdown.creditCents += p.amountCents;
      }

      for (const item of sale.items) {
        const current = productStats.get(item.productId) ?? {
          productId: item.productId,
          productName: item.productName,
          quantitySold: 0,
          revenueCents: 0,
        };
        current.quantitySold += item.quantity;
        current.revenueCents += item.totalCents;
        productStats.set(item.productId, current);
      }
    }

    const salesCount = completedSales.length;
    const estimatedProfitCents = grossSalesCents - totalTaxCents - totalCostCents;
    const averageTicketCents = salesCount > 0 ? Math.round(grossSalesCents / salesCount) : 0;
    const totalReceivablesCents = allCustomers
      .filter((c) => c.isActive)
      .reduce((acc, c) => acc + c.currentDebtCents, 0);

    const topProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenueCents - a.revenueCents)
      .slice(0, 5);

    return {
      salesCount,
      grossSalesCents,
      estimatedProfitCents,
      averageTicketCents,
      totalReceivablesCents,
      paymentBreakdown,
      topProducts,
    };
  }

  async buildCsvContent(dto: ExportReportDto): Promise<{ csv: string; rowCount: number }> {
    const config = await this.configRepo.get();
    const decimals = config.currency.decimals;
    const rows: Array<Array<string | number>> = [];

    if (dto.dataset === 'sales') {
      rows.push(['Recibo', 'Fecha', 'Estado', 'Subtotal', 'Descuento', 'Impuesto', 'Total', 'Costo']);
      const sales = await this.saleRepo.findAll();
      for (const s of sales) {
        if (dto.fromDate && s.createdAt < dto.fromDate) continue;
        if (dto.toDate && s.createdAt > dto.toDate) continue;
        rows.push([
          s.receiptNumber,
          s.createdAt,
          s.status,
          fromMinorUnits(s.subtotalCents, decimals),
          fromMinorUnits(s.discountCents, decimals),
          fromMinorUnits(s.taxCents, decimals),
          fromMinorUnits(s.totalCents, decimals),
          fromMinorUnits(s.totalCostCents, decimals),
        ]);
      }
    } else if (dto.dataset === 'products') {
      rows.push(['SKU', 'CodigoBarras', 'Nombre', 'Costo', 'Venta', 'Stock', 'StockMinimo']);
      const products = await this.productRepo.findAll();
      for (const p of products) {
        rows.push([
          p.sku,
          p.barcode ?? '',
          p.name,
          fromMinorUnits(p.costPriceCents, decimals),
          fromMinorUnits(p.salePriceCents, decimals),
          p.stock,
          p.minStock,
        ]);
      }
    } else if (dto.dataset === 'kardex') {
      rows.push(['Fecha', 'ProductoId', 'Tipo', 'Delta', 'StockAnterior', 'StockNuevo', 'Nota']);
      const movements = await this.movementRepo.findAll();
      for (const m of movements) {
        if (dto.fromDate && m.createdAt < dto.fromDate) continue;
        if (dto.toDate && m.createdAt > dto.toDate) continue;
        rows.push([m.createdAt, m.productId, m.type, m.quantityDelta, m.previousStock, m.newStock, m.note]);
      }
    } else {
      rows.push(['Nombre', 'Documento', 'Telefono', 'CupoCredito', 'DeudaActual']);
      const customers = await this.customerRepo.findAll();
      for (const c of customers) {
        rows.push([
          c.fullName,
          c.documentId,
          c.phone,
          fromMinorUnits(c.creditLimitCents, decimals),
          fromMinorUnits(c.currentDebtCents, decimals),
        ]);
      }
    }

    const csvBody = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    return { csv: `\uFEFF${csvBody}`, rowCount: Math.max(0, rows.length - 1) };
  }

  async exportReport(
    dto: ExportReportDto,
    explicitPath?: string
  ): Promise<{ savedPath: string; rowCount: number }> {
    let targetPath = explicitPath;
    if (!targetPath) {
      const { dialog } = await import('electron');
      const ext = dto.format === 'xlsx' ? 'csv' : 'csv';
      const result = await dialog.showSaveDialog({
        title: 'Exportar Reporte',
        defaultPath: `${dto.dataset}-${new Date().toISOString().slice(0, 10)}.${ext}`,
        filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
      });
      if (result.canceled || !result.filePath) {
        throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'Exportación cancelada.');
      }
      targetPath = result.filePath;
    }

    const { csv, rowCount } = await this.buildCsvContent(dto);
    await fs.writeFile(targetPath, csv, 'utf8');
    return { savedPath: targetPath, rowCount };
  }
}
