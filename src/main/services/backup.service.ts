import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  APP_VERSION,
  DEFAULT_BACKUP_RETENTION_DAYS,
  ENTITY_FILENAMES,
  ENTITY_NAMES,
} from '@shared/constants/app.constants';
import {
  BackupEntry,
  BackupFileEntry,
  BackupManifest,
  BackupManifestSchema,
  BackupReason,
} from '@shared/schemas';
import { MigrationService } from '@main/migrations/migration.service';
import { computePayloadChecksum, writeJsonAtomic } from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';
import { PersistencePaths } from '@main/persistence/paths';
import {
  buildBackupBundleFromDir,
  pathExists,
  readAndVerifyBackupBundle,
  syncStagingToLiveData,
} from './backup-bundle';

const DAILY_DIR_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function formatTimestampSlug(date: Date): string {
  const iso = date.toISOString().replace(/[:.]/g, '-');
  return `${iso}-${randomUUID().slice(0, 6)}`;
}

export class BackupService {
  private readonly appVersion: string;

  constructor(
    private readonly paths: PersistencePaths,
    private readonly mutex: FileMutex,
    appVersion = APP_VERSION
  ) {
    this.appVersion = appVersion;
  }

  private resolveTargetDir(reason: BackupReason, now: Date): string {
    if (reason === 'daily') {
      return path.join(this.paths.dailyBackupsDir, now.toISOString().slice(0, 10));
    }
    const slug = formatTimestampSlug(now);
    if (reason === 'pre-migration') {
      return path.join(this.paths.preMigrationBackupsDir, slug);
    }
    if (reason === 'pre-restore') {
      return path.join(this.paths.preRestoreBackupsDir, slug);
    }
    return path.join(this.paths.manualBackupsDir, slug);
  }

  async createBackup(reason: BackupReason, now = new Date()): Promise<BackupEntry> {
    return this.mutex.runGlobalExclusive(async () => {
      const targetDir = this.resolveTargetDir(reason, now);
      await fs.mkdir(targetDir, { recursive: true });

      const files: BackupFileEntry[] = [];
      let totalSizeBytes = 0;

      for (const entity of ENTITY_NAMES) {
        const filename = ENTITY_FILENAMES[entity];
        const sourcePath = path.join(this.paths.dataDir, filename);
        if (!(await pathExists(sourcePath))) {
          continue;
        }
        const raw = await fs.readFile(sourcePath, 'utf8');
        const parsed: unknown = JSON.parse(raw);
        await writeJsonAtomic(path.join(targetDir, filename), parsed);

        const stat = await fs.stat(sourcePath);
        files.push({
          filename,
          checksum: computePayloadChecksum(parsed),
          sizeBytes: stat.size,
        });
        totalSizeBytes += stat.size;
      }

      const manifest: BackupManifest = {
        id: randomUUID(),
        reason,
        createdAt: now.toISOString(),
        appVersion: this.appVersion,
        files,
      };
      await writeJsonAtomic(path.join(targetDir, 'manifest.json'), manifest);

      return {
        id: manifest.id,
        reason: manifest.reason,
        createdAt: manifest.createdAt,
        appVersion: manifest.appVersion,
        directoryPath: targetDir,
        fileCount: files.length,
        totalSizeBytes,
      };
    });
  }

  async runDailyBackupIfNeeded(
    retentionDays = DEFAULT_BACKUP_RETENTION_DAYS,
    now = new Date()
  ): Promise<{ created: BackupEntry | null; prunedCount: number }> {
    return this.mutex.runGlobalExclusive(async () => {
      await fs.mkdir(this.paths.dailyBackupsDir, { recursive: true });
      const dateKey = now.toISOString().slice(0, 10);
      const todayManifestPath = path.join(this.paths.dailyBackupsDir, dateKey, 'manifest.json');

      let created: BackupEntry | null = null;
      if (!(await pathExists(todayManifestPath))) {
        created = await this.createBackup('daily', now);
      }

      const entries = await fs.readdir(this.paths.dailyBackupsDir, { withFileTypes: true });
      const dailyDirs = entries
        .filter((e) => e.isDirectory() && DAILY_DIR_REGEX.test(e.name))
        .map((e) => e.name)
        .sort((a, b) => b.localeCompare(a));

      const toDelete = dailyDirs.slice(Math.max(1, retentionDays));
      for (const dirName of toDelete) {
        await fs.rm(path.join(this.paths.dailyBackupsDir, dirName), {
          recursive: true,
          force: true,
        });
      }

      return { created, prunedCount: toDelete.length };
    });
  }

  async listBackups(): Promise<BackupEntry[]> {
    const roots = [
      this.paths.dailyBackupsDir,
      this.paths.manualBackupsDir,
      this.paths.preMigrationBackupsDir,
      this.paths.preRestoreBackupsDir,
    ];
    const results: BackupEntry[] = [];

    for (const root of roots) {
      if (!(await pathExists(root))) {
        continue;
      }
      const entries = await fs.readdir(root, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isDirectory()) {
          continue;
        }
        const dirPath = path.join(root, entry.name);
        const manifestPath = path.join(dirPath, 'manifest.json');
        if (!(await pathExists(manifestPath))) {
          continue;
        }
        try {
          const parsed = BackupManifestSchema.safeParse(
            JSON.parse(await fs.readFile(manifestPath, 'utf8'))
          );
          if (!parsed.success) {
            continue;
          }
          const m = parsed.data;
          results.push({
            id: m.id,
            reason: m.reason,
            createdAt: m.createdAt,
            appVersion: m.appVersion,
            directoryPath: dirPath,
            fileCount: m.files.length,
            totalSizeBytes: m.files.reduce((acc, f) => acc + f.sizeBytes, 0),
          });
        } catch {
          continue;
        }
      }
    }

    return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async exportBackupBundle(
    destinationPath: string
  ): Promise<{ exportedPath: string; fileCount: number }> {
    return this.mutex.runGlobalExclusive(async () => {
      const bundle = await buildBackupBundleFromDir(this.paths.dataDir, this.appVersion);
      await writeJsonAtomic(destinationPath, bundle);
      return { exportedPath: destinationPath, fileCount: bundle.manifest.files.length };
    });
  }

  async restoreFromBundle(
    bundlePath: string,
    migrationService: MigrationService,
    onReloadAll: () => Promise<void>
  ): Promise<{ restored: true; backupCreatedPath: string }> {
    const bundle = await readAndVerifyBackupBundle(bundlePath);

    return this.mutex.runGlobalExclusive(async () => {
      const stagingDir = path.join(this.paths.rootDir, `.restore-staging-${randomUUID()}`);
      try {
        await fs.mkdir(stagingDir, { recursive: true });
        for (const entry of bundle.manifest.files) {
          await writeJsonAtomic(
            path.join(stagingDir, entry.filename),
            bundle.files[entry.filename]
          );
        }

        await migrationService.runMigrationsForDirectory(stagingDir, { skipPreBackup: true });
        const preRestoreBackup = await this.createBackup('pre-restore');
        await syncStagingToLiveData(stagingDir, this.paths.dataDir);
        await onReloadAll();

        return { restored: true, backupCreatedPath: preRestoreBackup.directoryPath };
      } finally {
        await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => undefined);
      }
    });
  }
}
