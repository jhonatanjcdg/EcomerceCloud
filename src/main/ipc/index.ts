import { AppContainer } from '@main/container';
import { registerAuthIpc } from './auth.ipc';
import { registerCashRegisterIpc } from './cash-register.ipc';
import { registerCatalogIpc } from './catalog.ipc';
import { registerCustomersIpc } from './customers.ipc';
import { registerInventoryIpc } from './inventory.ipc';
import { registerReportsIpc } from './reports.ipc';
import { registerSalesIpc } from './sales.ipc';
import { registerSystemIpc } from './system.ipc';
import { registerUsersIpc } from './users.ipc';

export function registerAllIpcHandlers(container: AppContainer): void {
  registerAuthIpc(container);
  registerUsersIpc(container);
  registerCatalogIpc(container);
  registerInventoryIpc(container);
  registerSalesIpc(container);
  registerCashRegisterIpc(container);
  registerCustomersIpc(container);
  registerReportsIpc(container);
  registerSystemIpc(container);
}
