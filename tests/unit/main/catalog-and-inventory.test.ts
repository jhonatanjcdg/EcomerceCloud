import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSIONS } from '@shared/constants/app.constants';
import {
  Category,
  CategorySchema,
  InventoryMovement,
  InventoryMovementSchema,
  Product,
  ProductSchema,
  SyncState,
  SyncStateSchema,
} from '@shared/schemas';
import { FileMutex } from '@main/persistence/file-mutex';
import { LocalJsonRepository } from '@main/persistence/local-json.repository';
import { LocalSingletonRepository } from '@main/persistence/local-singleton.repository';
import { createPersistencePaths, ensurePersistenceDirectories } from '@main/persistence/paths';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';
import { CategoryService } from '@main/services/category.service';
import { InventoryService } from '@main/services/inventory.service';
import { ProductService } from '@main/services/product.service';

describe('CategoryService, ProductService & InventoryService', () => {
  let tempDir: string;
  let categoryService: CategoryService;
  let productService: ProductService;
  let inventoryService: InventoryService;
  const userId = randomUUID();

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-inv-'));
    const paths = createPersistencePaths(tempDir);
    await ensurePersistenceDirectories(paths);
    const mutex = new FileMutex();
    const txCoordinator = new TransactionCoordinator(paths, mutex);

    const categoryRepo = new LocalJsonRepository<Category>({
      entity: 'categories',
      filePath: paths.getEntityFilePath('categories'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.categories,
      recordSchema: CategorySchema,
      mutex,
    });
    const productRepo = new LocalJsonRepository<Product>({
      entity: 'products',
      filePath: paths.getEntityFilePath('products'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.products,
      recordSchema: ProductSchema,
      mutex,
    });
    const movementRepo = new LocalJsonRepository<InventoryMovement>({
      entity: 'inventory_movements',
      filePath: paths.getEntityFilePath('inventory_movements'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.inventory_movements,
      recordSchema: InventoryMovementSchema,
      mutex,
    });
    const syncStateRepo = new LocalSingletonRepository<SyncState>({
      entity: 'sync_state',
      filePath: paths.getEntityFilePath('sync_state'),
      schemaVersion: CURRENT_SCHEMA_VERSIONS.sync_state,
      dataSchema: SyncStateSchema,
      mutex,
      createDefault: () => ({
        deviceId: randomUUID(),
        terminalCode: 'T1',
        lastReceiptSequence: 0,
        lastPullCursor: null,
        lastSuccessfulSyncAt: null,
        lastSyncError: null,
        conflicts: [],
      }),
    });

    categoryService = new CategoryService(categoryRepo, productRepo, syncStateRepo);
    productService = new ProductService(productRepo, movementRepo, syncStateRepo, txCoordinator);
    inventoryService = new InventoryService(productRepo, movementRepo, syncStateRepo, txCoordinator);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('creates product with initial stock atomically and records Kardex movement', async () => {
    const cat = await categoryService.upsert({ name: 'Bebidas', colorHex: '#2563EB' });

    const prod = await productService.upsert(
      {
        sku: 'BEB-001',
        barcode: '7702000123456',
        name: 'Gaseosa 1.5L',
        categoryId: cat.id,
        costPriceCents: 3200,
        salePriceCents: 4500,
        stock: 12,
        minStock: 4,
      },
      userId
    );

    expect(prod.stock).toBe(12);

    const movements = await inventoryService.listMovements({ productId: prod.id });
    expect(movements).toHaveLength(1);
    expect(movements[0]).toMatchObject({
      type: 'initial_stock',
      quantityDelta: 12,
      previousStock: 0,
      newStock: 12,
    });

    const foundByBarcode = await productService.findByCode({ code: '7702000123456' });
    expect(foundByBarcode?.id).toBe(prod.id);

    // Deleting category with linked products must fail
    await expect(categoryService.delete({ id: cat.id })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('rejects duplicate SKU or barcode', async () => {
    await productService.upsert(
      {
        sku: 'SKU-1',
        barcode: '111222333',
        name: 'Producto A',
        costPriceCents: 1000,
        salePriceCents: 1500,
        minStock: 2,
      },
      userId
    );

    await expect(
      productService.upsert(
        {
          sku: 'sku-1',
          barcode: null,
          name: 'Producto B',
          costPriceCents: 1000,
          salePriceCents: 1500,
          minStock: 2,
        },
        userId
      )
    ).rejects.toMatchObject({ code: 'DUPLICATE_ENTRY' });

    await expect(
      productService.upsert(
        {
          sku: 'SKU-2',
          barcode: '111222333',
          name: 'Producto C',
          costPriceCents: 1000,
          salePriceCents: 1500,
          minStock: 2,
        },
        userId
      )
    ).rejects.toMatchObject({ code: 'DUPLICATE_ENTRY' });
  });

  it('adjusts stock atomically, blocks negative stock, and detects low stock alerts', async () => {
    const prod = await productService.upsert(
      {
        sku: 'ARR-1',
        name: 'Arroz 500g',
        costPriceCents: 1800,
        salePriceCents: 2500,
        stock: 5,
        minStock: 4,
      },
      userId
    );

    expect(await productService.lowStockAlerts()).toHaveLength(0);

    // Purchase in updates stock & cost
    const purchaseRes = await inventoryService.adjustStock(
      {
        productId: prod.id,
        type: 'purchase_in',
        quantityDelta: 5,
        unitCostCents: 1900,
        note: 'Compra factura 100',
      },
      userId
    );
    expect(purchaseRes.product.stock).toBe(10);
    expect(purchaseRes.product.costPriceCents).toBe(1900);

    // Shrinkage drops stock below minStock -> triggers low stock alert
    const shrinkageRes = await inventoryService.adjustStock(
      {
        productId: prod.id,
        type: 'shrinkage',
        quantityDelta: -7,
        note: 'Bolsas rotas',
      },
      userId
    );
    expect(shrinkageRes.product.stock).toBe(3);

    const alerts = await productService.lowStockAlerts();
    expect(alerts.map((a) => a.id)).toContain(prod.id);

    // Negative stock must be rejected
    await expect(
      inventoryService.adjustStock(
        {
          productId: prod.id,
          type: 'adjustment_out',
          quantityDelta: -10,
          note: 'Exceso',
        },
        userId
      )
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
  });
});
