import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import {
  Category,
  CategorySchema,
  Product,
  ProductSchema,
} from '@shared/schemas';
import { writeJsonAtomic } from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';

describe('TransactionCoordinator', () => {
  let tempDir: string;
  const deviceId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-tx-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('commits multiple collections atomically and removes tx journal', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const catRepo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });
    const prodRepo = new LocalJsonRepository<Product>({
      entity: 'products',
      filePath: paths.getEntityFilePath('products'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.products,
      recordSchema: ProductSchema,
      mutex,
    });
    const tx = new TransactionCoordinator(paths, mutex);

    const now = new Date().toISOString();
    const category: Category = {
      id: randomUUID(),
      name: 'Abarrotes',
      colorHex: '#16A34A',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };
    const product: Product = {
      id: randomUUID(),
      sku: 'ARR-001',
      barcode: '7701234567890',
      name: 'Arroz 1kg',
      description: '',
      categoryId: category.id,
      unitOfMeasure: 'unit',
      allowFractionalQty: false,
      costPriceCents: 3500,
      salePriceCents: 4500,
      taxRateBps: null,
      stock: 20,
      minStock: 5,
      trackInventory: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };

    const catBatch = await catRepo.buildNextEnvelope((curr) => [...curr, category]);
    const prodBatch = await prodRepo.buildNextEnvelope((curr) => [...curr, product]);

    await tx.runAtomicBatch(
      [
        TransactionCoordinator.createOperation(
          'categories',
          catRepo.filePath,
          catBatch.beforeEnvelope,
          catBatch.afterEnvelope
        ),
        TransactionCoordinator.createOperation(
          'products',
          prodRepo.filePath,
          prodBatch.beforeEnvelope,
          prodBatch.afterEnvelope
        ),
      ],
      async () => {
        await catRepo.reload();
        await prodRepo.reload();
      }
    );

    expect(await catRepo.findAll()).toHaveLength(1);
    expect(await prodRepo.findAll()).toHaveLength(1);
    await expect(fs.access(paths.txJournalPath)).rejects.toThrow();
  });

  it('recovers an interrupted committing transaction on startup', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    const catRepo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });
    const prodRepo = new LocalJsonRepository<Product>({
      entity: 'products',
      filePath: paths.getEntityFilePath('products'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.products,
      recordSchema: ProductSchema,
      mutex,
    });

    const now = new Date().toISOString();
    const category: Category = {
      id: randomUUID(),
      name: 'Snacks',
      colorHex: '#F59E0B',
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };
    const product: Product = {
      id: randomUUID(),
      sku: 'SNK-001',
      barcode: null,
      name: 'Papas',
      description: '',
      categoryId: category.id,
      unitOfMeasure: 'unit',
      allowFractionalQty: false,
      costPriceCents: 1500,
      salePriceCents: 2500,
      taxRateBps: null,
      stock: 10,
      minStock: 2,
      trackInventory: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
    };

    const catBatch = await catRepo.buildNextEnvelope((curr) => [...curr, category]);
    const prodBatch = await prodRepo.buildNextEnvelope((curr) => [...curr, product]);

    // Simulate power failure: journal is committing, first file written, second file missing
    await writeJsonAtomic(paths.txJournalPath, {
      txId: randomUUID(),
      createdAt: now,
      status: 'committing',
      operations: [
        TransactionCoordinator.createOperation(
          'categories',
          catRepo.filePath,
          catBatch.beforeEnvelope,
          catBatch.afterEnvelope
        ),
        TransactionCoordinator.createOperation(
          'products',
          prodRepo.filePath,
          prodBatch.beforeEnvelope,
          prodBatch.afterEnvelope
        ),
      ],
    });
    await writeJsonAtomic(catRepo.filePath, catBatch.afterEnvelope);

    const tx = new TransactionCoordinator(paths, mutex);
    const recovery = await tx.recoverPendingTransaction();

    expect(recovery.action).toBe('committed');
    expect(await catRepo.findAll()).toHaveLength(1);
    expect(await prodRepo.findAll()).toHaveLength(1);
    await expect(fs.access(paths.txJournalPath)).rejects.toThrow();
  });

  it('discards prepared journal without altering live files', async () => {
    const paths = createPersistencePaths(tempDir);
    const mutex = new FileMutex();
    await writeJsonAtomic(paths.txJournalPath, {
      txId: randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'prepared',
      operations: [],
    });

    const tx = new TransactionCoordinator(paths, mutex);
    const recovery = await tx.recoverPendingTransaction();

    expect(recovery.action).toBe('discarded_prepared');
    await expect(fs.access(paths.txJournalPath)).rejects.toThrow();
  });
});
