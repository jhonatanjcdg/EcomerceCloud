import { IPC_CHANNELS } from '@shared/constants/ipc-channels';
import {
  CategoriesListQueryDtoSchema,
  DeleteByIdDtoSchema,
  FindProductByCodeDtoSchema,
  ProductsListQueryDtoSchema,
  UpsertCategoryDtoSchema,
  UpsertProductDtoSchema,
} from '@shared/contracts';
import { AppContainer } from '@main/container';
import { registerIpcHandler } from './register-handlers';

export function registerCatalogIpc(container: AppContainer): void {
  const { categoryService, productService, sessionService } = container;

  registerIpcHandler(
    IPC_CHANNELS.CATEGORIES_LIST,
    CategoriesListQueryDtoSchema,
    'catalog:read',
    sessionService,
    (dto) => categoryService.list(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.CATEGORIES_UPSERT,
    UpsertCategoryDtoSchema,
    'catalog:write',
    sessionService,
    (dto) => categoryService.upsert(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.CATEGORIES_DELETE,
    DeleteByIdDtoSchema,
    'catalog:write',
    sessionService,
    (dto) => categoryService.delete(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.PRODUCTS_LIST,
    ProductsListQueryDtoSchema,
    'catalog:read',
    sessionService,
    (dto) => productService.list(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.PRODUCTS_FIND_BY_CODE,
    FindProductByCodeDtoSchema,
    'catalog:read',
    sessionService,
    (dto) => productService.findByCode(dto)
  );

  registerIpcHandler(
    IPC_CHANNELS.PRODUCTS_UPSERT,
    UpsertProductDtoSchema,
    'catalog:write',
    sessionService,
    (dto) => productService.upsert(dto, sessionService.requireUser().id)
  );

  registerIpcHandler(
    IPC_CHANNELS.PRODUCTS_DELETE,
    DeleteByIdDtoSchema,
    'catalog:write',
    sessionService,
    (dto) => productService.delete(dto)
  );
}
