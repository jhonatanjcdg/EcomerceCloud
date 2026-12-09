import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Category } from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { createAppRepositories } from '@main/persistence/repositories.factory';
import { CryptoService } from '@main/services/crypto.service';
import { ICloudSyncAdapter } from '@main/services/sync/cloud-sync.interface';
import { CloudSyncService } from '@main/services/sync/cloud-sync.service';

describe('CloudSyncService', () => {
  let tempDir: string;
  let repos: ReturnType<typeof createAppRepositories>;
  const cryptoService = new CryptoService();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-sync-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    repos = createAppRepositories(paths, new FileMutex());
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('tracks pending/conflict counts and transitions pending -> synced / conflict via adapter', async () => {
    const now = new Date().toISOString();
    const deviceId = randomUUID();

    const cat1: Category = {
      id: randomUUID(),
      name: 'CatSynced',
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
    const cat2: Category = { ...cat1, id: randomUUID(), name: 'CatConflict' };
    await repos.categoryRepo.upsertMany([cat1, cat2]);

    const encryptedApiKey = await cryptoService.encryptApiKey('secret-token-123');
    const cfg = await repos.configRepo.get();
    await repos.configRepo.save({
      ...cfg,
      cloudSync: {
        enabled: true,
        provider: 'rest',
        endpointUrl: 'https://api.example.com',
        encryptedApiKey,
        autoSyncIntervalMinutes: 5,
      },
    });

    let receivedApiKey: string | null = null;
    const mockAdapter: ICloudSyncAdapter = {
      providerName: 'rest',
      healthCheck: async () => true,
      pushRecords: async (entity, records) => {
        if (entity === 'categories') {
          return {
            syncedIds: records.filter((r) => r.id === cat1.id).map((r) => r.id),
            conflictIds: records.filter((r) => r.id === cat2.id).map((r) => r.id),
          };
        }
        return { syncedIds: [], conflictIds: [] };
      },
      pullChanges: async (cursor) => ({ nextCursor: cursor, changes: [] }),
    };

    const syncService = new CloudSyncService(
      repos.configRepo,
      repos.syncStateRepo,
      {
        users: repos.userRepo,
        categories: repos.categoryRepo,
        products: repos.productRepo,
        inventory_movements: repos.inventoryMovementRepo,
        sales: repos.saleRepo,
        cash_registers: repos.cashRegisterRepo,
        cash_movements: repos.cashMovementRepo,
        customers: repos.customerRepo,
        customer_payments: repos.customerPaymentRepo,
      },
      cryptoService,
      (_cfg, apiKey) => {
        receivedApiKey = apiKey;
        return mockAdapter;
      }
    );

    const beforeStatus = await syncService.getStatus();
    expect(beforeStatus.pendingCount).toBe(2);
    expect(beforeStatus.conflictCount).toBe(0);

    const result = await syncService.triggerSync();
    expect(receivedApiKey).toBe('secret-token-123');
    expect(result.pushedCount).toBe(1);
    expect(result.conflictsDetected).toBe(1);

    const afterStatus = await syncService.getStatus();
    expect(afterStatus.pendingCount).toBe(0);
    expect(afterStatus.conflictCount).toBe(1);
    expect(afterStatus.lastSyncAt).not.toBeNull();
  });
});
