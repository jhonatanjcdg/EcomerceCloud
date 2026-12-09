import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { z } from 'zod';
import {
  APP_VERSION,
  CURRENT_SCHEMA_VERSIONS,
  ENTITY_FILENAMES,
  ENTITY_NAMES,
  EntityName,
} from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { BackupReason, ENTITY_ENVELOPE_SCHEMAS } from '@shared/schemas';
import { computePayloadChecksum, writeJsonAtomic } from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';
import { MigrationRegistry, defaultMigrationRegistry } from './migration.registry';
import { MigratedEntityRecord, MigrationRunReport } from './migration.types';

export interface MigrationServiceOptions {
  mutex: FileMutex;
  registry?: MigrationRegistry;
  targetVersions?: Record<EntityName, number>;
  envelopeSchemas?: Record<EntityName, z.ZodTypeAny>;
  appVersion?: string;
  createPreMigrationBackup?: (reason: BackupReason) => Promise<{ directoryPath: string }>;
}

interface ScannedEntityFile {
  entity: EntityName;
  filePath: string;
  rawEnvelope: Record<string, unknown>;
  schemaVersion: number;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export class MigrationService {
  private readonly mutex: FileMutex;
  private readonly registry: MigrationRegistry;
  private readonly targetVersions: Record<EntityName, number>;
  private readonly envelopeSchemas: Record<EntityName, z.ZodTypeAny>;
  private readonly appVersion: string;
  private readonly createPreMigrationBackup?: (
    reason: BackupReason
  ) => Promise<{ directoryPath: string }>;

  constructor(options: MigrationServiceOptions) {
    this.mutex = options.mutex;
    this.registry = options.registry ?? defaultMigrationRegistry;
    this.targetVersions = options.targetVersions ?? CURRENT_SCHEMA_VERSIONS;
    this.envelopeSchemas = options.envelopeSchemas ?? ENTITY_ENVELOPE_SCHEMAS;
    this.appVersion = options.appVersion ?? APP_VERSION;
    this.createPreMigrationBackup = options.createPreMigrationBackup;
  }

  private async scanDirectory(targetDataDir: string): Promise<ScannedEntityFile[]> {
    const scanned: ScannedEntityFile[] = [];

    for (const entity of ENTITY_NAMES) {
      const filePath = path.join(targetDataDir, ENTITY_FILENAMES[entity]);
      if (!(await fileExists(filePath))) {
        continue;
      }

      let parsedUnknown: unknown;
      try {
        const raw = await fs.readFile(filePath, 'utf8');
        parsedUnknown = JSON.parse(raw);
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'JSON inválido';
        throw new AppDomainError(
          ERROR_CODES.MIGRATION_ERROR,
          `No se pudo leer ${ENTITY_FILENAMES[entity]} durante la migración: ${detail}`
        );
      }

      if (typeof parsedUnknown !== 'object' || parsedUnknown === null || Array.isArray(parsedUnknown)) {
        throw new AppDomainError(
          ERROR_CODES.MIGRATION_ERROR,
          `Estructura raíz inválida en ${ENTITY_FILENAMES[entity]}.`
        );
      }

      const rawEnvelope = parsedUnknown as Record<string, unknown>;
      const version = rawEnvelope['schemaVersion'];
      if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
        throw new AppDomainError(
          ERROR_CODES.MIGRATION_ERROR,
          `Falta schemaVersion válido en ${ENTITY_FILENAMES[entity]}.`
        );
      }

      const targetVersion = this.targetVersions[entity];
      if (version > targetVersion) {
        throw new AppDomainError(
          ERROR_CODES.MIGRATION_ERROR,
          `El archivo ${ENTITY_FILENAMES[entity]} tiene versión v${version}, superior a la soportada (v${targetVersion}). Actualice la aplicación.`
        );
      }

      scanned.push({ entity, filePath, rawEnvelope, schemaVersion: version });
    }

    return scanned;
  }

  private migrateEnvelope(scanned: ScannedEntityFile, targetVersion: number): Record<string, unknown> {
    const { entity, rawEnvelope, schemaVersion } = scanned;
    const chain = this.registry.getChain(entity, schemaVersion, targetVersion);
    const isCollection = 'records' in rawEnvelope;
    const payloadKey = isCollection ? 'records' : 'data';

    if (!(payloadKey in rawEnvelope)) {
      throw new AppDomainError(
        ERROR_CODES.MIGRATION_ERROR,
        `El archivo ${ENTITY_FILENAMES[entity]} no contiene '${payloadKey}'.`
      );
    }

    let payload: unknown = rawEnvelope[payloadKey];
    for (const step of chain) {
      payload = step.migratePayload(payload);
    }

    const candidateEnvelope: Record<string, unknown> = {
      ...rawEnvelope,
      schemaVersion: targetVersion,
      entity,
      appVersion: this.appVersion,
      lastModifiedAt: new Date().toISOString(),
      checksum: '0'.repeat(64),
      [payloadKey]: payload,
    };

    const schema = this.envelopeSchemas[entity];
    const validated = schema.safeParse(candidateEnvelope);
    if (!validated.success) {
      const msg = validated.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new AppDomainError(
        ERROR_CODES.MIGRATION_ERROR,
        `Validación fallida tras migrar ${ENTITY_FILENAMES[entity]} a v${targetVersion}: ${msg}`
      );
    }

    const validatedData = validated.data as Record<string, unknown>;
    return {
      ...validatedData,
      checksum: computePayloadChecksum(validatedData[payloadKey]),
    };
  }

  async runMigrationsForDirectory(
    targetDataDir: string,
    options?: { skipPreBackup?: boolean }
  ): Promise<MigrationRunReport> {
    return this.mutex.runGlobalExclusive(async () => {
      const scanned = await this.scanDirectory(targetDataDir);
      const pending = scanned.filter((item) => item.schemaVersion < this.targetVersions[item.entity]);

      if (pending.length === 0) {
        return { migratedEntities: [], preMigrationBackupPath: null };
      }

      let preMigrationBackupPath: string | null = null;
      if (!options?.skipPreBackup && this.createPreMigrationBackup) {
        const backup = await this.createPreMigrationBackup('pre-migration');
        preMigrationBackupPath = backup.directoryPath;
      }

      const migratedEntities: MigratedEntityRecord[] = [];
      for (const item of pending) {
        const targetVersion = this.targetVersions[item.entity];
        const nextEnvelope = this.migrateEnvelope(item, targetVersion);
        await writeJsonAtomic(item.filePath, nextEnvelope);
        migratedEntities.push({
          entity: item.entity,
          fromVersion: item.schemaVersion,
          toVersion: targetVersion,
        });
      }

      return { migratedEntities, preMigrationBackupPath };
    });
  }
}
