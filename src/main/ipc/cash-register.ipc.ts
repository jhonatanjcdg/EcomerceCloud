import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  AddCashMovementDtoSchema,
  CashHistoryQueryDtoSchema,
  CloseCashRegisterDtoSchema,
  OpenCashRegisterDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerCashRegisterIpc(container: AppContainer): void {
  const { cashRegisterService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.CASH_GET_CURRENT,
    null,
    'cash:operate',
    sessionService,
    () => cashRegisterService.getCurrent()
  );

  registerIpcHandler(
    IPC_CHANNELS.CASH_OPEN,
    OpenCashRegisterDtoSchema,
    'cash:operate',
    sessionService,
    (dto) => cashRegisterService.open(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.CASH_ADD_MOVEMENT,
    AddCashMovementDtoSchema,
    'cash:operate',
    sessionService,
    (dto) => cashRegisterService.addMovement(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.CASH_CLOSE,
    CloseCashRegisterDtoSchema,
    'cash:operate',
    sessionService,
    (dto) => cashRegisterService.close(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.CASH_LIST_HISTORY,
    CashHistoryQueryDtoSchema,
    'cash:view_history',
    sessionService,
    (dto) => cashRegisterService.listHistory(dto)
  );
}
