import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { CreateSaleDto } from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import {
  CalculatedSaleLine,
  calculateSaleLine,
  roundQuantity3,
} from '@shared/domain';
import {
  Customer,
  InventoryMovement,
  Product,
  Sale,
  SaleItem,
  StoreConfig,
  SyncState,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { TransactionCoordinator, TxOperation } from '@main/persistence/transaction-coordinator';

export interface SaleRepos {
  saleRepo: IDataRepository<Sale>;
  productRepo: IDataRepository<Product>;
  movementRepo: IDataRepository<InventoryMovement>;
  customerRepo: IDataRepository<Customer>;
  syncStateRepo: ISingletonRepository<SyncState>;
}

export async function prepareSaleItemsAndStock(
  productRepo: IDataRepository<Product>,
  dto: CreateSaleDto,
  config: StoreConfig,
  saleId: string,
  userId: string,
  deviceId: string,
  now: string
): Promise<{
  saleItems: SaleItem[];
  calculatedLines: CalculatedSaleLine[];
  productUpdates: Map<string, Product>;
  newMovements: InventoryMovement[];
}> {
  const saleItems: SaleItem[] = [];
  const calculatedLines: CalculatedSaleLine[] = [];
  const productUpdates = new Map<string, Product>();
  const newMovements: InventoryMovement[] = [];

  for (const itemInput of dto.items) {
    const currentProduct =
      productUpdates.get(itemInput.productId) ??
      (await productRepo.findById(itemInput.productId));

    if (!currentProduct || !currentProduct.isActive) {
      throw new AppDomainError(
        ERROR_CODES.NOT_FOUND,
        'Uno de los productos del carrito no existe o está inactivo.'
      );
    }

    const calcLine = calculateSaleLine({
      quantity: itemInput.quantity,
      unitPriceCents: currentProduct.salePriceCents,
      unitCostCents: currentProduct.costPriceCents,
      discountCents: itemInput.discountCents ?? 0,
      productTaxRateBps: currentProduct.taxRateBps,
      taxConfig: config.tax,
    });

    if (currentProduct.trackInventory) {
      const nextStock = roundQuantity3(currentProduct.stock - calcLine.quantity);
      if (nextStock < 0) {
        throw new AppDomainError(
          ERROR_CODES.INSUFFICIENT_STOCK,
          `Stock insuficiente para "${currentProduct.name}". Disponible: ${currentProduct.stock}.`
        );
      }
      productUpdates.set(currentProduct.id, {
        ...currentProduct,
        stock: nextStock,
        updatedAt: now,
        syncStatus: 'pending',
        deviceId,
        version: currentProduct.version + 1,
      });
      newMovements.push({
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        syncStatus: 'pending',
        syncedAt: null,
        deviceId,
        version: 1,
        productId: currentProduct.id,
        type: 'sale_out',
        quantityDelta: -calcLine.quantity,
        previousStock: currentProduct.stock,
        newStock: nextStock,
        unitCostCents: currentProduct.costPriceCents,
        referenceType: 'sale',
        referenceId: saleId,
        note: 'Venta POS',
        userId,
      });
    }

    calculatedLines.push(calcLine);
    saleItems.push({
      id: randomUUID(),
      productId: currentProduct.id,
      sku: currentProduct.sku,
      productName: currentProduct.name,
      unitOfMeasure: currentProduct.unitOfMeasure,
      quantity: calcLine.quantity,
      unitCostCents: currentProduct.costPriceCents,
      unitPriceCents: currentProduct.salePriceCents,
      discountCents: calcLine.discountCents,
      taxRateBps: calcLine.effectiveTaxRateBps,
      subtotalCents: calcLine.subtotalCents,
      taxCents: calcLine.taxCents,
      totalCents: calcLine.totalCents,
    });
  }

  return { saleItems, calculatedLines, productUpdates, newMovements };
}

export async function prepareVoidStockRestore(
  productRepo: IDataRepository<Product>,
  sale: Sale,
  userId: string,
  deviceId: string,
  now: string
): Promise<{ productUpdates: Map<string, Product>; voidMovements: InventoryMovement[] }> {
  const productUpdates = new Map<string, Product>();
  const voidMovements: InventoryMovement[] = [];

  for (const item of sale.items) {
    const prod =
      productUpdates.get(item.productId) ?? (await productRepo.findById(item.productId));
    if (!prod || !prod.trackInventory) continue;
    const restoredStock = roundQuantity3(prod.stock + item.quantity);
    productUpdates.set(prod.id, {
      ...prod,
      stock: restoredStock,
      updatedAt: now,
      syncStatus: 'pending',
      deviceId,
      version: prod.version + 1,
    });
    voidMovements.push({
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId,
      version: 1,
      productId: prod.id,
      type: 'sale_void_in',
      quantityDelta: item.quantity,
      previousStock: prod.stock,
      newStock: restoredStock,
      unitCostCents: item.unitCostCents,
      referenceType: 'sale',
      referenceId: sale.id,
      note: `Anulación recibo ${sale.receiptNumber}`,
      userId,
    });
  }

  return { productUpdates, voidMovements };
}

export async function commitSaleBatch(
  repos: SaleRepos,
  txCoordinator: TransactionCoordinator,
  params: {
    sale: Sale;
    isNewSale: boolean;
    nextSyncState?: SyncState;
    productUpdates: Map<string, Product>;
    newMovements: InventoryMovement[];
    updatedCustomer: Customer | null;
  }
): Promise<void> {
  const ops: TxOperation[] = [];
  const saleBatch = await repos.saleRepo.buildNextEnvelope((curr) =>
    params.isNewSale
      ? [...curr, params.sale]
      : curr.map((s) => (s.id === params.sale.id ? params.sale : s))
  );
  ops.push(
    TransactionCoordinator.createOperation('sales', repos.saleRepo.filePath, saleBatch.beforeEnvelope, saleBatch.afterEnvelope)
  );

  if (params.nextSyncState) {
    const beforeSync = await repos.syncStateRepo.readCurrentEnvelope();
    const afterSync = repos.syncStateRepo.buildEnvelope(params.nextSyncState);
    ops.push(
      TransactionCoordinator.createOperation('sync_state', repos.syncStateRepo.filePath, beforeSync, afterSync)
    );
  }

  if (params.productUpdates.size > 0) {
    const prodBatch = await repos.productRepo.buildNextEnvelope((curr) =>
      curr.map((p) => params.productUpdates.get(p.id) ?? p)
    );
    const movBatch = await repos.movementRepo.buildNextEnvelope((curr) => [
      ...curr,
      ...params.newMovements,
    ]);
    ops.push(
      TransactionCoordinator.createOperation('products', repos.productRepo.filePath, prodBatch.beforeEnvelope, prodBatch.afterEnvelope),
      TransactionCoordinator.createOperation('inventory_movements', repos.movementRepo.filePath, movBatch.beforeEnvelope, movBatch.afterEnvelope)
    );
  }

  if (params.updatedCustomer) {
    const cust = params.updatedCustomer;
    const custBatch = await repos.customerRepo.buildNextEnvelope((curr) =>
      curr.map((c) => (c.id === cust.id ? cust : c))
    );
    ops.push(
      TransactionCoordinator.createOperation('customers', repos.customerRepo.filePath, custBatch.beforeEnvelope, custBatch.afterEnvelope)
    );
  }

  await txCoordinator.runAtomicBatch(ops, async () => {
    await Promise.all([
      repos.saleRepo.reload(),
      repos.syncStateRepo.reload(),
      repos.productRepo.reload(),
      repos.movementRepo.reload(),
      repos.customerRepo.reload(),
    ]);
  });
}
