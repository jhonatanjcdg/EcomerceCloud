import { z } from 'zod';
import {
  BasisPointsSchema,
  InventoryMovementTypeSchema,
  IsoDateTimeSchema,
  NonNegativeMoneySchema,
  QuantitySchema,
  UnitOfMeasureSchema,
  UuidSchema,
} from '@shared/schemas';

export const CategoriesListQueryDtoSchema = z.object({
  includeInactive: z.boolean().optional(),
});

export type CategoriesListQueryDto = z.infer<typeof CategoriesListQueryDtoSchema>;

export const UpsertCategoryDtoSchema = z.object({
  id: UuidSchema.optional(),
  name: z.string().min(1).max(80),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#64748B'),
  isActive: z.boolean().optional(),
});

export type UpsertCategoryDto = z.infer<typeof UpsertCategoryDtoSchema>;

export const DeleteByIdDtoSchema = z.object({
  id: UuidSchema,
});

export type DeleteByIdDto = z.infer<typeof DeleteByIdDtoSchema>;

export const ProductsListQueryDtoSchema = z.object({
  search: z.string().max(120).optional(),
  categoryId: UuidSchema.optional(),
  lowStockOnly: z.boolean().optional(),
  includeInactive: z.boolean().optional(),
});

export type ProductsListQueryDto = z.infer<typeof ProductsListQueryDtoSchema>;

export const FindProductByCodeDtoSchema = z.object({
  code: z.string().min(1).max(64),
});

export type FindProductByCodeDto = z.infer<typeof FindProductByCodeDtoSchema>;

export const UpsertProductDtoSchema = z.object({
  id: UuidSchema.optional(),
  sku: z.string().min(1).max(64),
  barcode: z.string().max(64).nullable().optional(),
  name: z.string().min(1).max(140),
  description: z.string().max(400).optional(),
  categoryId: UuidSchema.nullable().optional(),
  unitOfMeasure: UnitOfMeasureSchema.optional(),
  allowFractionalQty: z.boolean().optional(),
  costPriceCents: NonNegativeMoneySchema,
  salePriceCents: NonNegativeMoneySchema,
  taxRateBps: BasisPointsSchema.nullable().optional(),
  stock: QuantitySchema.optional(),
  minStock: QuantitySchema.refine((v) => v >= 0),
  trackInventory: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type UpsertProductDto = z.infer<typeof UpsertProductDtoSchema>;

export const InventoryListMovementsDtoSchema = z.object({
  productId: UuidSchema.optional(),
  type: InventoryMovementTypeSchema.optional(),
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
  limit: z.number().int().min(1).max(1000).optional(),
});

export type InventoryListMovementsDto = z.infer<typeof InventoryListMovementsDtoSchema>;

export const AdjustStockDtoSchema = z.object({
  productId: UuidSchema,
  type: InventoryMovementTypeSchema,
  quantityDelta: QuantitySchema.refine((v) => v !== 0, 'La variación debe ser distinta de 0'),
  unitCostCents: NonNegativeMoneySchema.optional(),
  note: z.string().min(1).max(240),
});

export type AdjustStockDto = z.infer<typeof AdjustStockDtoSchema>;
