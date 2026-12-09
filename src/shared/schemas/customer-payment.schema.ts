import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  NonNegativeMoneySchema,
  UuidSchema,
} from './common.schema';

export const CustomerPaymentSchema = BaseSyncEntitySchema.extend({
  customerId: UuidSchema,
  cashRegisterId: UuidSchema,
  userId: UuidSchema,
  saleId: UuidSchema.nullable().default(null),
  method: z.enum(['cash', 'transfer', 'card']),
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
  previousDebtCents: NonNegativeMoneySchema,
  newDebtCents: NonNegativeMoneySchema,
  reference: z.string().max(80).default(''),
  note: z.string().max(240).default(''),
});

export type CustomerPayment = z.infer<typeof CustomerPaymentSchema>;

export const CustomerPaymentsFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'customer_payments',
  CustomerPaymentSchema
);
