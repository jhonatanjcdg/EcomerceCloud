import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ENTITY_FILENAMES, ENTITY_NAMES } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import {
  BackupBundle,
  BackupBundleSchema,
  BackupFileEntry,
} from '@shared/schemas';
import { computePayloadChecksum, writeJsonAtomic } from '@main/persistence/atomic-file';

const KNOWN_FILENAMES = new Set<string>(Object.values(ENTITY_FILENAMES));

export async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function buildBackupBundleFromDir(
  dataDir: string,
  appVersion: string
): Promise<BackupBundle> {
  const filesRecord: Record<string, unknown> = {};
  const manifestFiles: BackupFileEntry[] = [];

  for (const entity of ENTITY_NAMES) {
    const filename = ENTITY_FILENAMES[entity];
    const sourcePath = path.join(dataDir, filename);
    if (!(await pathExists(sourcePath))) {
      continue;
    }
    const raw = await fs.readFile(sourcePath, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    const stat = await fs.stat(sourcePath);

    filesRecord[filename] = parsed;
    manifestFiles.push({
      filename,
      checksum: computePayloadChecksum(parsed),
      sizeBytes: stat.size,
    });
  }

  return {
    manifest: {
      id: randomUUID(),
      reason: 'manual',
      createdAt: new Date().toISOString(),
      appVersion,
      files: manifestFiles,
    },
    files: filesRecord,
  };
}

export async function readAndVerifyBackupBundle(bundlePath: string): Promise<BackupBundle> {
  let rawBundle: unknown;
  try {
    const text = await fs.readFile(bundlePath, 'utf8');
    rawBundle = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Archivo ilegible';
    throw new AppDomainError(
      ERROR_CODES.BACKUP_INVALID,
      `No se pudo leer el archivo de respaldo: ${detail}`
    );
  }

  const parsedBundle = BackupBundleSchema.safeParse(rawBundle);
  if (!parsedBundle.success) {
    throw new AppDomainError(
      ERROR_CODES.BACKUP_INVALID,
      'El archivo de respaldo no tiene una estructura válida.'
    );
  }

  const bundle = parsedBundle.data;
  const manifestFilenames = new Set(bundle.manifest.files.map((f) => f.filename));

  for (const key of Object.keys(bundle.files)) {
    if (!KNOWN_FILENAMES.has(key) || !manifestFilenames.has(key)) {
      throw new AppDomainError(
        ERROR_CODES.BACKUP_INVALID,
        `El respaldo contiene un archivo no autorizado o no listado: ${key}.`
      );
    }
  }

  for (const entry of bundle.manifest.files) {
    if (!KNOWN_FILENAMES.has(entry.filename) || !(entry.filename in bundle.files)) {
      throw new AppDomainError(
        ERROR_CODES.BACKUP_INVALID,
        `Falta el archivo ${entry.filename} declarado en el manifiesto.`
      );
    }
    const actualChecksum = computePayloadChecksum(bundle.files[entry.filename]);
    if (actualChecksum !== entry.checksum) {
      throw new AppDomainError(
        ERROR_CODES.BACKUP_INVALID,
        `El archivo ${entry.filename} del respaldo está alterado o corrupto (checksum inválido).`
      );
    }
  }

  return bundle;
}

export async function syncStagingToLiveData(
  stagingDir: string,
  dataDir: string
): Promise<void> {
  for (const entity of ENTITY_NAMES) {
    const filename = ENTITY_FILENAMES[entity];
    const stagedFile = path.join(stagingDir, filename);
    const liveFile = path.join(dataDir, filename);

    if (await pathExists(stagedFile)) {
      const raw = await fs.readFile(stagedFile, 'utf8');
      const parsed: unknown = JSON.parse(raw);
      await writeJsonAtomic(liveFile, parsed);
    } else if (await pathExists(liveFile)) {
      await fs.rm(liveFile, { force: true });
      await fs.rm(`${liveFile}.bak`, { force: true }).catch(() => undefined);
    }
  }
}
