import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { Permission, hasPermission } from '@shared/domain';
import { PublicUser, PublicUserSchema, User } from '@shared/schemas';

export function toPublicUser(user: User): PublicUser {
  return PublicUserSchema.parse({
    id: user.id,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    deletedAt: user.deletedAt,
    syncStatus: user.syncStatus,
    syncedAt: user.syncedAt,
    deviceId: user.deviceId,
    version: user.version,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    pinEnabled: user.pinEnabled,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
  });
}

export class SessionService {
  private activeUser: PublicUser | null = null;

  getActiveUser(): PublicUser | null {
    return this.activeUser;
  }

  setActiveUser(user: User): PublicUser {
    const publicUser = toPublicUser(user);
    this.activeUser = publicUser;
    return publicUser;
  }

  clearSession(): void {
    this.activeUser = null;
  }

  requireUser(): PublicUser {
    if (!this.activeUser) {
      throw new AppDomainError(
        ERROR_CODES.UNAUTHORIZED,
        'Debe iniciar sesión para realizar esta operación.'
      );
    }
    return this.activeUser;
  }

  requirePermission(permission: Permission): PublicUser {
    const user = this.requireUser();
    if (!hasPermission(user.role, permission)) {
      throw new AppDomainError(
        ERROR_CODES.FORBIDDEN,
        'No tiene permisos suficientes para realizar esta acción.'
      );
    }
    return user;
  }
}
