import * as React from 'react';
import { Barcode, CreditCard, Search } from 'lucide-react';
import { DEFAULT_CURRENCY, DEFAULT_TAX } from '@shared/constants/app.constants';
import { PaymentInputDto } from '@shared/contracts';
import {
  calculateSaleLine,
  calculateSaleTotals,
  formatMoney,
  fromMinorUnits,
  toMinorUnits,
} from '@shared/domain';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { useBarcodeScanner } from '@renderer/hooks/useBarcodeScanner';
import { useKeyboardShortcuts } from '@renderer/hooks/useKeyboardShortcuts';
import { callApi, getApi } from '@renderer/lib/api';
import { useCashRegisterStore } from '@renderer/stores/cash-register.store';
import { useConfigStore } from '@renderer/stores/config.store';
import { usePosCartStore } from '@renderer/stores/pos-cart.store';
import { toast } from '@renderer/stores/toast.store';
import { CheckoutModal } from './CheckoutModal';
import { PosCartTable } from './PosCartTable';
import { ProductSearchModal } from './ProductSearchModal';

export function PosPage({ onGoToCash }: { onGoToCash: () => void }) {
  const config = useConfigStore((s) => s.config);
  const currency = config?.currency ?? DEFAULT_CURRENCY;
  const taxConfig = config?.tax ?? DEFAULT_TAX;

  const { session, refresh: refreshCash } = useCashRegisterStore();
  const {
    items,
    cartDiscountCents,
    customerId,
    notes,
    addProduct,
    updateQuantity,
    removeProduct,
    setCartDiscount,
    setCustomerId,
    clearCart,
  } = usePosCartStore();

  const [codeInput, setCodeInput] = React.useState('');
  const [isSearchOpen, setIsSearchOpen] = React.useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = React.useState(false);

  React.useEffect(() => {
    void refreshCash();
  }, [refreshCash]);

  const handleScanOrCode = React.useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const product = await callApi(() => getApi().catalog.products.findByCode({ code }));
      if (!product) {
        toast.warning('No encontrado', `No existe producto con código "${code}".`);
        return;
      }
      addProduct(product, 1);
      setCodeInput('');
    },
    [addProduct]
  );

  useBarcodeScanner((code) => void handleScanOrCode(code), !isSearchOpen && !isCheckoutOpen);
  useKeyboardShortcuts(
    {
      F2: () => setIsSearchOpen(true),
      F12: () => {
        if (items.length > 0 && session) setIsCheckoutOpen(true);
      },
      Escape: () => {
        setIsSearchOpen(false);
        setIsCheckoutOpen(false);
      },
    },
    true
  );

  const calculatedLines = items.map((item) =>
    calculateSaleLine({
      quantity: item.quantity,
      unitPriceCents: item.product.salePriceCents,
      unitCostCents: item.product.costPriceCents,
      discountCents: item.discountCents,
      productTaxRateBps: item.product.taxRateBps,
      taxConfig,
    })
  );

  const linesTotal = calculatedLines.reduce((a, l) => a + l.totalCents, 0);
  const totals =
    calculatedLines.length > 0
      ? calculateSaleTotals(calculatedLines, Math.min(cartDiscountCents, linesTotal))
      : { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0, totalCostCents: 0 };

  const handleConfirmSale = async (
    payments: PaymentInputDto[],
    printTicket: boolean
  ): Promise<void> => {
    const res = await callApi(() =>
      getApi().sales.create({
        customerId,
        items: items.map((i) => ({
          productId: i.product.id,
          quantity: i.quantity,
          discountCents: i.discountCents,
        })),
        cartDiscountCents,
        payments,
        notes: notes || undefined,
        printTicket,
      })
    );

    if (res) {
      toast.success(
        `Venta ${res.sale.receiptNumber}`,
        `Total cobrado: ${formatMoney(res.sale.totalCents, currency)}`
      );
      clearCart();
      setIsCheckoutOpen(false);
      await refreshCash();
    }
  };

  return (
    <div className="space-y-4">
      {!session && (
        <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
          <span>La caja está cerrada. Debes abrir un turno para poder cobrar ventas.</span>
          <Button type="button" size="sm" variant="destructive" onClick={onGoToCash}>
            Ir a Abrir Caja
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleScanOrCode(codeInput);
              }}
              className="relative flex-1"
            >
              <Barcode className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Escanea código de barras o escribe SKU y presiona Enter..."
                className="pl-9"
                autoFocus
              />
            </form>
            <Button type="button" variant="outline" onClick={() => setIsSearchOpen(true)}>
              <Search className="h-4 w-4" />
              Buscar (F2)
            </Button>
          </div>

          <PosCartTable
            items={items}
            calculatedLines={calculatedLines}
            currency={currency}
            onUpdateQuantity={updateQuantity}
            onRemoveProduct={removeProduct}
          />
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Resumen de Venta</span>
              <Badge variant="secondary">{items.length} ítem(s)</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-mono">{formatMoney(totals.subtotalCents, currency)}</span>
              </div>
              {taxConfig.enabled && (
                <div className="flex justify-between text-slate-600">
                  <span>{taxConfig.label}</span>
                  <span className="font-mono">{formatMoney(totals.taxCents, currency)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600">
                <span>Descuento ({currency.code})</span>
                <Input
                  type="number"
                  min="0"
                  step={currency.decimals === 2 ? '0.01' : '1'}
                  value={fromMinorUnits(cartDiscountCents, currency.decimals)}
                  onChange={(e) =>
                    setCartDiscount(toMinorUnits(Number(e.target.value) || 0, currency.decimals))
                  }
                  className="h-8 w-28 text-right font-mono"
                />
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-lg font-bold">
                <span>TOTAL</span>
                <span className="font-mono">{formatMoney(totals.totalCents, currency)}</span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="w-full"
              disabled={!session || items.length === 0}
              onClick={() => setIsCheckoutOpen(true)}
            >
              <CreditCard className="h-5 w-5" />
              Cobrar (F12)
            </Button>

            {items.length > 0 && (
              <Button type="button" variant="outline" className="w-full" onClick={clearCart}>
                Vaciar Carrito
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <ProductSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelect={(p) => addProduct(p, 1)}
      />
      <CheckoutModal
        isOpen={isCheckoutOpen}
        totalCents={totals.totalCents}
        customerId={customerId}
        onSelectCustomer={setCustomerId}
        onClose={() => setIsCheckoutOpen(false)}
        onConfirm={handleConfirmSale}
      />
    </div>
  );
}
