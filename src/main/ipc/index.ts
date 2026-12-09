import { AppContainer } from '@main/container';
import { registerAuthIpc } from './auth.ipc';
import { registerCashRegisterIpc } from './cash-register.ipc';
import { registerCatalogIpc } from './catalog.ipc';
import { registerCustomersIpc } from './customers.ipc';
import { registerInventoryIpc } from './inventory.ipc';
import { registerSystemIpc } from './system.ipc';
import { registerUsersIpc } from './users.ipc';

export function registerAllIpcHandlers(container: AppContainer): void {
  registerAuthIpc(container);
  registerUsersIpc(container);
  registerCatalogIpc(container);
  registerInventoryIpc(container);
  registerCashRegisterIpc(container);
  registerCustomersIpc(container);
  registerSystemIpc(container);
}
