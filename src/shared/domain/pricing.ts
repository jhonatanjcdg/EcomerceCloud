import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { PaymentMethod, TaxConfig } from '@shared/schemas';
import {
  calculateAddedTax,
  extractIncludedTax,
  multiplyQtyByPrice,
  roundQuantity3,
} from './money';

export interface SaleLineInput {
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  discountCents?: number;
  productTaxRateBps?: number | null;
  taxConfig: TaxConfig;
}

export interface CalculatedSaleLine {
  quantity: number;
  effectiveTaxRateBps: number;
  discountCents: number;
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  lineCostCents: number;
}

export interface CalculatedSaleTotals {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  totalCostCents: number;
}

export interface SalePaymentInput {
  method: PaymentMethod;
  amountCents: number;
  tenderedCents?: number | null;
}

export interface CalculatedPaymentLine {
  method: PaymentMethod;
  amountCents: number;
  tenderedCents: number | null;
  changeCents: number;
}

export interface CalculatedPaymentSummary {
  totalPaidCents: number;
  totalChangeCents: number;
  creditAmountCents: number;
  payments: CalculatedPaymentLine[];
}

export function calculateSaleLine(input: SaleLineInput): CalculatedSaleLine {
  const quantity = roundQuantity3(input.quantity);
  if (quantity <= 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La cantidad del producto debe ser mayor a 0.');
  }
  const discountCents = input.discountCents ?? 0;
  if (!Number.isInteger(discountCents) || discountCents < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El descuento del ítem es inválido.');
  }

  const grossLineCents = multiplyQtyByPrice(quantity, input.unitPriceCents);
  if (discountCents > grossLineCents) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      'El descuento del ítem no puede superar su valor bruto.'
    );
  }

  const afterDiscountCents = grossLineCents - discountCents;
  const effectiveTaxRateBps = input.taxConfig.enabled
    ? (input.productTaxRateBps ?? input.taxConfig.defaultRateBps)
    : 0;

  let subtotalCents = afterDiscountCents;
  let taxCents = 0;
  let totalCents = afterDiscountCents;

  if (effectiveTaxRateBps > 0) {
    if (input.taxConfig.pricesIncludeTax) {
      const extracted = extractIncludedTax(afterDiscountCents, effectiveTaxRateBps);
      subtotalCents = extracted.netMinor;
      taxCents = extracted.taxMinor;
      totalCents = afterDiscountCents;
    } else {
      const added = calculateAddedTax(afterDiscountCents, effectiveTaxRateBps);
      subtotalCents = added.netMinor;
      taxCents = added.taxMinor;
      totalCents = added.grossMinor;
    }
  }

  const lineCostCents = multiplyQtyByPrice(quantity, input.unitCostCents);

  return {
    quantity,
    effectiveTaxRateBps,
    discountCents,
    subtotalCents,
    taxCents,
    totalCents,
    lineCostCents,
  };
}

export function calculateSaleTotals(
  lines: readonly CalculatedSaleLine[],
  cartDiscountCents = 0
): CalculatedSaleTotals {
  if (lines.length === 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'La venta debe contener al menos un producto.');
  }
  if (!Number.isInteger(cartDiscountCents) || cartDiscountCents < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El descuento general es inválido.');
  }

  let linesSubtotal = 0;
  let linesItemDiscounts = 0;
  let linesTax = 0;
  let linesTotal = 0;
  let totalCostCents = 0;

  for (const line of lines) {
    linesSubtotal += line.subtotalCents;
    linesItemDiscounts += line.discountCents;
    linesTax += line.taxCents;
    linesTotal += line.totalCents;
    totalCostCents += line.lineCostCents;
  }

  if (cartDiscountCents > linesTotal) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      'El descuento general no puede superar el total de la venta.'
    );
  }

  let adjustedTax = linesTax;
  if (cartDiscountCents > 0 && linesTotal > 0 && linesTax > 0) {
    const remainingRatioNumerator = linesTotal - cartDiscountCents;
    adjustedTax = Math.floor(
      (linesTax * remainingRatioNumerator + Math.floor(linesTotal / 2)) / linesTotal
    );
  }

  const totalCents = linesTotal - cartDiscountCents;
  const subtotalCents = Math.max(0, totalCents - adjustedTax);

  return {
    subtotalCents: cartDiscountCents === 0 ? linesSubtotal : subtotalCents,
    discountCents: linesItemDiscounts + cartDiscountCents,
    taxCents: adjustedTax,
    totalCents,
    totalCostCents,
  };
}

export function calculatePaymentSummary(
  totalCents: number,
  payments: readonly SalePaymentInput[]
): CalculatedPaymentSummary {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new AppDomainError(ERROR_CODES.VALIDATION_ERROR, 'El total de venta es inválido.');
  }
  if (payments.length === 0) {
    throw new AppDomainError(ERROR_CODES.INVALID_PAYMENT_TOTAL, 'Debe registrar al menos un pago.');
  }

  let totalPaidCents = 0;
  let nonCashTotalCents = 0;
  let creditAmountCents = 0;
  let totalChangeCents = 0;
  const calculatedPayments: CalculatedPaymentLine[] = [];

  for (const payment of payments) {
    if (!Number.isInteger(payment.amountCents) || payment.amountCents <= 0) {
      throw new AppDomainError(
        ERROR_CODES.INVALID_PAYMENT_TOTAL,
        'Cada pago debe ser un monto entero mayor a 0.'
      );
    }

    if (payment.method === 'cash') {
      const tendered = payment.tenderedCents ?? payment.amountCents;
      if (!Number.isInteger(tendered) || tendered < payment.amountCents) {
        throw new AppDomainError(
          ERROR_CODES.INVALID_PAYMENT_TOTAL,
          'El efectivo recibido no puede ser menor al monto aplicado.'
        );
      }
      const change = tendered - payment.amountCents;
      totalChangeCents += change;
      calculatedPayments.push({
        method: 'cash',
        amountCents: payment.amountCents,
        tenderedCents: tendered,
        changeCents: change,
      });
    } else {
      nonCashTotalCents += payment.amountCents;
      if (payment.method === 'credit') {
        creditAmountCents += payment.amountCents;
      }
      calculatedPayments.push({
        method: payment.method,
        amountCents: payment.amountCents,
        tenderedCents: null,
        changeCents: 0,
      });
    }

    totalPaidCents += payment.amountCents;
  }

  if (nonCashTotalCents > totalCents) {
    throw new AppDomainError(
      ERROR_CODES.INVALID_PAYMENT_TOTAL,
      'Los pagos con tarjeta, transferencia o fiado no pueden exceder el total de la venta.'
    );
  }

  if (totalPaidCents !== totalCents) {
    throw new AppDomainError(
      ERROR_CODES.INVALID_PAYMENT_TOTAL,
      'La suma de los pagos aplicados debe coincidir exactamente con el total de la venta.'
    );
  }

  return {
    totalPaidCents,
    totalChangeCents,
    creditAmountCents,
    payments: calculatedPayments,
  };
}
