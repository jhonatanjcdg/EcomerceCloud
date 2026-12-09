import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_NAME,
  CURRENT_SCHEMA_VERSIONS,
  DEFAULT_BACKUP_RETENTION_DAYS,
  DEFAULT_CURRENCY,
  DEFAULT_TAX,
} from '@shared/constants/app.constants';
import {
  StoreConfig,
  StoreConfigSchema,
  SyncState,
  SyncStateSchema,
  User,
  UserSchema,
} from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { LocalSingletonRepository } from '@main/persistence/local-singleton.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { AuthService } from '@main/services/auth.service';
import { CryptoService } from '@main/services/crypto.service';
import { SessionService } from '@main/services/session.service';
import { UserService } from '@main/services/user.service';

describe('AuthService & UserService', () => {
  let tempDir: string;
  let authService: AuthService;
  let userService: UserService;
  let sessionService: SessionService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-auth-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    const mutex = new FileMutex();

    const userRepo = new LocalJsonRepository<User>({
      entity: 'users',
      filePath: paths.getEntityFilePath('users'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.users,
      recordSchema: UserSchema,
      mutex,
    });
    const configRepo = new LocalSingletonRepository<StoreConfig>({
      entity: 'config',
      filePath: paths.getEntityFilePath('config'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.config,
      dataSchema: StoreConfigSchema,
      mutex,
      createDefault: () => ({
        id: randomUUID(),
        storeName: APP_NAME,
        taxId: '',
        address: '',
        phone: '',
        receiptFooter: '¡Gracias!',
        currency: { ...DEFAULT_CURRENCY },
        tax: { ...DEFAULT_TAX },
        printer: { enabled: false, deviceName: '', paperWidthMm: 80, autoPrintOnSale: false, copies: 1 },
        backup: { autoDailyEnabled: true, retentionDays: DEFAULT_BACKUP_RETENTION_DAYS, lastAutoBackupAt: null },
        cloudSync: { enabled: false, provider: 'none', endpointUrl: null, encryptedApiKey: null, autoSyncIntervalMinutes: 5 },
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      }),
    });
    const syncStateRepo = new LocalSingletonRepository<SyncState>({
      entity: 'sync_state',
      filePath: paths.getEntityFilePath('sync_state'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sync_state,
      dataSchema: SyncStateSchema,
      mutex,
      createDefault: () => ({
        deviceId: randomUUID(),
        terminalCode: 'T1',
        lastReceiptSequence: 0,
        lastPullCursor: null,
        lastSuccessfulSyncAt: null,
        lastSyncError: null,
        conflicts: [],
      }),
    });

    const cryptoService = new CryptoService();
    sessionService = new SessionService();
    authService = new AuthService(userRepo, configRepo, syncStateRepo, cryptoService, sessionService);
    userService = new UserService(userRepo, syncStateRepo, cryptoService);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('completes initialSetup once, rejects duplicate setup, and supports password + PIN login', async () => {
    const initial = await authService.getBootstrapStatus();
    expect(initial.needsInitialSetup).toBe(true);

    const setupRes = await authService.initialSetup({
      storeName: 'Minimarket La Esquina',
      currency: { ...DEFAULT_CURRENCY },
      admin: {
        username: 'admin',
        fullName: 'Carlos Dueño',
        password: 'password123',
        pin: '1234',
      },
    });

    expect(setupRes.user.role).toBe('admin');
    expect(setupRes.config.storeName).toBe('Minimarket La Esquina');
    expect('passwordHash' in setupRes.user).toBe(false);

    // Second initialSetup must be rejected
    await expect(
      authService.initialSetup({
        storeName: 'Otro',
        currency: { ...DEFAULT_CURRENCY },
        admin: { username: 'hacker', fullName: 'Hacker', password: 'password123' },
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    authService.logout();
    expect(sessionService.getActiveUser()).toBeNull();

    const pinLogin = await authService.loginPin({ userId: setupRes.user.id, pin: '1234' });
    expect(pinLogin.user.username).toBe('admin');

    authService.logout();
    const passLogin = await authService.loginPassword({
      username: 'admin',
      password: 'password123',
    });
    expect(passLogin.user.id).toBe(setupRes.user.id);
  });

  it('manages cashiers, rejects duplicate usernames, and protects last active admin', async () => {
    const setup = await authService.initialSetup({
      storeName: 'Tienda',
      currency: { ...DEFAULT_CURRENCY },
      admin: { username: 'owner', fullName: 'Dueño', password: 'password123' },
    });

    const cashier = await userService.create({
      username: 'cajero1',
      fullName: 'María Cajera',
      role: 'cashier',
      password: 'cajeroPassword',
      pin: '5678',
      pinEnabled: true,
    });

    expect(cashier.role).toBe('cashier');
    expect(cashier.pinEnabled).toBe(true);

    await expect(
      userService.create({
        username: 'cajero1',
        fullName: 'Duplicado',
        role: 'cashier',
        password: 'password123',
      })
    ).rejects.toMatchObject({ code: 'DUPLICATE_ENTRY' });

    // Protect last active admin
    await expect(
      userService.update({ id: setup.user.id, isActive: false })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    // Deactivate cashier and verify login is blocked
    await userService.update({ id: cashier.id, isActive: false });
    await expect(
      authService.loginPin({ userId: cashier.id, pin: '5678' })
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});
