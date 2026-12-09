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
  Category,
  CategorySchema,
  StoreConfig,
  StoreConfigSchema,
} from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { LocalSingletonRepository } from '@main/persistence/local-singleton.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';

describe('LocalJsonRepository & LocalSingletonRepository', () => {
  let tempDir: string;
  const deviceId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-repo-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('performs CRUD, soft delete, and sync state transitions', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const repo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });

    const now = new Date().toISOString();
    const cat1: Category = {
      id: randomUUID(),
      name: 'Bebidas',
      colorHex: '#2563EB',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };
    const cat2: Category = {
      ...cat1,
      id: randomUUID(),
      name: 'Lácteos',
    };

    await repo.upsertMany([cat1, cat2]);
    expect(await repo.findAll()).toHaveLength(2);
    expect(await repo.findById(cat1.id)).toMatchObject({ name: 'Bebidas' });

    const pending = await repo.findPendingSync();
    expect(pending).toHaveLength(2);

    const syncedCount = await repo.markSynced([cat1.id], now);
    expect(syncedCount).toBe(1);
    expect(await repo.findPendingSync()).toHaveLength(1);

    await repo.markConflict(cat2.id, now);
    expect(await repo.findById(cat2.id)).toMatchObject({ syncStatus: 'conflict' });

    await repo.softDelete(cat1.id, now, deviceId);
    expect(await repo.findAll()).toHaveLength(1);
    expect(await repo.findAll({ includeDeleted: true })).toHaveLength(2);
    expect(await repo.findById(cat1.id)).toBeNull();
  });

  it('rejects invalid records with Zod before writing to disk', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const repo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });

    const now = new Date().toISOString();
    await expect(
      repo.upsert({
        id: 'not-a-uuid',
        name: '',
        colorHex: 'invalid',
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
        syncedAt: null,
        deviceId,
        version: 1,
      })
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('creates and persists EcomerceCloud COP default StoreConfig singleton', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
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
        receiptFooter: '¡Gracias por su compra!',
        currency: { ...DEFAULT_CURRENCY },
        tax: { ...DEFAULT_TAX },
        printer: {
          enabled: false,
          deviceName: '',
          paperWidthMm: 80,
          autoPrintOnSale: false,
          copies: 1,
        },
        backup: {
          autoDailyEnabled: true,
          retentionDays: DEFAULT_BACKUP_RETENTION_DAYS,
          lastAutoBackupAt: null,
        },
        cloudSync: {
          enabled: false,
          provider: 'none',
          endpointUrl: null,
          encryptedApiKey: null,
          autoSyncIntervalMinutes: 5,
        },
        updatedAt: new Date().toISOString(),
        syncStatus: 'pending',
      }),
    });

    const config = await configRepo.get();
    expect(config.storeName).toBe('EcomerceCloud');
    expect(config.currency).toEqual({
      code: 'COP',
      symbol: '$',
      decimals: 0,
      locale: 'es-CO',
    });

    await configRepo.save({ ...config, address: 'Calle 10 # 20-30' });
    await configRepo.reload();
    const reloaded = await configRepo.get();
    expect(reloaded.address).toBe('Calle 10 # 20-30');
  });
});
