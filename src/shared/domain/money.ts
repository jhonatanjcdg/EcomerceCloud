import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { CurrencyConfig } from '@shared/schemas';

const QTY_SCALE = 1000;
const BPS_SCALE = 10000;

export function roundQuantity3(qty: number): number {
  if (!Number.isFinite(qty)) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La cantidad debe ser un número válido.');
  }
  return Math.round(qty * QTY_SCALE) / QTY_SCALE;
}

export function toMinorUnits(displayAmount: number, decimals: 0 | 2): number {
  if (!Number.isFinite(displayAmount)) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El monto debe ser un número válido.');
  }
  const factor = decimals === 2 ? 100 : 1;
  return Math.round(displayAmount * factor);
}

export function fromMinorUnits(amountMinor: number, decimals: 0 | 2): number {
  const factor = decimals === 2 ? 100 : 1;
  return amountMinor / factor;
}

export function formatMoney(amountMinor: number, currency: CurrencyConfig): string {
  const value = fromMinorUnits(amountMinor, currency.decimals);
  const formattedNumber = new Intl.NumberFormat(currency.locale, {
    minimumFractionDigits: currency.decimals,
    maximumFractionDigits: currency.decimals,
  }).format(Math.abs(value));
  const sign = amountMinor < 0 ? '-' : '';
  return `${sign}${currency.symbol}${formattedNumber}`;
}

/**
 * Multiplies a 3-decimal quantity by an integer minor-unit price using integer arithmetic.
 * Uses half-up rounding for non-negative values.
 */
export function multiplyQtyByPrice(quantity: number, unitPriceMinor: number): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La cantidad no puede ser negativa.');
  }
  if (!Number.isInteger(unitPriceMinor) || unitPriceMinor < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El precio unitario debe ser entero no negativo.');
  }
  const scaledQty = Math.round(quantity * QTY_SCALE);
  const numerator = scaledQty * unitPriceMinor;
  return Math.floor((numerator + QTY_SCALE / 2) / QTY_SCALE);
}

export function applyBps(amountMinor: number, bps: number): number {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El monto base debe ser entero no negativo.');
  }
  if (!Number.isInteger(bps) || bps < 0 || bps > BPS_SCALE) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La tasa en puntos básicos es inválida.');
  }
  return Math.floor((amountMinor * bps + BPS_SCALE / 2) / BPS_SCALE);
}

export function extractIncludedTax(
  grossMinor: number,
  taxRateBps: number
): { netMinor: number; taxMinor: number } {
  if (!Number.isInteger(grossMinor) || grossMinor < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El monto bruto debe ser entero no negativo.');
  }
  if (taxRateBps <= 0) {
    return { netMinor: grossMinor, taxMinor: 0 };
  }
  const divisor = BPS_SCALE + taxRateBps;
  const netMinor = Math.floor((grossMinor * BPS_SCALE + Math.floor(divisor / 2)) / divisor);
  const taxMinor = grossMinor - netMinor;
  return { netMinor, taxMinor };
}

export function calculateAddedTax(
  netMinor: number,
  taxRateBps: number
): { netMinor: number; taxMinor: number; grossMinor: number } {
  if (!Number.isInteger(netMinor) || netMinor < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El monto neto debe ser entero no negativo.');
  }
  const taxMinor = applyBps(netMinor, taxRateBps);
  return {
    netMinor,
    taxMinor,
    grossMinor: netMinor + taxMinor,
  };
}
