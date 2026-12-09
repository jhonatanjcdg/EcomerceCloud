import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { z } from 'zod';
import { ENTITY_NAMES, EntityName } from '@shared/constants/app.constants';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { IsoDateTimeSchema, UuidSchema } from '@shared/schemas';
import {
  cleanupStaleTempFiles,
  readJsonWithFallback,
  writeJsonAtomic,
} from './atomic-file';
import { FileMutex } from './file-mutex';
import { PersistencePaths } from './paths';

const EntityNameSchema = z.enum(ENTITY_NAMES);

const TxOperationSchema = z.object({
  entity: EntityNameSchema,
  filePath: z.string().min(1),
  beforeEnvelope: z.unknown().nullable(),
  afterEnvelope: z.unknown(),
});

export type TxOperation = z.infer<typeof TxOperationSchema>;

const TxJournalSchema = z.object({
  txId: UuidSchema,
  createdAt: IsoDateTimeSchema,
  status: z.enum(['prepared', 'committing']),
  operations: z.array(TxOperationSchema),
});

export type TxJournal = z.infer<typeof TxJournalSchema>;

export interface TxRecoveryReport {
  recoveredTxId: string | null;
  action: 'none' | 'committed' | 'discarded_prepared';
  cleanedTempFiles: number;
}

export class TransactionCoordinator {
  constructor(
    private readonly paths: PersistencePaths,
    private readonly mutex: FileMutex
  ) {}

  async runAtomicBatch(
    operations: readonly TxOperation[],
    onReload: () => Promise<void>
  ): Promise<void> {
    if (operations.length === 0) {
      return;
    }

    await this.mutex.runGlobalExclusive(async () => {
      const journal: TxJournal = {
        txId: randomUUID(),
        createdAt: new Date().toISOString(),
        status: 'committing',
        operations: [...operations],
      };

      await writeJsonAtomic(this.paths.txJournalPath, journal);

      const appliedOps: TxOperation[] = [];
      try {
        for (const op of operations) {
          await writeJsonAtomic(op.filePath, op.afterEnvelope);
          appliedOps.push(op);
        }
        await fs.rm(this.paths.txJournalPath, { force: true });
        await onReload();
      } catch (error) {
        // Attempt best-effort rollback of already written files
        for (const applied of [...appliedOps].reverse()) {
          if (applied.beforeEnvelope !== null) {
            await writeJsonAtomic(applied.filePath, applied.beforeEnvelope).catch(() => undefined);
          } else {
            await fs.rm(applied.filePath, { force: true }).catch(() => undefined);
          }
        }
        await fs.rm(this.paths.txJournalPath, { force: true }).catch(() => undefined);
        await onReload().catch(() => undefined);

        if (error instanceof AppDomainError) {
          throw error;
        }
        const detail = error instanceof Error ? error.message : 'Error desconocido';
        throw new AppDomainError(
          ERROR_CODES.PERSISTENCE_ERROR,
          `Error durante la transacción multi-archivo (${detail}). Se revirtieron los cambios.`
        );
      }
    });
  }

  async recoverPendingTransaction(): Promise<TxRecoveryReport> {
    return this.mutex.runGlobalExclusive(async () => {
      const cleanedTempFiles = await cleanupStaleTempFiles(this.paths.dataDir);
      const journalRead = await readJsonWithFallback(
        this.paths.txJournalPath,
        TxJournalSchema
      );

      if (journalRead.status === 'missing') {
        return {
          recoveredTxId: null,
          action: 'none',
          cleanedTempFiles,
        };
      }

      const journal = journalRead.data;
      if (journal.status === 'prepared') {
        await fs.rm(this.paths.txJournalPath, { force: true });
        return {
          recoveredTxId: journal.txId,
          action: 'discarded_prepared',
          cleanedTempFiles,
        };
      }

      for (const op of journal.operations) {
        await writeJsonAtomic(op.filePath, op.afterEnvelope);
      }
      await fs.rm(this.paths.txJournalPath, { force: true });

      return {
        recoveredTxId: journal.txId,
        action: 'committed',
        cleanedTempFiles,
      };
    });
  }

  public static createOperation(
    entity: EntityName,
    filePath: string,
    beforeEnvelope: unknown | null,
    afterEnvelope: unknown
  ): TxOperation {
    return { entity, filePath, beforeEnvelope, afterEnvelope };
  }
}
