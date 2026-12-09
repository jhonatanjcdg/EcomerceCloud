import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  CreateUserDtoSchema,
  UpdateUserDtoSchema,
  UsersListQueryDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerUsersIpc(container: AppContainer): void {
  const { userService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.USERS_LIST,
    UsersListQueryDtoSchema,
    'users:manage',
    sessionService,
    (dto) => userService.list(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.USERS_CREATE,
    CreateUserDtoSchema,
    'users:manage',
    sessionService,
    (dto) => userService.create(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.USERS_UPDATE,
    UpdateUserDtoSchema,
    'users:manage',
    sessionService,
    (dto) => userService.update(dto)
  );
}
