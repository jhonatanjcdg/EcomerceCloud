import { AppErrorCode, ERROR_CODES } from '@shared/constants/error-codes';

export interface AppError {
  code: AppErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: AppError };

export class AppDomainError extends Error {
  public readonly code: AppErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: AppErrorCode,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'AppDomainError';
    this.code = code;
    this.details = details;
  }

  toAppError(): AppError {
    return this.details
      ? { code: this.code, message: this.message, details: this.details }
      : { code: this.code, message: this.message };
  }
}

export function ok<T>(data: T): IpcResult<T> {
  return { ok: true, data };
}

export function fail(
  code: AppErrorCode,
  message: string,
  details?: Record<string, unknown>
): IpcResult<never> {
  return {
    ok: false,
    error: details ? { code, message, details } : { code, message },
  };
}

export function toIpcFailure(error: unknown): IpcResult<never> {
  if (error instanceof AppDomainError) {
    return fail(error.code, error.message, error.details);
  }
  if (error instanceof Error) {
    return fail(ERROR_CODES.INTERNAL_ERROR, error.message);
  }
  return fail(ERROR_CODES.INTERNAL_ERROR, 'Error interno inesperado.');
}
