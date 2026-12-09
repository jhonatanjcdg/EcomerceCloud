import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import { TestPrintDtoSchema } from '@shared/contracts';
import { AppContainer } from '@main/container';
import { toPublicStoreConfig } from '@main/services/config.mapper';
import { registerIpcHandler } from './register-handlers';

export function registerSystemIpc(container: AppContainer): void {
  const { configRepo, printService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.CONFIG_GET,
    null,
    'authenticated',
    sessionService,
    async () => toPublicStoreConfig(await configRepo.get())
  );

  registerIpcHandler(
    IPC_CHANNELS.PRINTER_LIST_DEVICES,
    null,
    'config:manage',
    sessionService,
    () => printService.listPrinters()
  );

  registerIpcHandler(
    IPC_CHANNELS.PRINTER_TEST_TICKET,
    TestPrintDtoSchema,
    'config:manage',
    sessionService,
    async (dto) => {
      const config = await configRepo.get();
      const printed = await printService.printTestTicket(
        config.storeName,
        dto.deviceName ?? config.printer.deviceName,
        dto.paperWidthMm
      );
      return { printed };
    }
  );
}
