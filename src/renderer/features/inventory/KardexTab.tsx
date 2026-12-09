import * as React from 'react';
import { InventoryMovement, InventoryMovementType, Product } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Card, CardContent } from '@renderer/components/ui/card';
import { callApi, getApi } from '@renderer/lib/api';

const TYPE_LABELS: Record<InventoryMovementType, string> = {
  initial_stock: 'Stock inicial',
  purchase_in: 'Compra (+)',
  sale_out: 'Venta (-)',
  sale_void_in: 'Anulación (+)',
  adjustment_in: 'Ajuste (+)',
  adjustment_out: 'Ajuste (-)',
  shrinkage: 'Merma (-)',
};

export function KardexTab({ products }: { products: Product[] }) {
  const [movements, setMovements] = React.useState<InventoryMovement[]>([]);
  const [productIdFilter, setProductIdFilter] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState('');

  const productMap = React.useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  React.useEffect(() => {
    void (async () => {
      const list = await callApi(() =>
        getApi().inventory.listMovements({
          productId: productIdFilter || undefined,
          type: (typeFilter || undefined) as InventoryMovementType | undefined,
          limit: 200,
        })
      );
      if (list) {
        setMovements(list);
      }
    })();
  }, [productIdFilter, typeFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <select
          value={productIdFilter}
          onChange={(e) => setProductIdFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="">Todos los productos</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.sku})
            </option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="">Todos los movimientos</option>
          {Object.entries(TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3 text-right">Variación</th>
                  <th className="px-4 py-3 text-right">Stock Ant.</th>
                  <th className="px-4 py-3 text-right">Stock Nuevo</th>
                  <th className="px-4 py-3">Nota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {movements.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                      No hay movimientos registrados en el Kardex.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {new Date(m.createdAt).toLocaleString('es-CO')}
                      </td>
                      <td className="px-4 py-2.5 font-medium">
                        {productMap.get(m.productId)?.name ?? m.productId}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={m.quantityDelta >= 0 ? 'success' : 'warning'}>
                          {TYPE_LABELS[m.type]}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono">
                        {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-slate-500">
                        {m.previousStock}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {m.newStock}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">{m.note}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
