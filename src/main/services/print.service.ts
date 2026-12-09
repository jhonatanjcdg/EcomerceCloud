import { PrinterDevice } from '@shared/contracts';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { formatMoney } from '@shared/domain';
import { Sale, StoreConfig } from '@shared/schemas';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  credit: 'Fiado / Crédito',
};

export function renderReceiptHtml(
  sale: Sale,
  config: StoreConfig,
  cashierName: string
): string {
  const widthMm = config.printer.paperWidthMm;
  const itemsRows = sale.items
    .map(
      (item) => `
      <tr>
        <td colspan="2">${escapeHtml(item.productName)}</td>
      </tr>
      <tr>
        <td>${item.quantity} x ${escapeHtml(formatMoney(item.unitPriceCents, config.currency))}</td>
        <td class="right">${escapeHtml(formatMoney(item.totalCents, config.currency))}</td>
      </tr>`
    )
    .join('');

  const paymentRows = sale.payments
    .map(
      (p) => `
      <tr>
        <td>${PAYMENT_LABELS[p.method] ?? p.method}</td>
        <td class="right">${escapeHtml(formatMoney(p.amountCents, config.currency))}</td>
      </tr>
      ${
        p.changeCents > 0
          ? `<tr><td>Vuelto</td><td class="right">${escapeHtml(formatMoney(p.changeCents, config.currency))}</td></tr>`
          : ''
      }`
    )
    .join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 0; size: ${widthMm}mm auto; }
  body { width: ${widthMm - 4}mm; margin: 2mm auto; font-family: 'Courier New', monospace; font-size: ${widthMm === 58 ? '10px' : '12px'}; color: #000; }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: bold; }
  .line { border-top: 1px dashed #000; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 1px 0; vertical-align: top; }
</style>
</head>
<body>
  <div class="center bold">${escapeHtml(config.storeName)}</div>
  ${config.taxId ? `<div class="center">NIT/RUC: ${escapeHtml(config.taxId)}</div>` : ''}
  ${config.address ? `<div class="center">${escapeHtml(config.address)}</div>` : ''}
  ${config.phone ? `<div class="center">Tel: ${escapeHtml(config.phone)}</div>` : ''}
  <div class="line"></div>
  <div>Recibo: <b>${escapeHtml(sale.receiptNumber)}</b></div>
  <div>Fecha: ${escapeHtml(new Date(sale.createdAt).toLocaleString(config.currency.locale))}</div>
  <div>Cajero: ${escapeHtml(cashierName)}</div>
  <div class="line"></div>
  <table>${itemsRows}</table>
  <div class="line"></div>
  <table>
    <tr><td>Subtotal</td><td class="right">${escapeHtml(formatMoney(sale.subtotalCents, config.currency))}</td></tr>
    ${sale.discountCents > 0 ? `<tr><td>Descuento</td><td class="right">-${escapeHtml(formatMoney(sale.discountCents, config.currency))}</td></tr>` : ''}
    ${sale.taxCents > 0 ? `<tr><td>${escapeHtml(config.tax.label)}</td><td class="right">${escapeHtml(formatMoney(sale.taxCents, config.currency))}</td></tr>` : ''}
    <tr class="bold"><td>TOTAL</td><td class="right">${escapeHtml(formatMoney(sale.totalCents, config.currency))}</td></tr>
  </table>
  <div class="line"></div>
  <table>${paymentRows}</table>
  <div class="line"></div>
  <div class="center">${escapeHtml(config.receiptFooter)}</div>
</body>
</html>`;
}

export class PrintService {
  async listPrinters(): Promise<PrinterDevice[]> {
    const { BrowserWindow } = await import('electron');
    const existing = BrowserWindow.getAllWindows()[0];
    const targetWin = existing ?? new BrowserWindow({ show: false });

    try {
      const printers = await targetWin.webContents.getPrintersAsync();
      return printers.map((p, idx) => ({
        name: p.name,
        displayName: p.displayName || p.name,
        isDefault: idx === 0,
      }));
    } finally {
      if (!existing && !targetWin.isDestroyed()) {
        targetWin.destroy();
      }
    }
  }

  async printHtml(html: string, deviceName?: string, copies = 1): Promise<boolean> {
    const { BrowserWindow } = await import('electron');
    const printWin = new BrowserWindow({
      show: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    try {
      await printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
      for (let i = 0; i < copies; i += 1) {
        await new Promise<void>((resolve, reject) => {
          printWin.webContents.print(
            {
              silent: true,
              printBackground: false,
              deviceName: deviceName || undefined,
              margins: { marginType: 'none' },
            },
            (success, failureReason) => {
              if (success) resolve();
              else reject(new Error(failureReason || 'Error de impresión'));
            }
          );
        });
      }
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Fallo al imprimir';
      throw new AppDomainError(ERROR_CODES.PRINT_ERROR, `No se pudo imprimir el ticket: ${msg}`);
    } finally {
      if (!printWin.isDestroyed()) {
        printWin.destroy();
      }
    }
  }

  async printSaleReceipt(
    sale: Sale,
    config: StoreConfig,
    cashierName: string
  ): Promise<boolean> {
    const html = renderReceiptHtml(sale, config, cashierName);
    return this.printHtml(html, config.printer.deviceName, config.printer.copies);
  }

  async printTestTicket(
    storeName: string,
    deviceName: string | undefined,
    paperWidthMm: 58 | 80
  ): Promise<boolean> {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:0;size:${paperWidthMm}mm auto;}body{width:${paperWidthMm - 4}mm;margin:4mm auto;font-family:monospace;text-align:center;}</style></head><body><b>${escapeHtml(storeName)}</b><p>Prueba de impresión térmica (${paperWidthMm}mm)</p><p>OK</p></body></html>`;
    return this.printHtml(html, deviceName, 1);
  }
}
