import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { z } from 'zod';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';

const RETRYABLE_RENAME_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES']);
const MAX_RENAME_ATTEMPTS = 5;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrnoCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function renameWithRetry(srcPath: string, destPath: string): Promise<void> {
  let attempt = 0;
  let delayMs = 20;

  while (true) {
    attempt += 1;
    try {
      await fs.rename(srcPath, destPath);
      return;
    } catch (error) {
      const code = getErrnoCode(error);
      if (code && RETRYABLE_RENAME_ERRORS.has(code) && attempt < MAX_RENAME_ATTEMPTS) {
        await sleep(delayMs);
        delayMs *= 2;
        continue;
      }
      throw error;
    }
  }
}

export function computePayloadChecksum(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');
}

export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });

  const tmpPath = `${filePath}.${randomUUID()}.tmp`;
  const bakPath = `${filePath}.bak`;
  const serialized = JSON.stringify(data, null, 2);

  try {
    const handle = await fs.open(tmpPath, 'wx');
    try {
      await handle.writeFile(serialized, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }

    if (await fileExists(filePath)) {
      await fs.copyFile(filePath, bakPath);
    }

    await renameWithRetry(tmpPath, filePath);
  } catch (error) {
    await fs.rm(tmpPath, { force: true }).catch(() => undefined);
    if (error instanceof AppDomainError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : 'Error desconocido de E/S';
    throw new AppDomainError(
      ERROR_CODES.PERSISTENCE_ERROR,
      `No se pudo guardar de forma atómica el archivo ${path.basename(filePath)}: ${detail}`
    );
  }
}

export type ReadWithFallbackResult<T> =
  | { status: 'missing' }
  | { status: 'ok'; data: T }
  | { status: 'recovered_from_backup'; data: T };

async function tryReadAndValidate<T>(
  filePath: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  verifyChecksum?: (parsed: T) => boolean
): Promise<{ valid: true; data: T } | { valid: false; reason: string }> {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const json: unknown = JSON.parse(raw);
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      return { valid: false, reason: parsed.error.issues.map((i) => i.message).join('; ') };
    }
    if (verifyChecksum && !verifyChecksum(parsed.data)) {
      return { valid: false, reason: 'El checksum SHA-256 no coincide.' };
    }
    return { valid: true, data: parsed.data };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Error de lectura';
    return { valid: false, reason: msg };
  }
}

export async function readJsonWithFallback<T>(
  filePath: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  verifyChecksum?: (parsed: T) => boolean
): Promise<ReadWithFallbackResult<T>> {
  const bakPath = `${filePath}.bak`;
  const mainExists = await fileExists(filePath);
  const bakExists = await fileExists(bakPath);

  if (!mainExists && !bakExists) {
    return { status: 'missing' };
  }

  let primaryError = 'Archivo principal inexistente';
  if (mainExists) {
    const primary = await tryReadAndValidate(filePath, schema, verifyChecksum);
    if (primary.valid) {
      return { status: 'ok', data: primary.data };
    }
    primaryError = primary.reason;
  }

  if (bakExists) {
    const backup = await tryReadAndValidate(bakPath, schema, verifyChecksum);
    if (backup.valid) {
      await writeJsonAtomic(filePath, backup.data);
      return { status: 'recovered_from_backup', data: backup.data };
    }
  }

  throw new AppDomainError(
    ERROR_CODES.PERSISTENCE_ERROR,
    `El archivo ${path.basename(filePath)} está corrupto y no tiene respaldo .bak válido (${primaryError}).`
  );
}

export async function cleanupStaleTempFiles(dir: string): Promise<number> {
  if (!(await fileExists(dir))) {
    return 0;
  }
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let removed = 0;

  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith('.tmp')) {
      await fs.rm(path.join(dir, entry.name), { force: true });
      removed += 1;
    }
  }
  return removed;
}
