import { z } from 'zod';
import { BaseSyncEntitySchema, CollectionFileEnvelopeSchema } from './common.schema';

export const CategorySchema = BaseSyncEntitySchema.extend({
  name: z.string().min(1).max(80),
  colorHex: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .default('#64748B'),
  isActive: z.boolean().default(true),
});

export type Category = z.infer<typeof CategorySchema>;

export const CategoriesFileEnvelopeSchema = CollectionFileEnvelopeSchema(
  'categories',
  CategorySchema
);
