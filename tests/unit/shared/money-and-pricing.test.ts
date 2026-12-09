import { describe, expect, it } from 'vitest';
import {
  calculateDiscrepancy,
  calculateExpectedCash,
  calculateMarginBps,
  calculateMarkupBps,
  calculatePaymentSummary,
  calculateProfitCents,
  calculateSaleLine,
  calculateSaleTotals,
  formatMoney,
  fromMinorUnits,
  hasPermission,
  multiplyQtyByPrice,
  toMinorUnits,
} from '@shared/domain';
import { CurrencyConfig, TaxConfig } from '@shared/schemas';

const COP: CurrencyConfig = { code: 'COP', symbol: '$', decimals: 0, locale: 'es-CO' };
const USD: CurrencyConfig = { code: 'USD', symbol: '$', decimals: 2, locale: 'en-US' };

const NO_TAX: TaxConfig = {
  enabled: false,
  pricesIncludeTax: true,
  defaultRateBps: 1900,
  label: 'IVA',
};

const IVA_INCLUDED: TaxConfig = {
  enabled: true,
  pricesIncludeTax: true,
  defaultRateBps: 1900,
  label: 'IVA',
};

const IVA_ADDED: TaxConfig = {
  enabled: true,
  pricesIncludeTax: false,
  defaultRateBps: 1900,
  label: 'IVA',
};

describe('money & formatting', () => {
  it('converts and formats COP (0 decimals) and USD (2 decimals)', () => {
    expect(toMinorUnits(12500, 0)).toBe(12500);
    expect(fromMinorUnits(12500, 0)).toBe(12500);
    expect(formatMoney(12500, COP)).toContain('12.500');

    expect(toMinorUnits(19.99, 2)).toBe(1999);
    expect(fromMinorUnits(1999, 2)).toBe(19.99);
    expect(formatMoney(1999, USD)).toBe('$19.99');
    expect(formatMoney(-500, USD)).toBe('-$5.00');
  });

  it('multiplies fractional quantities without floating-point drift', () => {
    expect(multiplyQtyByPrice(0.333, 3000)).toBe(999);
    expect(multiplyQtyByPrice(1.25, 4000)).toBe(5000);
    expect(multiplyQtyByPrice(2.5, 199)).toBe(498);
  });
});

describe('pricing & taxes', () => {
  it('calculates sale line without tax', () => {
    const line = calculateSaleLine({
      quantity: 2,
      unitPriceCents: 5000,
      unitCostCents: 3500,
      discountCents: 500,
      taxConfig: NO_TAX,
    });
    expect(line.subtotalCents).toBe(9500);
    expect(line.taxCents).toBe(0);
    expect(line.totalCents).toBe(9500);
    expect(line.lineCostCents).toBe(7000);
  });

  it('extracts included IVA 19% accurately', () => {
    const line = calculateSaleLine({
      quantity: 1,
      unitPriceCents: 11900,
      unitCostCents: 8000,
      taxConfig: IVA_INCLUDED,
    });
    expect(line.totalCents).toBe(11900);
    expect(line.subtotalCents).toBe(10000);
    expect(line.taxCents).toBe(1900);
  });

  it('adds IVA 19% when prices exclude tax', () => {
    const line = calculateSaleLine({
      quantity: 2,
      unitPriceCents: 10000,
      unitCostCents: 7000,
      taxConfig: IVA_ADDED,
    });
    expect(line.subtotalCents).toBe(20000);
    expect(line.taxCents).toBe(3800);
    expect(line.totalCents).toBe(23800);
  });

  it('aggregates cart totals with item and cart discounts', () => {
    const line1 = calculateSaleLine({
      quantity: 1,
      unitPriceCents: 10000,
      unitCostCents: 6000,
      discountCents: 1000,
      taxConfig: NO_TAX,
    });
    const line2 = calculateSaleLine({
      quantity: 2,
      unitPriceCents: 5000,
      unitCostCents: 3000,
      taxConfig: NO_TAX,
    });

    const totals = calculateSaleTotals([line1, line2], 2000);
    expect(totals.subtotalCents).toBe(17000);
    expect(totals.discountCents).toBe(3000);
    expect(totals.totalCents).toBe(17000);
    expect(totals.totalCostCents).toBe(12000);
  });

  it('rejects item discount exceeding gross amount', () => {
    expect(() =>
      calculateSaleLine({
        quantity: 1,
        unitPriceCents: 1000,
        unitCostCents: 500,
        discountCents: 1500,
        taxConfig: NO_TAX,
      })
    ).toThrow(/descuento/i);
  });
});

describe('payments, margins, cash reconciliation & RBAC', () => {
  it('validates mixed payments (cash with change + transfer + credit)', () => {
    const summary = calculatePaymentSummary(50000, [
      { method: 'cash', amountCents: 20000, tenderedCents: 50000 },
      { method: 'transfer', amountCents: 15000 },
      { method: 'credit', amountCents: 15000 },
    ]);

    expect(summary.totalPaidCents).toBe(50000);
    expect(summary.totalChangeCents).toBe(30000);
    expect(summary.creditAmountCents).toBe(15000);
  });

  it('rejects insufficient payment total or non-cash overpayment', () => {
    expect(() =>
      calculatePaymentSummary(10000, [{ method: 'cash', amountCents: 9000, tenderedCents: 10000 }])
    ).toThrow(/coincidir exactamente/i);

    expect(() =>
      calculatePaymentSummary(10000, [{ method: 'card', amountCents: 12000 }])
    ).toThrow(/no pueden exceder/i);
  });

  it('computes profit, margin and markup', () => {
    expect(calculateProfitCents(10000, 7500)).toBe(2500);
    expect(calculateMarginBps(10000, 7500)).toBe(2500);
    expect(calculateMarkupBps(10000, 8000)).toBe(2500);
    expect(calculateMarginBps(0, 500)).toBe(0);
    expect(calculateMarkupBps(500, 0)).toBe(0);
  });

  it('computes expected cash and positive/negative discrepancy', () => {
    const expected = calculateExpectedCash({
      openingFloatCents: 100000,
      cashSalesCents: 250000,
      cashCustomerPaymentsCents: 30000,
      cashInCents: 20000,
      cashOutCents: 50000,
    });
    expect(expected).toBe(350000);
    expect(calculateDiscrepancy(355000, expected)).toBe(5000);
    expect(calculateDiscrepancy(348000, expected)).toBe(-2000);
  });

  it('enforces RBAC role permissions', () => {
    expect(hasPermission('admin', 'backup:manage')).toBe(true);
    expect(hasPermission('admin', 'sales:void')).toBe(true);
    expect(hasPermission('cashier', 'pos:sell')).toBe(true);
    expect(hasPermission('cashier', 'cash:operate')).toBe(true);
    expect(hasPermission('cashier', 'backup:manage')).toBe(false);
    expect(hasPermission('cashier', 'sales:void')).toBe(false);
  });
});
