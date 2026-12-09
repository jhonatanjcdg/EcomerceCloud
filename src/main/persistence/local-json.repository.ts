import { APP_VERSION, EntityName } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { BaseSyncEntity, CollectionFileEnvelope } from '@shared/schemas';
import { computePayloadChecksum, readJsonWithFallback, writeJsonAtomic } from './atomic-file';
import { FindOptions, IDataRepository } from './data-repository.interface';
import {
  AnyInputZodType,
  buildValidatedCollectionEnvelope,
  createCollectionEnvelopeSchema,
  formatZodError,
} from './envelope.helper';
import { FileMutex } from './file-mutex';

export interface LocalJsonRepositoryOptions<T extends BaseSyncEntity> {
  entity: EntityName;
  filePath: string;
  schemaVersion: number;
  recordSchema: AnyInputZodType<T>;
  mutex: FileMutex;
  appVersion?: string;
}

export class LocalJsonRepository<T extends BaseSyncEntity> implements IDataRepository<T> {
  public readonly entity: EntityName;
  public readonly filePath: string;
  private readonly schemaVersion: number;
  private readonly recordSchema: AnyInputZodType<T>;
  private readonly envelopeSchema: AnyInputZodType<CollectionFileEnvelope<T>>;
  private readonly mutex: FileMutex;
  private readonly appVersion: string;
  private cache: T[] | null = null;

  constructor(options: LocalJsonRepositoryOptions<T>) {
    this.entity = options.entity;
    this.filePath = options.filePath;
    this.schemaVersion = options.schemaVersion;
    this.recordSchema = options.recordSchema;
    this.mutex = options.mutex;
    this.appVersion = options.appVersion ?? APP_VERSION;
    this.envelopeSchema = createCollectionEnvelopeSchema(this.entity, this.recordSchema);
  }

  private async ensureLoaded(): Promise<T[]> {
    if (this.cache !== null) {
      return this.cache;
    }
    const result = await readJsonWithFallback(
      this.filePath,
      this.envelopeSchema,
      (env) => computePayloadChecksum(env.records) === env.checksum
    );

    if (result.status === 'missing') {
      this.cache = [];
      return this.cache;
    }

    this.cache = result.data.records;
    return this.cache;
  }

  private buildEnvelope(records: readonly T[]): CollectionFileEnvelope<T> {
    return buildValidatedCollectionEnvelope(
      this.entity,
      this.schemaVersion,
      this.recordSchema,
      this.envelopeSchema,
      records,
      this.appVersion
    );
  }

  private filterDeleted(records: readonly T[], options?: FindOptions): T[] {
    return options?.includeDeleted ? [...records] : records.filter((r) => r.deletedAt === null);
  }

  async findAll(options?: FindOptions): Promise<T[]> {
    return this.mutex.runExclusive(this.filePath, async () =>
      this.filterDeleted(await this.ensureLoaded(), options)
    );
  }

  async findById(id: string, options?: FindOptions): Promise<T | null> {
    return this.mutex.runExclusive(this.filePath, async () => {
      const found = (await this.ensureLoaded()).find((r) => r.id === id);
      if (!found) {
        return null;
      }
      return !options?.includeDeleted && found.deletedAt !== null ? null : found;
    });
  }

  async query(predicate: (record: T) => boolean, options?: FindOptions): Promise<T[]> {
    return this.mutex.runExclusive(this.filePath, async () =>
      this.filterDeleted(await this.ensureLoaded(), options).filter(predicate)
    );
  }

  async upsert(record: T): Promise<T> {
    const saved = await this.upsertMany([record]);
    return saved[0]!;
  }

  async upsertMany(recordsToSave: readonly T[]): Promise<T[]> {
    return this.mutex.runExclusive(this.filePath, async () => {
      const current = [...(await this.ensureLoaded())];
      const indexById = new Map<string, number>();
      current.forEach((item, idx) => indexById.set(item.id, idx));

      const validatedResults: T[] = [];
      for (const incoming of recordsToSave) {
        const parsed = this.recordSchema.safeParse(incoming);
        if (!parsed.success) {
          throw new AppDomainError(
            ERROR_CODES.VALIDATION_ERROR,
            `Registro inválido en ${this.entity}: ${formatZodError(parsed.error)}`
          );
        }
        const existingIdx = indexById.get(parsed.data.id);
        if (existingIdx !== undefined) {
          current[existingIdx] = parsed.data;
        } else {
          indexById.set(parsed.data.id, current.length);
          current.push(parsed.data);
        }
        validatedResults.push(parsed.data);
      }

      const envelope = this.buildEnvelope(current);
      await writeJsonAtomic(this.filePath, envelope);
      this.cache = envelope.records;
      return validatedResults;
    });
  }

  async softDelete(id: string, deletedAtIso: string, deviceId: string): Promise<T> {
    return this.mutex.runExclusive(this.filePath, async () => {
      const current = [...(await this.ensureLoaded())];
      const idx = current.findIndex((r) => r.id === id && r.deletedAt === null);
      if (idx === -1) {
        throw new AppDomainError(
          ERROR_CODES.NOT_FOUND,
          `Registro ${id} no encontrado en ${this.entity}.`
        );
      }
      const existing = current[idx]!;
      const updated: T = {
        ...existing,
        deletedAt: deletedAtIso,
        updatedAt: deletedAtIso,
        syncStatus: 'pending',
        deviceId,
        version: existing.version + 1,
      };
      current[idx] = updated;

      const envelope = this.buildEnvelope(current);
      await writeJsonAtomic(this.filePath, envelope);
      this.cache = envelope.records;
      return updated;
    });
  }

  async findPendingSync(): Promise<T[]> {
    return this.mutex.runExclusive(this.filePath, async () =>
      (await this.ensureLoaded()).filter((r) => r.syncStatus === 'pending')
    );
  }

  async markSynced(ids: readonly string[], syncedAtIso: string): Promise<number> {
    const idSet = new Set(ids);
    return this.mutex.runExclusive(this.filePath, async () => {
      const current = [...(await this.ensureLoaded())];
      let count = 0;

      const next = current.map((record) => {
        if (!idSet.has(record.id)) {
          return record;
        }
        count += 1;
        return { ...record, syncStatus: 'synced' as const, syncedAt: syncedAtIso };
      });

      if (count > 0) {
        const envelope = this.buildEnvelope(next);
        await writeJsonAtomic(this.filePath, envelope);
        this.cache = envelope.records;
      }
      return count;
    });
  }

  async markConflict(id: string, updatedAtIso: string): Promise<T> {
    return this.mutex.runExclusive(this.filePath, async () => {
      const current = [...(await this.ensureLoaded())];
      const idx = current.findIndex((r) => r.id === id);
      if (idx === -1) {
        throw new AppDomainError(
          ERROR_CODES.NOT_FOUND,
          `Registro ${id} no encontrado en ${this.entity}.`
        );
      }
      const updated: T = { ...current[idx]!, syncStatus: 'conflict', updatedAt: updatedAtIso };
      current[idx] = updated;
      const envelope = this.buildEnvelope(current);
      await writeJsonAtomic(this.filePath, envelope);
      this.cache = envelope.records;
      return updated;
    });
  }

  async reload(): Promise<void> {
    await this.mutex.runExclusive(this.filePath, async () => {
      this.cache = null;
      await this.ensureLoaded();
    });
  }

  async readCurrentEnvelope(): Promise<CollectionFileEnvelope<T> | null> {
    const result = await readJsonWithFallback(
      this.filePath,
      this.envelopeSchema,
      (env) => computePayloadChecksum(env.records) === env.checksum
    );
    return result.status === 'missing' ? null : result.data;
  }

  async buildNextEnvelope(mutator: (currentRecords: readonly T[]) => T[]): Promise<{
    beforeEnvelope: CollectionFileEnvelope<T> | null;
    afterEnvelope: CollectionFileEnvelope<T>;
  }> {
    const beforeEnvelope = await this.readCurrentEnvelope();
    const afterEnvelope = this.buildEnvelope(mutator(beforeEnvelope ? beforeEnvelope.records : []));
    return { beforeEnvelope, afterEnvelope };
  }
}
