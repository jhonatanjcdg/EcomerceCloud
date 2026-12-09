import * as React from 'react';
import { X } from 'lucide-react';
import { InventoryMovementType, Product } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { toast } from '@renderer/stores/toast.store';

interface StockAdjustmentModalProps {
  product: Product | null;
  onClose: () => void;
  onAdjusted: () => Promise<void>;
}

const OUTBOUND_TYPES = new Set<InventoryMovementType>(['adjustment_out', 'shrinkage']);

export function StockAdjustmentModal({
  product,
  onClose,
  onAdjusted,
}: StockAdjustmentModalProps) {
  const [type, setType] = React.useState<InventoryMovementType>('purchase_in');
  const [quantity, setQuantity] = React.useState('1');
  const [note, setNote] = React.useState('');

  if (!product) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const absQty = Math.abs(Number(quantity) || 0);
    if (absQty <= 0) {
      toast.warning('Cantidad inválida', 'Ingresa una cantidad mayor a 0.');
      return;
    }

    const delta = OUTBOUND_TYPES.has(type) ? -absQty : absQty;
    const res = await callApi(() =>
      getApi().inventory.adjustStock({
        productId: product.id,
        type,
        quantityDelta: delta,
        note: note.trim() || 'Ajuste manual desde inventario',
      })
    );

    if (res) {
      toast.success(
        'Stock actualizado',
        `${res.product.name}: nuevo stock ${res.product.stock}`
      );
      await onAdjusted();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Ajustar Stock</h2>
            <p className="text-xs text-slate-500">
              {product.name} · Stock actual: <strong>{product.stock}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="adjType">Tipo de movimiento</Label>
            <select
              id="adjType"
              value={type}
              onChange={(e) => setType(e.target.value as InventoryMovementType)}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="purchase_in">Entrada por Compra (+)</option>
              <option value="adjustment_in">Ajuste Positivo (+)</option>
              <option value="adjustment_out">Ajuste Negativo (-)</option>
              <option value="shrinkage">Merma / Vencimiento (-)</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="adjQty">Cantidad</Label>
            <Input
              id="adjQty"
              type="number"
              min="0.001"
              step="0.001"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="adjNote">Motivo / Observación</Label>
            <Input
              id="adjNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Factura proveedor #1042"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Registrar Movimiento</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
