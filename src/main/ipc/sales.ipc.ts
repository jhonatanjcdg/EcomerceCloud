import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  CreateSaleDtoSchema,
  ReprintTicketDtoSchema,
  SaleByIdDtoSchema,
  SalesListQueryDtoSchema,
  VoidSaleDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerSalesIpc(container: AppContainer): void {
  const { saleService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.SALES_CREATE,
    CreateSaleDtoSchema,
    'pos:sell',
    sessionService,
    (dto) => saleService.create(dto, sessionService.requireUser())
  );

  registerIpcHandler(
    IPC_CHANNELS.SALES_LIST,
    SalesListQueryDtoSchema,
    'pos:sell',
    sessionService,
    (dto) => saleService.list(dto, sessionService.requireUser())
  );

  registerIpcHandler(
    IPC_CHANNELS.SALES_GET_BY_ID,
    SaleByIdDtoSchema,
    'pos:sell',
    sessionService,
    (dto) => saleService.getById(dto.id)
  );

  registerIpcHandler(
    IPC_CHANNELS.SALES_VOID,
    VoidSaleDtoSchema,
    'sales:void',
    sessionService,
    (dto) => saleService.voidSale(dto, sessionService.requireUser())
  );

  registerIpcHandler(
    IPC_CHANNELS.SALES_REPRINT_TICKET,
    ReprintTicketDtoSchema,
    'pos:reprint',
    sessionService,
    (dto) => saleService.reprintTicket(dto.saleId, sessionService.requireUser())
  );
}
