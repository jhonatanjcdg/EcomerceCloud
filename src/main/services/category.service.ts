import { randomUUID } from 'node:crypto';
import { ERROR_CODES } from '@shared/constants/error-codes';
import {
  CategoriesListQueryDto,
  DeleteByIdDto,
  UpsertCategoryDto,
} from '@shared/contracts';
import { AppDomainError } from '@shared/contracts/ipc-result';
import { Category, Product, SyncState } from '@shared/schemas';
import { IDataRepository, ISingletonRepository } from '@main/persistence/data-repository.interface';

export class CategoryService {
  constructor(
    private readonly categoryRepo: IDataRepository<Category>,
    private readonly productRepo: IDataRepository<Product>,
    private readonly syncStateRepo: ISingletonRepository<SyncState>
  ) {}

  async list(dto: CategoriesListQueryDto): Promise<Category[]> {
    const all = await this.categoryRepo.findAll();
    const filtered = dto.includeInactive ? all : all.filter((c) => c.isActive);
    return filtered.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async upsert(dto: UpsertCategoryDto): Promise<Category> {
    const normalizedName = dto.name.trim();
    const duplicates = await this.categoryRepo.query(
      (c) =>
        c.name.toLowerCase() === normalizedName.toLowerCase() &&
        c.id !== dto.id
    );
    if (duplicates.length > 0) {
      throw new AppDomainError(
        ERROR_CODES.DUPLICATE_ENTRY,
        `Ya existe una categoría llamada "${normalizedName}".`
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();

    if (dto.id) {
      const existing = await this.categoryRepo.findById(dto.id);
      if (!existing) {
        throw new AppDomainError(ERROR_CODES.NOT_FOUND, 'Categoría no encontrada.');
      }
      return this.categoryRepo.upsert({
        ...existing,
        name: normalizedName,
        colorHex: dto.colorHex,
        isActive: dto.isActive ?? existing.isActive,
        updatedAt: now,
        syncStatus: 'pending',
        deviceId: syncState.deviceId,
        version: existing.version + 1,
      });
    }

    return this.categoryRepo.upsert({
      id: randomUUID(),
      name: normalizedName,
      colorHex: dto.colorHex,
      isActive: dto.isActive ?? true,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      syncStatus: 'pending',
      syncedAt: null,
      deviceId: syncState.deviceId,
      version: 1,
    });
  }

  async delete(dto: DeleteByIdDto): Promise<{ deletedId: string }> {
    const linkedProducts = await this.productRepo.query((p) => p.categoryId === dto.id);
    if (linkedProducts.length > 0) {
      throw new AppDomainError(
        ERROR_CODES.VALIDATION_ERROR,
        `No se puede eliminar la categoría porque tiene ${linkedProducts.length} producto(s) asociado(s).`
      );
    }

    const now = new Date().toISOString();
    const syncState = await this.syncStateRepo.get();
    await this.categoryRepo.softDelete(dto.id, now, syncState.deviceId);
    return { deletedId: dto.id };
  }
}
