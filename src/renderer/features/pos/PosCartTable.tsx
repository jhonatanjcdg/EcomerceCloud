import { ShoppingBag, Trash2 } from 'lucide-react';
import { CalculatedSaleLine, formatMoney } from '@shared/domain';
import { CurrencyConfig } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { PosCartItem } from '@renderer/stores/pos-cart.store';

interface PosCartTableProps {
  items: PosCartItem[];
  calculatedLines: CalculatedSaleLine[];
  currency: CurrencyConfig;
  onUpdateQuantity: (productId: string, qty: number) => void;
  onRemoveProduct: (productId: string) => void;
}

export function PosCartTable({
  items,
  calculatedLines,
  currency,
  onUpdateQuantity,
  onRemoveProduct,
}: PosCartTableProps) {
  return (
    <Card>
      <CardContent className="p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3">Producto</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-center">Cantidad</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                  <ShoppingBag className="mx-auto mb-2 h-8 w-8 opacity-40" />
                  Escanea un producto o presiona <strong>F2</strong> para buscar.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr key={item.product.id}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-slate-900">{item.product.name}</p>
                    <p className="text-xs text-slate-500">{item.product.sku}</p>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">
                    {formatMoney(item.product.salePriceCents, currency)}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onUpdateQuantity(item.product.id, item.quantity - 1)}
                      >
                        -
                      </Button>
                      <Input
                        type="number"
                        min="0.001"
                        step={item.product.allowFractionalQty ? '0.001' : '1'}
                        value={item.quantity}
                        onChange={(e) =>
                          onUpdateQuantity(item.product.id, Number(e.target.value) || 0)
                        }
                        className="h-8 w-20 text-center"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onUpdateQuantity(item.product.id, item.quantity + 1)}
                      >
                        +
                      </Button>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold">
                    {formatMoney(calculatedLines[idx]!.totalCents, currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onRemoveProduct(item.product.id)}
                    >
                      <Trash2 className="h-4 w-4 text-red-600" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
