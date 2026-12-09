import * as fs from 'node:fs/promises';
import { APP_VERSION, EntityName } from '@shared/constants/app.constants';
import { SingletonFileEnvelope } from '@shared/schemas';
import { computePayloadChecksum, readJsonWithFallback, writeJsonAtomic } from './atomic-file';
import { ISingletonRepository } from './data-repository.interface';
import {
  AnyInputZodType,
  buildValidatedSingletonEnvelope,
  createSingletonEnvelopeSchema,
} from './envelope.helper';
import { FileMutex } from './file-mutex';

export interface LocalSingletonRepositoryOptions<T> {
  entity: EntityName;
  filePath: string;
  schemaVersion: number;
  dataSchema: AnyInputZodType<T>;
  mutex: FileMutex;
  createDefault: () => T;
  appVersion?: string;
}

export class LocalSingletonRepository<T> implements ISingletonRepository<T> {
  public readonly entity: EntityName;
  public readonly filePath: string;
  private readonly schemaVersion: number;
  private readonly dataSchema: AnyInputZodType<T>;
  private readonly envelopeSchema: AnyInputZodType<SingletonFileEnvelope<T>>;
  private readonly mutex: FileMutex;
  private readonly createDefault: () => T;
  private readonly appVersion: string;
  private cache: T | null = null;

  constructor(options: LocalSingletonRepositoryOptions<T>) {
    this.entity = options.entity;
    this.filePath = options.filePath;
    this.schemaVersion = options.schemaVersion;
    this.dataSchema = options.dataSchema;
    this.mutex = options.mutex;
    this.createDefault = options.createDefault;
    this.appVersion = options.appVersion ?? APP_VERSION;
    this.envelopeSchema = createSingletonEnvelopeSchema(this.entity, this.dataSchema);
  }

  async exists(): Promise<boolean> {
    try {
      await fs.access(this.filePath);
      return true;
    } catch {
      return false;
    }
  }

  private async ensureLoaded(): Promise<T> {
    if (this.cache !== null) {
      return this.cache;
    }

    const result = await readJsonWithFallback(
      this.filePath,
      this.envelopeSchema,
      (env) => computePayloadChecksum(env.data) === env.checksum
    );

    if (result.status === 'missing') {
      const envelope = this.buildEnvelope(this.createDefault());
      await writeJsonAtomic(this.filePath, envelope);
      this.cache = envelope.data;
      return this.cache;
    }

    this.cache = result.data.data;
    return this.cache;
  }

  buildEnvelope(data: T): SingletonFileEnvelope<T> {
    return buildValidatedSingletonEnvelope(
      this.entity,
      this.schemaVersion,
      this.dataSchema,
      this.envelopeSchema,
      data,
      this.appVersion
    );
  }

  async get(): Promise<T> {
    return this.mutex.runExclusive(this.filePath, async () => this.ensureLoaded());
  }

  async save(data: T): Promise<T> {
    return this.mutex.runExclusive(this.filePath, async () => {
      const envelope = this.buildEnvelope(data);
      await writeJsonAtomic(this.filePath, envelope);
      this.cache = envelope.data;
      return envelope.data;
    });
  }

  async reload(): Promise<void> {
    await this.mutex.runExclusive(this.filePath, async () => {
      this.cache = null;
      await this.ensureLoaded();
    });
  }

  async readCurrentEnvelope(): Promise<SingletonFileEnvelope<T> | null> {
    const result = await readJsonWithFallback(
      this.filePath,
      this.envelopeSchema,
      (env) => computePayloadChecksum(env.data) === env.checksum
    );
    return result.status === 'missing' ? null : result.data;
  }
}
