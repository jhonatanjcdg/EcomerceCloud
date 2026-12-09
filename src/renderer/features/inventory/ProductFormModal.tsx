import * as React from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import {
  calculateMarginBps,
  calculateProfitCents,
  formatMoney,
  fromMinorUnits,
  toMinorUnits,
} from '@shared/domain';
import { Category, Product, UnitOfMeasure } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';

interface ProductFormModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function ProductFormModal({
  isOpen,
  editingProduct,
  categories,
  onClose,
  onSaved,
}: ProductFormModalProps) {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);

  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const [name, setName] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [unitOfMeasure, setUnitOfMeasure] = React.useState<UnitOfMeasure>('unit');
  const [costDisplay, setCostDisplay] = React.useState('0');
  const [saleDisplay, setSaleDisplay] = React.useState('0');
  const [stock, setStock] = React.useState('0');
  const [minStock, setMinStock] = React.useState('5');
  const [trackInventory, setTrackInventory] = React.useState(true);

  React.useEffect(() => {
    if (!isOpen) return;
    if (editingProduct) {
      setSku(editingProduct.sku);
      setBarcode(editingProduct.barcode ?? '');
      setName(editingProduct.name);
      setCategoryId(editingProduct.categoryId ?? '');
      setUnitOfMeasure(editingProduct.unitOfMeasure);
      setCostDisplay(String(fromMinorUnits(editingProduct.costPriceCents, currency.decimals)));
      setSaleDisplay(String(fromMinorUnits(editingProduct.salePriceCents, currency.decimals)));
      setStock(String(editingProduct.stock));
      setMinStock(String(editingProduct.minStock));
      setTrackInventory(editingProduct.trackInventory);
      return;
    }
    setSku(''); setBarcode(''); setName(''); setCategoryId('');
    setUnitOfMeasure('unit'); setCostDisplay('0'); setSaleDisplay('0');
    setStock('0'); setMinStock('5'); setTrackInventory(true);
  }, [isOpen, editingProduct, currency.decimals]);

  if (!isOpen) {
    return null;
  }

  const costCents = toMinorUnits(Number(costDisplay) || 0, currency.decimals);
  const saleCents = toMinorUnits(Number(saleDisplay) || 0, currency.decimals);
  const profitCents = calculateProfitCents(saleCents, costCents);
  const marginPct = (calculateMarginBps(saleCents, costCents) / 100).toFixed(1);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const saved = await callApi(() =>
      getApi().catalog.products.upsert({
        id: editingProduct?.id,
        sku: sku.trim(),
        barcode: barcode.trim() || null,
        name: name.trim(),
        categoryId: categoryId || null,
        unitOfMeasure,
        allowFractionalQty: unitOfMeasure === 'kg' || unitOfMeasure === 'g' || unitOfMeasure === 'l',
        costPriceCents: Math.max(0, costCents),
        salePriceCents: Math.max(0, saleCents),
        stock: editingProduct ? undefined : Math.max(0, Number(stock) || 0),
        minStock: Math.max(0, Number(minStock) || 0),
        trackInventory,
      })
    );

    if (saved) {
      toast.success(
        editingProduct ? 'Producto actualizado' : 'Producto creado',
        saved.name
      );
      await onSaved();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {editingProduct ? 'Editar Producto' : 'Nuevo Producto'}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Cerrar">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="prodSku">SKU / Código interno</Label>
              <Input id="prodSku" value={sku} onChange={(e) => setSku(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prodBarcode">Código de barras</Label>
              <Input
                id="prodBarcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Opcional (lector)"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="prodName">Nombre del producto</Label>
            <Input id="prodName" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="prodCategory">Categoría</Label>
              <select
                id="prodCategory"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="prodUnit">Unidad</Label>
              <select
                id="prodUnit"
                value={unitOfMeasure}
                onChange={(e) => setUnitOfMeasure(e.target.value as UnitOfMeasure)}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="unit">Unidad</option>
                <option value="kg">Kilogramo (kg)</option>
                <option value="g">Gramo (g)</option>
                <option value="l">Litro (L)</option>
                <option value="pack">Paquete</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="prodCost">Precio Compra ({currency.code})</Label>
              <Input id="prodCost" type="number" min="0" step={currency.decimals === 2 ? '0.01' : '1'} value={costDisplay} onChange={(e) => setCostDisplay(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="prodSale">Precio Venta ({currency.code})</Label>
              <Input id="prodSale" type="number" min="0" step={currency.decimals === 2 ? '0.01' : '1'} value={saleDisplay} onChange={(e) => setSaleDisplay(e.target.value)} required />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
            <span className="text-slate-600">
              Ganancia por unidad:{' '}
              <strong className={profitCents >= 0 ? 'text-emerald-700' : 'text-red-600'}>
                {formatMoney(profitCents, currency)}
              </strong>
            </span>
            <span className="text-slate-600">
              Margen: <strong>{marginPct}%</strong>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!editingProduct && (
              <div className="space-y-1">
                <Label htmlFor="prodStock">Stock inicial</Label>
                <Input
                  id="prodStock"
                  type="number"
                  min="0"
                  step="0.001"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  disabled={!trackInventory}
                />
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="prodMinStock">Stock mínimo (alerta)</Label>
              <Input
                id="prodMinStock"
                type="number"
                min="0"
                step="0.001"
                value={minStock}
                onChange={(e) => setMinStock(e.target.value)}
                disabled={!trackInventory}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={trackInventory}
              onChange={(e) => setTrackInventory(e.target.checked)}
            />
            Controlar inventario y generar alertas de stock
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">
              {editingProduct ? 'Guardar Cambios' : 'Crear Producto'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
