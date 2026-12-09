import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  InitialSetupDtoSchema,
  LoginPasswordDtoSchema,
  LoginPinDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerAuthIpc(container: AppContainer): void {
  const { authService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.AUTH_GET_BOOTSTRAP_STATUS,
    null,
    'public',
    sessionService,
    () => authService.getBootstrapStatus()
  );

  registerIpcHandler(
    IPC_CHANNELS.AUTH_INITIAL_SETUP,
    InitialSetupDtoSchema,
    'public',
    sessionService,
    (dto) => authService.initialSetup(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.AUTH_LOGIN_PASSWORD,
    LoginPasswordDtoSchema,
    'public',
    sessionService,
    (dto) => authService.loginPassword(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.AUTH_LOGIN_PIN,
    LoginPinDtoSchema,
    'public',
    sessionService,
    (dto) => authService.loginPin(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.AUTH_LOGOUT,
    null,
    'authenticated',
    sessionService,
    () => authService.logout()
  );
}
