import { UserRole } from '@shared/schemas';

export type Permission =
  | 'pos:sell'
  | 'pos:reprint'
  | 'sales:void'
  | 'sales:view_all'
  | 'cash:operate'
  | 'cash:view_history'
  | 'catalog:read'
  | 'catalog:write'
  | 'inventory:read_kardex'
  | 'inventory:adjust'
  | 'customers:read'
  | 'customers:write'
  | 'customers:edit_credit_limit'
  | 'customers:record_payment'
  | 'reports:view_dashboard'
  | 'reports:export'
  | 'users:manage'
  | 'config:manage'
  | 'backup:manage'
  | 'sync:manage'
  | 'updater:manage';

const CASHIER_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  'pos:sell',
  'pos:reprint',
  'cash:operate',
  'catalog:read',
  'customers:read',
  'customers:write',
  'customers:record_payment',
]);

const ADMIN_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  ...CASHIER_PERMISSIONS,
  'sales:void',
  'sales:view_all',
  'cash:view_history',
  'catalog:write',
  'inventory:read_kardex',
  'inventory:adjust',
  'customers:edit_credit_limit',
  'reports:view_dashboard',
  'reports:export',
  'users:manage',
  'config:manage',
  'backup:manage',
  'sync:manage',
  'updater:manage',
]);

export const ROLE_PERMISSIONS: Record<UserRole, ReadonlySet<Permission>> = {
  admin: ADMIN_PERMISSIONS,
  cashier: CASHIER_PERMISSIONS,
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}
