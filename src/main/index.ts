import { BrowserWindow, app } from 'electron';
import { APP_NAME } from '@shared/constants/app.constants';
import { createAppContainer } from './container';
import { registerAllIpcHandlers } from './ipc';
import { configureSessionSecurity, createMainWindow } from './window';

let mainWindow: BrowserWindow | null = null;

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
    configureSessionSecurity();
    const container = await createAppContainer();
    registerAllIpcHandlers(container);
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
