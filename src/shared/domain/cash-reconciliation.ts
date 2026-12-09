import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';

export interface ExpectedCashInput {
  openingFloatCents: number;
  cashSalesCents: number;
  cashCustomerPaymentsCents: number;
  cashInCents: number;
  cashOutCents: number;
}

export function calculateExpectedCash(input: ExpectedCashInput): number {
  const fields: Array<[string, number]> = [
    ['openingFloatCents', input.openingFloatCents],
    ['cashSalesCents', input.cashSalesCents],
    ['cashCustomerPaymentsCents', input.cashCustomerPaymentsCents],
    ['cashInCents', input.cashInCents],
    ['cashOutCents', input.cashOutCents],
  ];

  for (const [name, value] of fields) {
    if (!Number.isInteger(value) || value < 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `El campo ${name} debe ser un entero no negativo.`
      );
    }
  }

  return (
    input.openingFloatCents +
    input.cashSalesCents +
    input.cashCustomerPaymentsCents +
    input.cashInCents -
    input.cashOutCents
  );
}

export function calculateDiscrepancy(
  countedCashCents: number,
  expectedCashCents: number
): number {
  if (!Number.isInteger(countedCashCents) || countedCashCents < 0) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      'El efectivo contado debe ser un entero no negativo.'
    );
  }
  if (!Number.isInteger(expectedCashCents)) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      'El efectivo esperado debe ser un entero válido.'
    );
  }
  return countedCashCents - expectedCashCents;
}
