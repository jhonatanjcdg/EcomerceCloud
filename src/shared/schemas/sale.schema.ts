import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  BasisPointsSchema,
  CollectionFileEnvelopeSchema,
  IsoDateTimeSchema,
  NonNegativeMoneySchema,
  QuantitySchema,
  UuidSchema,
} from './common.schema';
import { UnitOfMeasureSchema } from './product.schema';

export const PaymentMethodSchema = z.enum(['cash', 'transfer', 'card', 'credit']);
export type PaymentMethod = z.infer<typeof PaymentMethodSchema>;

export const SaleItemSchema = z.object({
  id: UuidSchema,
  productId: UuidSchema,
  sku: z.string().min(1),
  productName: z.string().min(1),
  unitOfMeasure: UnitOfMeasureSchema,
  quantity: QuantitySchema.refine((v) => v > 0, 'La cantidad debe ser mayor a 0'),
  unitCostCents: NonNegativeMoneySchema,
  unitPriceCents: NonNegativeMoneySchema,
  discountCents: NonNegativeMoneySchema.default(0),
  taxRateBps: BasisPointsSchema,
  subtotalCents: NonNegativeMoneySchema,
  taxCents: NonNegativeMoneySchema,
  totalCents: NonNegativeMoneySchema,
});

export type SaleItem = z.infer<typeof SaleItemSchema>;

export const SalePaymentSchema = z.object({
  id: UuidSchema,
  method: PaymentMethodSchema,
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
  tenderedCents: NonNegativeMoneySchema.nullable().default(null),
  changeCents: NonNegativeMoneySchema.default(0),
  reference: z.string().max(80).default(''),
});

export type SalePayment = z.infer<typeof SalePaymentSchema>;

export const SaleSchema = BaseSyncEntitySchema.extend({
  receiptNumber: z.string().min(1).max(32),
  cashRegisterId: UuidSchema,
  cashierUserId: UuidSchema,
  customerId: UuidSchema.nullable().default(null),
  status: z.enum(['completed', 'voided']).default('completed'),
  items: z.array(SaleItemSchema).min(1),
  payments: z.array(SalePaymentSchema).min(1),
  subtotalCents: NonNegativeMoneySchema,
  discountCents: NonNegativeMoneySchema.default(0),
  taxCents: NonNegativeMoneySchema,
  totalCents: NonNegativeMoneySchema,
  totalCostCents: NonNegativeMoneySchema,
  notes: z.string().max(240).default(''),
  voidedAt: IsoDateTimeSchema.nullable().default(null),
  voidedByUserId: UuidSchema.nullable().default(null),
  voidReason: z.string().max(240).nullable().default(null),
});

export type Sale = z.infer<typeof SaleSchema>;

export const SalesFileEnvelopeSchema = CollectionFileEnvelopeSchema('sales', SaleSchema);
