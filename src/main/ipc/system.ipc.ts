import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import { AppContainer } from '@main/container';
import { toPublicStoreConfig } from '@main/services/config.mapper';
import { registerIpcHandler } from './register-handlers';

export function registerSystemIpc(container: AppContainer): void {
  const { configRepo, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.CONFIG_GET,
    null,
    'authenticated',
    sessionService,
    async () => toPublicStoreConfig(await configRepo.get())
  );
}
