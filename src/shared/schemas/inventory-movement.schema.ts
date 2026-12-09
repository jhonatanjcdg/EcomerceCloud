import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  NonNegativeMoneySchema,
  QuantitySchema,
  UuidSchema,
} from './common.schema';

export const InventoryMovementTypeSchema = z.enum([
  'initial_stock',
  'purchase_in',
  'sale_out',
  'sale_void_in',
  'adjustment_in',
  'adjustment_out',
  'shrinkage',
]);

export type InventoryMovementType = z.infer<typeof InventoryMovementTypeSchema>;

export const InventoryMovementSchema = BaseSyncEntitySchema.extend({
  productId: UuidSchema,
  type: InventoryMovementTypeSchema,
  quantityDelta: QuantitySchema,
  previousStock: QuantitySchema,
  newStock: QuantitySchema,
  unitCostCents: NonNegativeMoneySchema,
  referenceType: z.enum(['sale', 'manual', 'purchase']).default('manual'),
  referenceId: UuidSchema.nullable().default(null),
  note: z.string().max(240).default(''),
  userId: UuidSchema,
});

export type InventoryMovement = z.infer<typeof InventoryMovementSchema>;

export const InventoryMovementsFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'inventory_movements',
  InventoryMovementSchema
);
