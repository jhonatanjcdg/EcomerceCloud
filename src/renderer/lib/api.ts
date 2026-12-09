import { IpcResult, PreloadApi } from '@shared/contracts';
import { toast } from '@renderer/stores/toast.store';

export interface CallApiOptions {
  silentError?: boolean;
  errorTitle?: string;
}

export async function callApi<T>(
  invoker: () => Promise<IpcResult<T>>,
  options?: CallApiOptions
): Promise<T | null> {
  try {
    const result = await invoker();
    if (!result.ok) {
      if (!options?.silentError) {
        toast.error(options?.errorTitle ?? 'Error de operación', result.error.message);
      }
      return null;
    }
    return result.data;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error de comunicación con el sistema.';
    if (!options?.silentError) {
      toast.error(options?.errorTitle ?? 'Error inesperado', message);
    }
    return null;
  }
}

export function getApi(): PreloadApi {
  return window.api;
}
