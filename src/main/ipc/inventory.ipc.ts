import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import { AdjustStockDtoSchema, InventoryListMovementsDtoSchema } from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerInventoryIpc(container: AppContainer): void {
  const { inventoryService, productService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.INVENTORY_LIST_MOVEMENTS,
    InventoryListMovementsDtoSchema,
    'inventory:read_kardex',
    sessionService,
    (dto) => inventoryService.listMovements(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.INVENTORY_ADJUST_STOCK,
    AdjustStockDtoSchema,
    'inventory:adjust',
    sessionService,
    (dto) => inventoryService.adjustStock(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.INVENTORY_LOW_STOCK_ALERTS,
    null,
    'catalog:read',
    sessionService,
    () => productService.lowStockAlerts()
  );
}
