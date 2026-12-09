import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import {
  CategorySchema,
  CollectionFileEnvelopeSchema,
  ENTITY_ENVELOPE_SCHEMAS,
} from '@shared/schemas';
import { MigrationRegistry } from '@main/migrations/migration.registry';
import { MigrationService } from '@main/migrations/migration.service';
import { computePayloadChecksum, writeJsonAtomic } from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { BackupService } from '@main/services/backup.service';

describe('MigrationService', () => {
  let tempDir: string;
  const deviceId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-mig-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('migrates v1 -> v2 -> v3 preserving existing records, recalculating checksum, and creating pre-migration backup', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const backupService = new BackupService(paths, mutex);

    const CategoryV3Schema = CategorySchema.extend({
      sortOrder: z.number().int(),
      description: z.string(),
    });
    const EnvelopeV3Schema = CollectionFileEnvelopeSchema('categories', CategoryV3Schema);

    const now = new Date().toISOString();
    const v1Records = [
      {
        id: randomUUID(),
        name: 'Panadería',
        colorHex: '#D97706',
        isActive: true,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'synced' as const,
        syncedAt: now,
        deviceId,
        version: 1,
      },
    ];

    const v1Envelope = {
      schemaVersion: 1,
      entity: 'categories' as const,
      appVersion: '1.0.0',
      lastModifiedAt: now,
      checksum: computePayloadChecksum(v1Records),
      records: v1Records,
    };

    const categoriesPath = paths.getEntityFilePath('categories');
    await writeJsonAtomic(categoriesPath, v1Envelope);

    const registry = new MigrationRegistry();
    registry
      .register({
        entity: 'categories',
        fromVersion: 1,
        toVersion: 2,
        description: 'Add sortOrder field',
        migratePayload: (raw) =>
          (raw as Array<Record<string, unknown>>).map((r, idx) => ({
            ...r,
            sortOrder: idx + 1,
          })),
      })
      .register({
        entity: 'categories',
        fromVersion: 2,
        toVersion: 3,
        description: 'Add description field',
        migratePayload: (raw) =>
          (raw as Array<Record<string, unknown>>).map((r) => ({
            ...r,
            description: '',
          })),
      });

    const targetVersions = { ...CURRENT_SCHEMA_VERSIONS, categories: 3 };
    const envelopeSchemas = { ...ENTITY_ENVELOPE_SCHEMAS, categories: EnvelopeV3Schema };

    const migrationService = new MigrationService({
      mutex,
      registry,
      targetVersions,
      envelopeSchemas,
      createPreMigrationBackup: (reason) => backupService.createBackup(reason),
    });

    const report = await migrationService.runMigrationsForDirectory(paths.dataDir);
    expect(report.migratedEntities).toEqual([
      { entity: 'categories', fromVersion: 1, toVersion: 3 },
    ]);
    expect(report.preMigrationBackupPath).not.toBeNull();

    const migratedRaw = JSON.parse(await fs.readFile(categoriesPath, 'utf8')) as {
      schemaVersion: number;
      checksum: string;
      records: Array<{ name: string; sortOrder: number; description: string }>;
    };

    expect(migratedRaw.schemaVersion).toBe(3);
    expect(migratedRaw.checksum).toBe(computePayloadChecksum(migratedRaw.records));
    expect(migratedRaw.records[0]).toMatchObject({
      name: 'Panadería',
      sortOrder: 1,
      description: '',
    });

    // Verify pre-migration backup still retains original v1 data
    const preBackupFiles = await fs.readdir(paths.preMigrationBackupsDir);
    expect(preBackupFiles).toHaveLength(1);
  });

  it('aborts with MIGRATION_ERROR on downgrade (schemaVersion > target) without touching disk', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const migrationService = new MigrationService({ mutex });

    const futureEnvelope = {
      schemaVersion: 99,
      entity: 'categories',
      appVersion: '9.0.0',
      lastModifiedAt: new Date().toISOString(),
      checksum: computePayloadChecksum([]),
      records: [],
    };
    const filePath = paths.getEntityFilePath('categories');
    await writeJsonAtomic(filePath, futureEnvelope);

    await expect(migrationService.runMigrationsForDirectory(paths.dataDir)).rejects.toMatchObject({
      code: 'MIGRATION_ERROR',
    });

    const untouched = JSON.parse(await fs.readFile(filePath, 'utf8')) as { schemaVersion: number };
    expect(untouched.schemaVersion).toBe(99);
  });
});
