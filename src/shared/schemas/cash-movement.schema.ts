import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  NonNegativeMoneySchema,
  UuidSchema,
} from './common.schema';

export const CashMovementSchema = BaseSyncEntitySchema.extend({
  cashRegisterId: UuidSchema,
  userId: UuidSchema,
  type: z.enum(['cash_in', 'cash_out']),
  reason: z.string().min(2).max(160),
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
});

export type CashMovement = z.infer<typeof CashMovementSchema>;

export const CashMovementsFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'cash_movements',
  CashMovementSchema
);
