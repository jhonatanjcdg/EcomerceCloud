import { ipcMain } from 'electron';
import { z } from 'zod';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { IpcChannelMap, IpcResult, ok, toIpcFailure } from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { SessionService } from '@main/services/session.service';
import { AccessPolicy, authorizeIpcAccess } from './authorize';

export function registerIpcHandler<K extends keyof IpcChannelMap>(
  channel: K,
  schema: z.ZodType<IpcChannelMap[K]['req'], z.ZodTypeDef, unknown> | null,
  policy: AccessPolicy,
  sessionService: SessionService,
  handler: (input: IpcChannelMap[K]['req']) => Promise<IpcChannelMap[K]['res']> | IpcChannelMap[K]['res']
): void {
  ipcMain.removeHandler(channel);
  ipcMain.handle(channel, async (_event, rawPayload: unknown): Promise<IpcResult<IpcChannelMap[K]['res']>> => {
    try {
      authorizeIpcAccess(sessionService, policy);

      let parsedInput: IpcChannelMap[K]['req'];
      if (schema) {
        const parsed = schema.safeParse(rawPayload);
        if (!parsed.success) {
          const msg = parsed.error.issues
            .map((i) => `${i.path.join('.') || 'input'}: ${i.message}`)
            .join('; ');
          throw new AppDomainError(
            ERROR_CODES.VALIDATION_ERROR,
            `Datos de entrada inválidos: ${msg}`
          );
        }
        parsedInput = parsed.data;
      } else {
        parsedInput = undefined as IpcChannelMap[K]['req'];
      }

      const data = await handler(parsedInput);
      return ok(data);
    } catch (error) {
      return toIpcFailure(error);
    }
  });
}
