import { AppContainer } from '@main/container';
import { registerAuthIpc } from './auth.ipc';
import { registerSystemIpc } from './system.ipc';
import { registerUsersIpc } from './users.ipc';

export function registerAllIpcHandlers(container: AppContainer): void {
  registerAuthIpc(container);
  registerUsersIpc(container);
  registerSystemIpc(container);
}
