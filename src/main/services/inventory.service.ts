import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import { AdjustStockDto, InventoryListMovementsDto } from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { roundQuantity3 } from '@shared/domain';
import {
  InventoryMovement,
  InventoryMovementType,
  Product,
  SyncState,
} from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';

const INBOUND_TYPES = new Set<InventoryMovementType>([
  'initial_stock',
  'purchase_in',
  'sale_void_in',
  'adjustment_in',
]);

export class InventoryService {
  constructor(
    private readonly productRepo: IDataRepository<Product>,
    private readonly movementRepo: IDataRepository<InventoryMovement>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly txCoordinator: TransactionCoordinator
  ) {}

  async listMovements(dto: InventoryListMovementsDto): Promise<InventoryMovement[]> {
    const all = await this.movementRepo.findAll();
    const filtered = all.filter((m) => {
      if (dto.productId && m.productId !== dto.productId) return false;
      if (dto.type && m.type !== dto.type) return false;
      if (dto.fromDate && m.createdAt < dto.fromDate) return false;
      if (dto.toDate && m.createdAt > dto.toDate) return false;
      return true;
    });

    const sorted = filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return sorted.slice(0, dto.limit ?? 200);
  }

  async adjustStock(
    dto: AdjustStockDto,
    userId: string
  ): Promise<{ product: Product; movement: InventoryMovement }> {
    const product = await this.productRepo.findById(dto.productId);
    if (!product) {
      throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Producto no encontrado.');
    }
    if (!product.trackInventory) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Este producto no tiene control de inventario habilitado.'
      );
    }

    const delta = roundQuantity3(dto.quantityDelta);
    const isInbound = INBOUND_TYPES.has(dto.type);
    if (isInbound && delta <= 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Un movimiento de entrada debe tener cantidad positiva.'
      );
    }
    if (!isInbound && delta >= 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Un movimiento de salida o merma debe tener cantidad negativa.'
      );
    }

    const newStock = roundQuantity3(product.stock + delta);
    if (newStock < 0) {
      throw new AppDomainError(
        ERROR_CODES.INSUFFICIENT_STOCK,
        `Stock insuficiente para "${product.name}". Disponible: ${product.stock}.`
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    const unitCostCents = dto.unitCostCents ?? product.costPriceCents;

    const updatedProduct: Product = {
      ...product,
      stock: newStock,
      costPriceCents:
        dto.type === 'purchase_in' && dto.unitCostCents !== undefined
          ? dto.unitCostCents
          : product.costPriceCents,
      updatedAt: now,
      syncStatus: 'pending',
      deviceId: syncState.deviceId,
      version: product.version + 1,
    };

    const movement: InventoryMovement = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      productId: product.id,
      type: dto.type,
      quantityDelta: delta,
      previousStock: product.stock,
      newStock,
      unitCostCents,
      referenceType: dto.type === 'purchase_in' ? 'purchase' : 'manual',
      referenceId: null,
      note: dto.note.trim(),
      userId,
    };

    const prodBatch = await this.productRepo.buildNextEnvelope((curr) =>
      curr.map((item) => (item.id === updatedProduct.id ? updatedProduct : item))
    );
    const movBatch = await this.movementRepo.buildNextEnvelope((curr) => [...curr, movement]);

    await this.txCoordinator.runAtomicBatch(
      [
        TransactionCoordinator.createOperation(
          'products',
          this.productRepo.filePath,
          prodBatch.beforeEnvelope,
          prodBatch.afterEnvelope
        ),
        TransactionCoordinator.createOperation(
          'inventory_movements',
          this.movementRepo.filePath,
          movBatch.beforeEnvelope,
          movBatch.afterEnvelope
        ),
      ],
      async () => {
        await this.productRepo.reload();
        await this.movementRepo.reload();
      }
    );

    return { product: updatedProduct, movement };
  }
}
