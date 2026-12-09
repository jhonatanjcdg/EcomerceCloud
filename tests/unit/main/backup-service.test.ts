import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import {
  BackupBundle,
  Category,
  CategorySchema,
  CollectionFileEnvelopeSchema,
  ENTITY_ENVELOPE_SCHEMAS,
} from '@shared/schemas';
import { MigrationRegistry } from '@main/migrations/migration.registry';
import { MigrationService } from '@main/migrations/migration.service';
import { computePayloadChecksum, writeJsonAtomic } from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { BackupService } from '@main/services/backup.service';

describe('BackupService', () => {
  let tempDir: string;
  const deviceId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-bkp-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('creates daily backups and prunes daily folders older than retentionDays without touching manual/pre-migration', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const backupService = new BackupService(paths, mutex);

    // Seed 9 consecutive daily folders
    for (let day = 1; day <= 9; day += 1) {
      const date = new Date(Date.UTC(2026, 11, day, 12, 0, 0));
      await backupService.createBackup('daily', date);
    }
    await backupService.createBackup('manual', new Date(Date.UTC(2026, 11, 1, 10, 0, 0)));
    await backupService.createBackup('pre-migration', new Date(Date.UTC(2026, 11, 1, 11, 0, 0)));

    const result = await backupService.runDailyBackupIfNeeded(
      7,
      new Date(Date.UTC(2026, 11, 10, 12, 0, 0))
    );

    expect(result.created).not.toBeNull();
    expect(result.prunedCount).toBe(3); // 9 existing + 1 new = 10 -> keep 7, prune 3

    const remainingDaily = (await fs.readdir(paths.dailyBackupsDir)).sort();
    expect(remainingDaily).toHaveLength(7);
    expect(remainingDaily[0]).toBe('2026-12-04');
    expect(remainingDaily[6]).toBe('2026-12-10');

    expect(await fs.readdir(paths.manualBackupsDir)).toHaveLength(1);
    expect(await fs.readdir(paths.preMigrationBackupsDir)).toHaveLength(1);
  });

  it('exports bundle and restores exact state while creating pre-restore backup', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const backupService = new BackupService(paths, mutex);
    const migrationService = new MigrationService({ mutex });
    const catRepo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });

    const now = new Date().toISOString();
    const initialCat: Category = {
      id: randomUUID(),
      name: 'Original',
      colorHex: '#0EA5E9',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };
    await catRepo.upsert(initialCat);

    const bundlePath = path.join(tempDir, 'export.ecbackup.json');
    const exported = await backupService.exportBackupBundle(bundlePath);
    expect(exported.fileCount).toBe(1);

    // Mutate live data after export
    await catRepo.upsert({ ...initialCat, name: 'ModifiedAfterExport', version: 2 });
    expect((await catRepo.findById(initialCat.id))?.name).toBe('ModifiedAfterExport');

    const restored = await backupService.restoreFromBundle(
      bundlePath,
      migrationService,
      async () => {
        await catRepo.reload();
      }
    );

    expect(restored.restored).toBe(true);
    expect((await catRepo.findById(initialCat.id))?.name).toBe('Original');
    expect(await fs.readdir(paths.preRestoreBackupsDir)).toHaveLength(1);
  });

  it('rejects tampered backup bundle with BACKUP_INVALID leaving live data intact', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const backupService = new BackupService(paths, mutex);
    const migrationService = new MigrationService({ mutex });
    const catRepo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });

    const now = new Date().toISOString();
    const liveCat: Category = {
      id: randomUUID(),
      name: 'Intacta',
      colorHex: '#10B981',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };
    await catRepo.upsert(liveCat);

    const bundlePath = path.join(tempDir, 'tampered.ecbackup.json');
    await backupService.exportBackupBundle(bundlePath);

    const bundle = JSON.parse(await fs.readFile(bundlePath, 'utf8')) as BackupBundle;
    const catEnv = bundle.files['categories.json'] as { records: Array<{ name: string }> };
    catEnv.records[0]!.name = 'HackedName';
    await fs.writeFile(bundlePath, JSON.stringify(bundle), 'utf8');

    await expect(
      backupService.restoreFromBundle(bundlePath, migrationService, async () => {
        await catRepo.reload();
      })
    ).rejects.toMatchObject({ code: 'BACKUP_INVALID' });

    expect((await catRepo.findById(liveCat.id))?.name).toBe('Intacta');
  });

  it('automatically migrates an older v1 bundle in staging before replacing live v2 data', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const backupService = new BackupService(paths, mutex);

    // Export a v1 bundle
    const now = new Date().toISOString();
    const v1Record: Category = {
      id: randomUUID(),
      name: 'LegacyCat',
      colorHex: '#6366F1',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'synced',
      syncedAt: now,
      deviceId,
      version: 1,
    };
    await writeJsonAtomic(paths.getEntityFilePath('categories'), {
      schemaVersion: 1,
      entity: 'categories',
      appVersion: '1.0.0',
      lastModifiedAt: now,
      checksum: computePayloadChecksum([v1Record]),
      records: [v1Record],
    });
    const bundlePath = path.join(tempDir, 'legacy-v1.ecbackup.json');
    await backupService.exportBackupBundle(bundlePath);

    // Upgrade expected schema to v2
    const CategoryV2Schema = CategorySchema.extend({ priority: z.number().int() });
    const EnvelopeV2Schema = CollectionFileEnvelopeSchema('categories', CategoryV2Schema);
    const registry = new MigrationRegistry().register({
      entity: 'categories',
      fromVersion: 1,
      toVersion: 2,
      description: 'Add priority',
      migratePayload: (raw) =>
        (raw as Array<Record<string, unknown>>).map((r) => ({ ...r, priority: 10 })),
    });
    const migrationService = new MigrationService({
      mutex,
      registry,
      targetVersions: { ...CURRENT_SCHEMA_VERSIONS, categories: 2 },
      envelopeSchemas: { ...ENTITY_ENVELOPE_SCHEMAS, categories: EnvelopeV2Schema },
    });

    await backupService.restoreFromBundle(bundlePath, migrationService, async () => undefined);

    const liveMigrated = JSON.parse(
      await fs.readFile(paths.getEntityFilePath('categories'), 'utf8')
    ) as {
      schemaVersion: number;
      records: Array<{ name: string; priority: number }>;
    };

    expect(liveMigrated.schemaVersion).toBe(2);
    expect(liveMigrated.records[0]).toMatchObject({ name: 'LegacyCat', priority: 10 });
  });
});
