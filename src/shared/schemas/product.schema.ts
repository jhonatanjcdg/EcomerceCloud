import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  BasisPointsSchema,
  CollectionFileEnvelopeSchema,
  NonNegativeMoneySchema,
  QuantitySchema,
  UuidSchema,
} from './common.schema';

export const UnitOfMeasureSchema = z.enum(['unit', 'kg', 'g', 'l', 'ml', 'pack']);
export type UnitOfMeasure = z.infer<typeof UnitOfMeasureSchema>;

export const ProductSchema = BaseSyncEntitySchema.extend({
  sku: z.string().min(1).max(64),
  barcode: z.string().max(64).nullable().default(null),
  name: z.string().min(1).max(140),
  description: z.string().max(400).default(''),
  categoryId: UuidSchema.nullable().default(null),
  unitOfMeasure: UnitOfMeasureSchema.default('unit'),
  allowFractionalQty: z.boolean().default(false),
  costPriceCents: NonNegativeMoneySchema,
  salePriceCents: NonNegativeMoneySchema,
  taxRateBps: BasisPointsSchema.nullable().default(null),
  stock: QuantitySchema,
  minStock: QuantitySchema.refine((v) => v >= 0, 'El stock mínimo no puede ser negativo'),
  trackInventory: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export type Product = z.infer<typeof ProductSchema>;

export const ProductsFileEnvelopeSchema = CollectionFileEnvelopeSchema('products', ProductSchema);
