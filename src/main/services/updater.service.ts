import { BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { IPC_EVENT_CHANNELS } from '@shared/constants/ipc-channels';
import { UpdaterStatusEvent } from '@shared/contracts';

export class UpdaterService {
  private initialized = false;

  private emit(event: UpdaterStatusEvent): void {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed()) {
        win.webContents.send(IPC_EVENT_CHANNELS.UPDATER_STATUS, event);
      }
    }
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => this.emit({ state: 'checking' }));
    autoUpdater.on('update-available', (info) =>
      this.emit({ state: 'available', version: info.version })
    );
    autoUpdater.on('update-not-available', () => this.emit({ state: 'not-available' }));
    autoUpdater.on('download-progress', (progress) =>
      this.emit({ state: 'downloading', percent: Math.round(progress.percent) })
    );
    autoUpdater.on('update-downloaded', (info) =>
      this.emit({ state: 'downloaded', version: info.version })
    );
    autoUpdater.on('error', (err) =>
      this.emit({ state: 'error', message: err.message })
    );
  }

  async checkForUpdates(): Promise<{ status: string }> {
    this.init();
    const res = await autoUpdater.checkForUpdates();
    return { status: res?.updateInfo.version ? `v${res.updateInfo.version}` : 'checked' };
  }

  installAndRestart(): void {
    autoUpdater.quitAndInstall();
  }
}
