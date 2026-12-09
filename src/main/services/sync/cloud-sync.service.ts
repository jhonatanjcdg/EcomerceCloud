import { EntityName } from '@shared/constants/app.constants';
import { SyncRunResult, SyncStatusSummary } from '@shared/contracts';
import { BaseSyncEntity, StoreConfig, SyncState } from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { CryptoService } from '@main/services/crypto.service';
import { ICloudSyncAdapter } from './cloud-sync.interface';
import { NullCloudSyncAdapter } from './null-sync.adapter';
import { RestCloudSyncAdapter } from './rest-sync.adapter';

export type SyncableRepositories = Record<
  Exclude<EntityName, 'config' | 'sync_state'>,
  IDataRepository<BaseSyncEntity>
>;

export class CloudSyncService {
  constructor(
    private readonly configRepo: ISingletonRepository<StoreConfig>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly repos: SyncableRepositories,
    private readonly cryptoService: CryptoService,
    private readonly adapterFactory?: (config: StoreConfig, apiKey: string | null) => ICloudSyncAdapter
  ) {}

  private async resolveAdapter(config: StoreConfig): Promise<ICloudSyncAdapter> {
    if (!config.cloudSync.enabled || config.cloudSync.provider === 'none' || !config.cloudSync.endpointUrl) {
      return new NullCloudSyncAdapter();
    }
    const apiKey = config.cloudSync.encryptedApiKey
      ? await this.cryptoService.decryptApiKey(config.cloudSync.encryptedApiKey)
      : null;

    if (this.adapterFactory) {
      return this.adapterFactory(config, apiKey);
    }
    return new RestCloudSyncAdapter(config.cloudSync.endpointUrl, apiKey);
  }

  async getStatus(): Promise<SyncStatusSummary> {
    const [config, syncState] = await Promise.all([
      this.configRepo.get(),
      this.syncStateRepo.get(),
    ]);

    let pendingCount = 0;
    let conflictCount = 0;

    for (const repo of Object.values(this.repos)) {
      const all = await repo.findAll({ includeDeleted: true });
      for (const r of all) {
        if (r.syncStatus === 'pending') pendingCount += 1;
        else if (r.syncStatus === 'conflict') conflictCount += 1;
      }
    }

    return {
      enabled: config.cloudSync.enabled,
      provider: config.cloudSync.provider,
      isOnline: config.cloudSync.enabled && config.cloudSync.provider !== 'none',
      pendingCount,
      conflictCount,
      lastSyncAt: syncState.lastSuccessfulSyncAt,
      lastError: syncState.lastSyncError,
    };
  }

  async triggerSync(): Promise<SyncRunResult> {
    const config = await this.configRepo.get();
    const syncState = await this.syncStateRepo.get();
    const adapter = await this.resolveAdapter(config);
    const now = new Date().toISOString();

    if (adapter.providerName === 'none') {
      return {
        pushedCount: 0,
        pulledCount: 0,
        conflictsDetected: 0,
        completedAt: now,
      };
    }

    let pushedCount = 0;
    let conflictsDetected = 0;

    try {
      for (const [entity, repo] of Object.entries(this.repos) as Array<
        [EntityName, IDataRepository<BaseSyncEntity>]
      >) {
        const pending = await repo.findPendingSync();
        if (pending.length === 0) continue;

        const result = await adapter.pushRecords(entity, pending);
        if (result.syncedIds.length > 0) {
          pushedCount += await repo.markSynced(result.syncedIds, now);
        }
        for (const conflictId of result.conflictIds) {
          await repo.markConflict(conflictId, now);
          conflictsDetected += 1;
        }
      }

      await this.syncStateRepo.save({
        ...syncState,
        lastSuccessfulSyncAt: now,
        lastSyncError: null,
      });

      return {
        pushedCount,
        pulledCount: 0,
        conflictsDetected,
        completedAt: now,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Error de sincronización';
      await this.syncStateRepo.save({
        ...syncState,
        lastSyncError: msg,
      });
      throw error;
    }
  }
}
