import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  NonNegativeMoneySchema,
} from './common.schema';

export const CustomerSchema = BaseSyncEntitySchema.extend({
  fullName: z.string().min(2).max(120),
  documentId: z.string().max(40).default(''),
  phone: z.string().max(40).default(''),
  address: z.string().max(200).default(''),
  creditLimitCents: NonNegativeMoneySchema.default(0),
  allowCredit: z.boolean().default(true),
  currentDebtCents: NonNegativeMoneySchema.default(0),
  notes: z.string().max(300).default(''),
  isActive: z.boolean().default(true),
});

export type Customer = z.infer<typeof CustomerSchema>;

export const CustomersFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'customers',
  CustomerSchema
);
