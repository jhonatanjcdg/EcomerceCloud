import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  CustomersListQueryDtoSchema,
  ListCustomerPaymentsDtoSchema,
  RecordCustomerPaymentDtoSchema,
  UpsertCustomerDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerCustomersIpc(container: AppContainer): void {
  const { customerService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.CUSTOMERS_LIST,
    CustomersListQueryDtoSchema,
    'customers:read',
    sessionService,
    (dto) => customerService.list(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.CUSTOMERS_UPSERT,
    UpsertCustomerDtoSchema,
    'customers:write',
    sessionService,
    (dto) => customerService.upsert(dto, sessionService.requireUser().role)
  );

  registerIpcHandler(
    IPC_CHANNELS.CUSTOMERS_RECORD_PAYMENT,
    RecordCustomerPaymentDtoSchema,
    'customers:record_payment',
    sessionService,
    (dto) => customerService.recordPayment(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.CUSTOMERS_LIST_PAYMENTS,
    ListCustomerPaymentsDtoSchema,
    'customers:read',
    sessionService,
    (dto) => customerService.listPayments(dto)
  );
}
