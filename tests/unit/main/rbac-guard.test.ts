import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { User } from '@shared/schemas';
import { authorizeIpcAccess } from '@main/ipc/authorize';
import { SessionService } from '@main/services/session.service';

function makeUser(role: 'admin' | 'cashier'): User {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'pending',
    syncedAt: null,
    deviceId: randomUUID(),
    version: 1,
    username: role === 'admin' ? 'admin' : 'cashier1',
    fullName: role === 'admin' ? 'Admin' : 'Cajero',
    role,
    passwordHash: 'scrypt:0000:0000000000000000',
    pinHash: null,
    pinEnabled: false,
    isActive: true,
    lastLoginAt: null,
  };
}

describe('SessionService & RBAC authorizeIpcAccess', () => {
  it('blocks unauthenticated requests except public', () => {
    const session = new SessionService();

    expect(() => authorizeIpcAccess(session, 'public')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'authenticated')).toThrowError(/iniciar sesión/i);
    expect(() => authorizeIpcAccess(session, 'pos:sell')).toThrowError(/iniciar sesión/i);
  });

  it('allows cashier on POS/cash/customers but rejects admin-only actions with FORBIDDEN', () => {
    const session = new SessionService();
    session.setActiveUser(makeUser('cashier'));

    expect(() => authorizeIpcAccess(session, 'authenticated')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'pos:sell')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'cash:operate')).not.toThrow();

    expect(() => authorizeIpcAccess(session, 'users:manage')).toThrowError(/permisos/i);
    expect(() => authorizeIpcAccess(session, 'backup:manage')).toThrowError(/permisos/i);
    expect(() => authorizeIpcAccess(session, 'sales:void')).toThrowError(/permisos/i);
  });

  it('allows admin on all protected permissions', () => {
    const session = new SessionService();
    session.setActiveUser(makeUser('admin'));

    expect(() => authorizeIpcAccess(session, 'users:manage')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'backup:manage')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'sales:void')).not.toThrow();
    expect(() => authorizeIpcAccess(session, 'pos:sell')).not.toThrow();
  });
});
