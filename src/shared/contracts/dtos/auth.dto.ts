import { z } from 'zod';
import {
  CurrencyConfigSchema,
  PublicStoreConfigSchema,
  PublicUserSchema,
  UserRoleSchema,
  UuidSchema,
} from '@shared/schemas';

export const PinUserSummarySchema = z.object({
  id: UuidSchema,
  fullName: z.string(),
  role: UserRoleSchema,
});

export type PinUserSummary = z.infer<typeof PinUserSummarySchema>;

export const BootstrapStatusDtoSchema = z.object({
  needsInitialSetup: z.boolean(),
  activeUser: PublicUserSchema.nullable(),
  pinUsers: z.array(PinUserSummarySchema),
});

export type BootstrapStatusDto = z.infer<typeof BootstrapStatusDtoSchema>;

export const InitialSetupDtoSchema = z.object({
  storeName: z.string().min(1).max(120),
  currency: CurrencyConfigSchema,
  admin: z.object({
    username: z
      .string()
      .min(3)
      .max(40)
      .regex(/^[a-z0-9._-]+$/),
    fullName: z.string().min(2).max(100),
    password: z.string().min(6).max(128),
    pin: z
      .string()
      .regex(/^\d{4,6}$/)
      .optional(),
  }),
});

export type InitialSetupDto = z.infer<typeof InitialSetupDtoSchema>;

export interface InitialSetupResponse {
  user: z.infer<typeof PublicUserSchema>;
  config: z.infer<typeof PublicStoreConfigSchema>;
}

export const LoginPasswordDtoSchema = z.object({
  username: z.string().min(1).max(40),
  password: z.string().min(1).max(128),
});

export type LoginPasswordDto = z.infer<typeof LoginPasswordDtoSchema>;

export const LoginPinDtoSchema = z.object({
  userId: UuidSchema,
  pin: z.string().regex(/^\d{4,6}$/),
});

export type LoginPinDto = z.infer<typeof LoginPinDtoSchema>;

export const UsersListQueryDtoSchema = z.object({
  includeInactive: z.boolean().optional(),
});

export type UsersListQueryDto = z.infer<typeof UsersListQueryDtoSchema>;

export const CreateUserDtoSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9._-]+$/),
  fullName: z.string().min(2).max(100),
  role: UserRoleSchema,
  password: z.string().min(6).max(128),
  pin: z
    .string()
    .regex(/^\d{4,6}$/)
    .optional(),
  pinEnabled: z.boolean().optional(),
});

export type CreateUserDto = z.infer<typeof CreateUserDtoSchema>;

export const UpdateUserDtoSchema = z.object({
  id: UuidSchema,
  fullName: z.string().min(2).max(100).optional(),
  role: UserRoleSchema.optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).max(128).optional(),
  newPin: z
    .string()
    .regex(/^\d{4,6}$/)
    .nullable()
    .optional(),
  pinEnabled: z.boolean().optional(),
});

export type UpdateUserDto = z.infer<typeof UpdateUserDtoSchema>;
