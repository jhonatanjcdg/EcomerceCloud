import { ArrowUpDown, Pencil, Trash2 } from 'lucide-react';
import { calculateMarginBps, formatMoney } from '@shared/domain';
import { Category, CurrencyConfig, Product } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent } from '@renderer/components/ui/card';

interface ProductsTableProps {
  products: Product[];
  categoryMap: Map<string, Category>;
  currency: CurrencyConfig;
  onAdjustStock: (product: Product) => void;
  onEdit: (product: Product) => void;
  onDelete: (product: Product) => void;
}

export function ProductsTable({
  products,
  categoryMap,
  currency,
  onAdjustStock,
  onEdit,
  onDelete,
}: ProductsTableProps) {
  return (
    <Card>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">SKU / Barras</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Costo</th>
                <th className="px-4 py-3 text-right">Venta</th>
                <th className="px-4 py-3 text-right">Margen</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No hay productos que coincidan con el filtro.
                  </td>
                </tr>
              ) : (
                products.map((p) => {
                  const cat = p.categoryId ? categoryMap.get(p.categoryId) : undefined;
                  const isLow = p.trackInventory && p.stock <= p.minStock;
                  const margin = (calculateMarginBps(p.salePriceCents, p.costPriceCents) / 100).toFixed(1);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-medium text-slate-900">{p.name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        <div>{p.sku}</div>
                        {p.barcode && <div>{p.barcode}</div>}
                      </td>
                      <td className="px-4 py-2.5">
                        {cat ? <Badge variant="secondary">{cat.name}</Badge> : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {formatMoney(p.costPriceCents, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {formatMoney(p.salePriceCents, currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-xs text-slate-600">
                        {margin}%
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {p.trackInventory ? (
                          <Badge variant={isLow ? 'destructive' : 'success'}>
                            {p.stock} {p.unitOfMeasure}
                          </Badge>
                        ) : (
                          <span className="text-xs text-slate-400">Sin control</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          {p.trackInventory && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              title="Ajustar Stock"
                              onClick={() => onAdjustStock(p)}
                            >
                              <ArrowUpDown className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Editar"
                            onClick={() => onEdit(p)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Eliminar"
                            onClick={() => onDelete(p)}
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
