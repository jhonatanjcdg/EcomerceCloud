import { Permission, hasPermission } from '@shared/domain';
import { useAuthStore } from '@renderer/stores/auth.store';

export function usePermission(permission: Permission): boolean {
  const user = useAuthStore((s) => s.user);
  if (!user) {
    return false;
  }
  return hasPermission(user.role, permission);
}
