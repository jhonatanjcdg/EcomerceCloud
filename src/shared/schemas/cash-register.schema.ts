import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  IsoDateTimeSchema,
  MoneyCentsSchema,
  NonNegativeMoneySchema,
  UuidSchema,
} from './common.schema';

export const CashRegisterSchema = BaseSyncEntitySchema.extend({
  openedByUserId: UuidSchema,
  closedByUserId: UuidSchema.nullable().default(null),
  status: z.enum(['open', 'closed']).default('open'),
  openedAt: IsoDateTimeSchema,
  closedAt: IsoDateTimeSchema.nullable().default(null),
  openingFloatCents: NonNegativeMoneySchema,
  expectedCashCents: NonNegativeMoneySchema.nullable().default(null),
  countedCashCents: NonNegativeMoneySchema.nullable().default(null),
  discrepancyCents: MoneyCentsSchema.nullable().default(null),
  totalCashSalesCents: NonNegativeMoneySchema.nullable().default(null),
  totalTransferSalesCents: NonNegativeMoneySchema.nullable().default(null),
  totalCardSalesCents: NonNegativeMoneySchema.nullable().default(null),
  totalCreditSalesCents: NonNegativeMoneySchema.nullable().default(null),
  totalCustomerPaymentsCashCents: NonNegativeMoneySchema.nullable().default(null),
  closingNotes: z.string().max(400).default(''),
});

export type CashRegister = z.infer<typeof CashRegisterSchema>;

export const CashRegistersFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'cash_registers',
  CashRegisterSchema
);
