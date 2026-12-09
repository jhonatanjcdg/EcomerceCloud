import { z } from 'zod';
import {
  IsoDateTimeSchema,
  NonNegativeMoneySchema,
  PaymentMethodSchema,
  QuantitySchema,
  UuidSchema,
} from '@shared/schemas';

export const CartItemInputDtoSchema = z.object({
  productId: UuidSchema,
  quantity: QuantitySchema.refine((v) => v > 0),
  discountCents: NonNegativeMoneySchema.optional(),
});

export type CartItemInputDto = z.infer<typeof CartItemInputDtoSchema>;

export const PaymentInputDtoSchema = z.object({
  method: PaymentMethodSchema,
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
  tenderedCents: NonNegativeMoneySchema.nullable().optional(),
  reference: z.string().max(80).optional(),
});

export type PaymentInputDto = z.infer<typeof PaymentInputDtoSchema>;

export const CreateSaleDtoSchema = z.object({
  customerId: UuidSchema.nullable().optional(),
  items: z.array(CartItemInputDtoSchema).min(1),
  cartDiscountCents: NonNegativeMoneySchema.optional(),
  payments: z.array(PaymentInputDtoSchema).min(1),
  notes: z.string().max(240).optional(),
  printTicket: z.boolean().optional(),
});

export type CreateSaleDto = z.infer<typeof CreateSaleDtoSchema>;

export const SalesListQueryDtoSchema = z.object({
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
  cashRegisterId: UuidSchema.optional(),
  customerId: UuidSchema.optional(),
  status: z.enum(['completed', 'voided']).optional(),
  search: z.string().max(80).optional(),
});

export type SalesListQueryDto = z.infer<typeof SalesListQueryDtoSchema>;

export const SaleByIdDtoSchema = z.object({
  id: UuidSchema,
});

export type SaleByIdDto = z.infer<typeof SaleByIdDtoSchema>;

export const VoidSaleDtoSchema = z.object({
  saleId: UuidSchema,
  reason: z.string().min(3).max(240),
});

export type VoidSaleDto = z.infer<typeof VoidSaleDtoSchema>;

export const ReprintTicketDtoSchema = z.object({
  saleId: UuidSchema,
});

export type ReprintTicketDto = z.infer<typeof ReprintTicketDtoSchema>;

export const OpenCashRegisterDtoSchema = z.object({
  openingFloatCents: NonNegativeMoneySchema,
});

export type OpenCashRegisterDto = z.infer<typeof OpenCashRegisterDtoSchema>;

export const AddCashMovementDtoSchema = z.object({
  type: z.enum(['cash_in', 'cash_out']),
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
  reason: z.string().min(2).max(160),
});

export type AddCashMovementDto = z.infer<typeof AddCashMovementDtoSchema>;

export const CloseCashRegisterDtoSchema = z.object({
  countedCashCents: NonNegativeMoneySchema,
  closingNotes: z.string().max(400).optional(),
});

export type CloseCashRegisterDto = z.infer<typeof CloseCashRegisterDtoSchema>;

export const CashHistoryQueryDtoSchema = z.object({
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
  userId: UuidSchema.optional(),
});

export type CashHistoryQueryDto = z.infer<typeof CashHistoryQueryDtoSchema>;

export interface CashLiveSummary {
  openingFloatCents: number;
  cashSalesCents: number;
  transferSalesCents: number;
  cardSalesCents: number;
  creditSalesCents: number;
  customerPaymentsCashCents: number;
  cashInCents: number;
  cashOutCents: number;
  expectedCashCents: number;
  salesCount: number;
}

export const CustomersListQueryDtoSchema = z.object({
  search: z.string().max(100).optional(),
  withDebtOnly: z.boolean().optional(),
  includeInactive: z.boolean().optional(),
});

export type CustomersListQueryDto = z.infer<typeof CustomersListQueryDtoSchema>;

export const UpsertCustomerDtoSchema = z.object({
  id: UuidSchema.optional(),
  fullName: z.string().min(2).max(120),
  documentId: z.string().max(40).optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(200).optional(),
  creditLimitCents: NonNegativeMoneySchema.optional(),
  allowCredit: z.boolean().optional(),
  notes: z.string().max(300).optional(),
  isActive: z.boolean().optional(),
});

export type UpsertCustomerDto = z.infer<typeof UpsertCustomerDtoSchema>;

export const RecordCustomerPaymentDtoSchema = z.object({
  customerId: UuidSchema,
  method: z.enum(['cash', 'transfer', 'card']),
  amountCents: NonNegativeMoneySchema.refine((v) => v > 0),
  saleId: UuidSchema.nullable().optional(),
  reference: z.string().max(80).optional(),
  note: z.string().max(240).optional(),
});

export type RecordCustomerPaymentDto = z.infer<typeof RecordCustomerPaymentDtoSchema>;

export const ListCustomerPaymentsDtoSchema = z.object({
  customerId: UuidSchema.optional(),
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
});

export type ListCustomerPaymentsDto = z.infer<typeof ListCustomerPaymentsDtoSchema>;

export const DashboardReportQueryDtoSchema = z.object({
  range: z.enum(['today', 'week', 'month', 'custom']),
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
});

export type DashboardReportQueryDto = z.infer<typeof DashboardReportQueryDtoSchema>;

export interface DashboardMetrics {
  salesCount: number;
  grossSalesCents: number;
  estimatedProfitCents: number;
  averageTicketCents: number;
  totalReceivablesCents: number;
  paymentBreakdown: {
    cashCents: number;
    transferCents: number;
    cardCents: number;
    creditCents: number;
  };
  topProducts: Array<{
    productId: string;
    productName: string;
    quantitySold: number;
    revenueCents: number;
  }>;
}

export const ExportReportDtoSchema = z.object({
  dataset: z.enum(['sales', 'products', 'kardex', 'customers']),
  format: z.enum(['csv', 'xlsx']),
  fromDate: IsoDateTimeSchema.optional(),
  toDate: IsoDateTimeSchema.optional(),
});

export type ExportReportDto = z.infer<typeof ExportReportDtoSchema>;
