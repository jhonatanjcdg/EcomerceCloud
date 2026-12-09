import { z } from 'zod';
import { APP_VERSION, EntityName } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import {
  CollectionFileEnvelope,
  CollectionFileEnvelopeSchema,
  SingletonFileEnvelope,
  SingletonFileEnvelopeSchema,
} from '@shared/schemas';
import { computePayloadChecksum } from './atomic-file';

export type AnyInputZodType<T> = z.ZodType<T, z.ZodTypeDef, unknown>;

export function formatZodError(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function createCollectionEnvelopeSchema<T>(
  entity: EntityName,
  recordSchema: AnyInputZodType<T>
): AnyInputZodType<CollectionFileEnvelope<T>> {
  return CollectionFileEnvelopeSchema(
    entity,
    recordSchema
  ) as unknown as AnyInputZodType<CollectionFileEnvelope<T>>;
}

export function createSingletonEnvelopeSchema<T>(
  entity: EntityName,
  dataSchema: AnyInputZodType<T>
): AnyInputZodType<SingletonFileEnvelope<T>> {
  return SingletonFileEnvelopeSchema(
    entity,
    dataSchema
  ) as unknown as AnyInputZodType<SingletonFileEnvelope<T>>;
}

export function buildValidatedCollectionEnvelope<T>(
  entity: EntityName,
  schemaVersion: number,
  recordSchema: AnyInputZodType<T>,
  envelopeSchema: AnyInputZodType<CollectionFileEnvelope<T>>,
  records: readonly T[],
  appVersion = APP_VERSION
): CollectionFileEnvelope<T> {
  const validated: T[] = [];
  for (const record of records) {
    const parsed = recordSchema.safeParse(record);
    if (!parsed.success) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `Registro inválido en ${entity}: ${formatZodError(parsed.error)}`
      );
    }
    validated.push(parsed.data);
  }

  const envelope: CollectionFileEnvelope<T> = {
    schemaVersion,
    entity,
    appVersion,
    lastModifiedAt: new Date().toISOString(),
    checksum: computePayloadChecksum(validated),
    records: validated,
  };

  const parsedEnv = envelopeSchema.safeParse(envelope);
  if (!parsedEnv.success) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      `Sobre JSON inválido para ${entity}.`
    );
  }
  return parsedEnv.data;
}

export function buildValidatedSingletonEnvelope<T>(
  entity: EntityName,
  schemaVersion: number,
  dataSchema: AnyInputZodType<T>,
  envelopeSchema: AnyInputZodType<SingletonFileEnvelope<T>>,
  data: T,
  appVersion = APP_VERSION
): SingletonFileEnvelope<T> {
  const parsedData = dataSchema.safeParse(data);
  if (!parsedData.success) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      `Datos inválidos en ${entity}: ${formatZodError(parsedData.error)}`
    );
  }

  const envelope: SingletonFileEnvelope<T> = {
    schemaVersion,
    entity,
    appVersion,
    lastModifiedAt: new Date().toISOString(),
    checksum: computePayloadChecksum(parsedData.data),
    data: parsedData.data,
  };

  const parsedEnv = envelopeSchema.safeParse(envelope);
  if (!parsedEnv.success) {
    throw new AppDomainError(
      ERROR_CODES.VALIDATION_ERROR,
      `Sobre JSON inválido para ${entity}.`
    );
  }
  return parsedEnv.data;
}
