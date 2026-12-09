import * as path from 'node:path';
import { BrowserWindow, app } from 'electron';
import { APP_NAME, DEFAULT_BACKUP_RETENTION_DAYS } from '@shared/constants/app.constants';
import { MigrationService } from '@main/migrations/migration.service';
import { FileMutex } from '@main/persistence/file-mutex';
import {
  ensurePersistenceDirectories,
  resolveElectronUserDataPaths,
} from '@main/persistence/paths';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { BackupService } from '@main/services/backup.service';

let mainWindow: BrowserWindow | null = null;

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 680,
    title: APP_NAME,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  const rendererUrl = process.env['ELECTRON_RENDERER_URL'];
  if (rendererUrl) {
    void win.loadURL(rendererUrl);
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return win;
}

async function bootstrapPersistence(): Promise<void> {
  const paths = await resolveElectronUserDataPaths();
  await ensurePersistenceDirectories(paths);

  const mutex = new FileMutex();
  const txCoordinator = new TransactionCoordinator(paths, mutex);
  await txCoordinator.recoverPendingTransaction();

  const backupService = new BackupService(paths, mutex);
  const migrationService = new MigrationService({
    mutex,
    createPreMigrationBackup: (reason) => backupService.createBackup(reason),
  });

  await migrationService.runMigrationsForDirectory(paths.dataDir);
  await backupService.runDailyBackupIfNeeded(DEFAULT_BACKUP_RETENTION_DAYS);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.setName(APP_NAME);

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  void app.whenReady().then(async () => {
    await bootstrapPersistence();
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
