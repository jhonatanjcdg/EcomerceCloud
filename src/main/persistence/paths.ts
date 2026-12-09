import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { ENTITY_FILENAMES, EntityName } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';

export interface PersistencePaths {
  rootDir: string;
  dataDir: string;
  backupsDir: string;
  dailyBackupsDir: string;
  preMigrationBackupsDir: string;
  preRestoreBackupsDir: string;
  manualBackupsDir: string;
  logsDir: string;
  txJournalPath: string;
  getEntityFilePath: (entity: EntityName) => string;
}

function isSubPath(candidate: string, parent: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(candidate));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

export function createPersistencePaths(baseUserDataDir: string): PersistencePaths {
  const trimmed = baseUserDataDir.trim();
  if (trimmed.length === 0) {
    throw new AppDomainError(
      ERROR_CODES.PERSISTENCE_ERROR,
      'La ruta base de userData no puede estar vacía.'
    );
  }

  const rootDir = path.resolve(trimmed);

  // Guard against ever storing mutable business data inside installation resources or main bundle dir
  const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (resourcesPath && isSubPath(rootDir, resourcesPath)) {
    throw new AppDomainError(
      ERROR_CODES.PERSISTENCE_ERROR,
      'PROHIBIDO almacenar datos dentro de la carpeta de instalación (resources).'
    );
  }
  if (typeof __dirname === 'string' && isSubPath(rootDir, __dirname)) {
    throw new AppDomainError(
      ERROR_CODES.PERSISTENCE_ERROR,
      'PROHIBIDO almacenar datos dentro de __dirname.'
    );
  }

  const dataDir = path.join(rootDir, 'data');
  const backupsDir = path.join(rootDir, 'backups');

  return {
    rootDir,
    dataDir,
    backupsDir,
    dailyBackupsDir: path.join(backupsDir, 'daily'),
    preMigrationBackupsDir: path.join(backupsDir, 'pre-migration'),
    preRestoreBackupsDir: path.join(backupsDir, 'pre-restore'),
    manualBackupsDir: path.join(backupsDir, 'manual'),
    logsDir: path.join(rootDir, 'logs'),
    txJournalPath: path.join(dataDir, '.tx-journal.json'),
    getEntityFilePath: (entity: EntityName): string =>
      path.join(dataDir, ENTITY_FILENAMES[entity]),
  };
}

export async function resolveElectronUserDataPaths(): Promise<PersistencePaths> {
  const { app } = await import('electron');
  const userDataDir = app.getPath('userData');
  const appPath = app.getAppPath();
  const paths = createPersistencePaths(userDataDir);

  if (app.isPackaged && isSubPath(paths.rootDir, appPath)) {
    throw new AppDomainError(
      ERROR_CODES.PERSISTENCE_ERROR,
      'userData no puede ubicarse dentro del paquete de la aplicación.'
    );
  }
  return paths;
}

export async function ensurePersistenceDirectories(paths: PersistencePaths): Promise<void> {
  await Promise.all([
    fs.mkdir(paths.dataDir, { recursive: true }),
    fs.mkdir(paths.dailyBackupsDir, { recursive: true }),
    fs.mkdir(paths.preMigrationBackupsDir, { recursive: true }),
    fs.mkdir(paths.preRestoreBackupsDir, { recursive: true }),
    fs.mkdir(paths.manualBackupsDir, { recursive: true }),
    fs.mkdir(paths.logsDir, { recursive: true }),
  ]);
}
