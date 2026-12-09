import { z } from 'zod';
import { EntityName } from '@shared/constants/app.constants';
import { CategoriesFileEnvelopeSchema } from './category.schema';
import { CashMovementsFileEnvelopeSchema } from './cash-movement.schema';
import { CashRegistersFileEnvelopeSchema } from './cash-register.schema';
import { ConfigFileEnvelopeSchema } from './config.schema';
import { CustomerPaymentsFileEnvelopeSchema } from './customer-payment.schema';
import { CustomersFileEnvelopeSchema } from './customer.schema';
import { InventoryMovementsFileEnvelopeSchema } from './inventory-movement.schema';
import { ProductsFileEnvelopeSchema } from './product.schema';
import { SalesFileEnvelopeSchema } from './sale.schema';
import { SyncStateFileEnvelopeSchema } from './sync-state.schema';
import { UsersFileEnvelopeSchema } from './user.schema';

export * from './common.schema';
export * from './config.schema';
export * from './sync-state.schema';
export * from './user.schema';
export * from './category.schema';
export * from './product.schema';
export * from './inventory-movement.schema';
export * from './sale.schema';
export * from './cash-register.schema';
export * from './cash-movement.schema';
export * from './customer.schema';
export * from './customer-payment.schema';
export * from './backup.schema';

export const ENTITY_ENVELOPE_SCHEMAS: Record<EntityName, z.ZodTypeAny> = {
  config: ConfigFileEnvelopeSchema,
  sync_state: SyncStateFileEnvelopeSchema,
  users: UsersFileEnvelopeSchema,
  categories: CategoriesFileEnvelopeSchema,
  products: ProductsFileEnvelopeSchema,
  inventory_movements: InventoryMovementsFileEnvelopeSchema,
  sales: SalesFileEnvelopeSchema,
  cash_registers: CashRegistersFileEnvelopeSchema,
  cash_movements: CashMovementsFileEnvelopeSchema,
  customers: CustomersFileEnvelopeSchema,
  customer_payments: CustomerPaymentsFileEnvelopeSchema,
};
