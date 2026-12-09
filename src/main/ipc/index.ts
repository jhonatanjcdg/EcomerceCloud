import { AppContainer } from '@main/container';
import { registerAuthIpc } from './auth.ipc';
import { registerCatalogIpc } from './catalog.ipc';
import { registerInventoryIpc } from './inventory.ipc';
import { registerSystemIpc } from './system.ipc';
import { registerUsersIpc } from './users.ipc';

export function registerAllIpcHandlers(container: AppContainer): void {
  registerAuthIpc(container);
  registerUsersIpc(container);
  registerCatalogIpc(container);
  registerInventoryIpc(container);
  registerSystemIpc(container);
}
