import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  DeleteByIdDto,
  FindProductByCodeDto,
  ProductsListQueryDto,
  UpsertProductDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { roundQuantity3 } from '@shared/domain';
import { InventoryMovement, Product, SyncState } from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';
import { TransactionCoordinator } from '@main/persistence/transaction-coordinator';

export class ProductService {
  constructor(
    private readonly productRepo: IDataRepository<Product>,
    private readonly movementRepo: IDataRepository<InventoryMovement>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>,
    private readonly txCoordinator: TransactionCoordinator
  ) {}

  async list(dto: ProductsListQueryDto): Promise<Product[]> {
    const all = await this.productRepo.findAll();
    const search = dto.search?.trim().toLowerCase() ?? '';

    return all
      .filter((p) => {
        if (!dto.includeInactive && !p.isActive) return false;
        if (dto.categoryId && p.categoryId !== dto.categoryId) return false;
        if (dto.lowStockOnly && (!p.trackInventory || p.stock > p.minStock)) return false;
        if (search.length > 0) {
          const matchesName = p.name.toLowerCase().includes(search);
          const matchesSku = p.sku.toLowerCase().includes(search);
          const matchesBarcode = p.barcode?.toLowerCase().includes(search) ?? false;
          if (!matchesName && !matchesSku && !matchesBarcode) return false;
        }
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async findByCode(dto: FindProductByCodeDto): Promise<Product | null> {
    const code = dto.code.trim();
    const lower = code.toLowerCase();
    const matches = await this.productRepo.query(
      (p) =>
        p.isActive &&
        (p.barcode === code || p.sku.toLowerCase() === lower)
    );
    return matches[0] ?? null;
  }

  async lowStockAlerts(): Promise<Product[]> {
    return this.list({ lowStockOnly: true });
  }

  private async validateUniqueCodes(
    sku: string,
    barcode: string | null,
    excludeId?: string
  ): Promise<void> {
    const skuLower = sku.toLowerCase();
    const skuMatch = await this.productRepo.query(
      (p) => p.sku.toLowerCase() === skuLower && p.id !== excludeId
    );
    if (skuMatch.length > 0) {
      throw new AppDomainError(
        ERROR_CODES.DUPLICATE_ENTRY,
        `Ya existe un producto con el SKU "${sku}".`
      );
    }

    if (barcode !== null) {
      const barcodeMatch = await this.productRepo.query(
        (p) => p.barcode === barcode && p.id !== excludeId
      );
      if (barcodeMatch.length > 0) {
        throw new AppDomainError(
          ERROR_CODES.DUPLICATE_ENTRY,
          `Ya existe un producto con el código de barras "${barcode}".`
        );
      }
    }
  }

  async upsert(dto: UpsertProductDto, userId: string): Promise<Product> {
    const sku = dto.sku.trim();
    const barcode = dto.barcode?.trim() ? dto.barcode.trim() : null;
    await this.validateUniqueCodes(sku, barcode, dto.id);

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    if (dto.id) {
      const existing = await this.productRepo.findById(dto.id);
      if (!existing) {
        throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Producto no encontrado.');
      }

      return this.productRepo.upsert({
        ...existing,
        sku,
        barcode,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? existing.description,
        categoryId: dto.categoryId !== undefined ? dto.categoryId : existing.categoryId,
        unitOfMeasure: dto.unitOfMeasure ?? existing.unitOfMeasure,
        allowFractionalQty: dto.allowFractionalQty ?? existing.allowFractionalQty,
        costPriceCents: dto.costPriceCents,
        salePriceCents: dto.salePriceCents,
        taxRateBps: dto.taxRateBps !== undefined ? dto.taxRateBps : existing.taxRateBps,
        minStock: roundQuantity3(dto.minStock),
        trackInventory: dto.trackInventory ?? existing.trackInventory,
        isActive: dto.isActive ?? existing.isActive,
        updatedAt: now,
        syncStatus: 'pending',
        deviceId: syncState.deviceId,
        version: existing.version + 1,
      });
    }

    const initialStock = roundQuantity3(dto.stock ?? 0);
    if (initialStock < 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'El stock inicial no puede ser negativo.'
      );
    }

    const trackInventory = dto.trackInventory ?? true;
    const newProduct: Product = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      sku,
      barcode,
      name: dto.name.trim(),
      description: dto.description?.trim() ?? '',
      categoryId: dto.categoryId ?? null,
      unitOfMeasure: dto.unitOfMeasure ?? 'unit',
      allowFractionalQty: dto.allowFractionalQty ?? false,
      costPriceCents: dto.costPriceCents,
      salePriceCents: dto.salePriceCents,
      taxRateBps: dto.taxRateBps ?? null,
      stock: initialStock,
      minStock: roundQuantity3(dto.minStock),
      trackInventory,
      isActive: dto.isActive ?? true,
    };

    if (!trackInventory || initialStock === 0) {
      return this.productRepo.upsert(newProduct);
    }

    const initialMovement: InventoryMovement = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
      productId: newProduct.id,
      type: 'initial_stock',
      quantityDelta: initialStock,
      previousStock: 0,
      newStock: initialStock,
      unitCostCents: newProduct.costPriceCents,
      referenceType: 'manual',
      referenceId: null,
      note: 'Stock inicial al crear producto',
      userId,
    };

    const prodBatch = await this.productRepo.buildNextEnvelope((curr) => [...curr, newProduct]);
    const movBatch = await this.movementRepo.buildNextEnvelope((curr) => [...curr, initialMovement]);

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

    return newProduct;
  }

  async delete(dto: DeleteByIdDto): Promise<{ deletedId: string }> {
    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    await this.productRepo.softDelete(dto.id, now, syncState.deviceId);
    return { deletedId: dto.id };
  }
}
