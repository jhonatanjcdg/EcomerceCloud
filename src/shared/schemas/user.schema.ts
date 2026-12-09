import { z } from 'zod';
import {
  BaseSyncEntitySchema,
  CollectionFileEnvelopeSchema,
  IsoDateTimeSchema,
} from './common.schema';

export const UserRoleSchema = z.enum(['admin', 'cashier']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const UserSchema = BaseSyncEntitySchema.extend({
  username: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9._-]+$/),
  fullName: z.string().min(2).max(100),
  role: UserRoleSchema,
  passwordHash: z.string().min(20),
  pinHash: z.string().min(20).nullable(),
  pinEnabled: z.boolean().default(false),
  isActive: z.boolean().default(true),
  lastLoginAt: IsoDateTimeSchema.nullable().default(null),
});

export type User = z.infer<typeof UserSchema>;

export const PublicUserSchema = UserSchema.omit({
  passwordHash: true,
  pinHash: true,
});

export type PublicUser = z.infer<typeof PublicUserSchema>;

export const UsersFileEnvelopeSchema = CollectionFileEnvelopeSchema('users', UserSchema);
