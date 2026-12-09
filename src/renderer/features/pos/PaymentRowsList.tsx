import { Plus, Trash2 } from 'lucide-react';
import { CurrencyConfig, PaymentMethod } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';

export interface PaymentDraft {
  id: string;
  method: PaymentMethod;
  amountDisplay: string;
  tenderedDisplay: string;
  reference: string;
}

interface PaymentRowsListProps {
  payments: PaymentDraft[];
  currency: CurrencyConfig;
  onAddRow: () => void;
  onUpdateRow: (index: number, patch: Partial<PaymentDraft>) => void;
  onRemoveRow: (index: number) => void;
}

export function PaymentRowsList({
  payments,
  currency,
  onAddRow,
  onUpdateRow,
  onRemoveRow,
}: PaymentRowsListProps) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label>Métodos de pago</Label>
        <Button type="button" variant="outline" size="sm" onClick={onAddRow}>
          <Plus className="h-3.5 w-3.5" />
          Pago mixto
        </Button>
      </div>

      {payments.map((p, idx) => (
        <div key={p.id} className="grid grid-cols-12 items-end gap-2 rounded-lg border border-slate-200 p-2.5">
          <div className="col-span-4 space-y-1">
            <Label className="text-xs">Método</Label>
            <select
              value={p.method}
              onChange={(e) => onUpdateRow(idx, { method: e.target.value as PaymentMethod })}
              className="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs"
            >
              <option value="cash">Efectivo</option>
              <option value="transfer">Transferencia</option>
              <option value="card">Tarjeta</option>
              <option value="credit">Fiado / Crédito</option>
            </select>
          </div>

          <div className="col-span-3 space-y-1">
            <Label className="text-xs">Valor</Label>
            <Input
              type="number"
              min="1"
              step={currency.decimals === 2 ? '0.01' : '1'}
              value={p.amountDisplay}
              onChange={(e) => onUpdateRow(idx, { amountDisplay: e.target.value })}
              className="h-9 text-xs"
            />
          </div>

          <div className="col-span-4 space-y-1">
            <Label className="text-xs">{p.method === 'cash' ? 'Recibido' : 'Referencia'}</Label>
            {p.method === 'cash' ? (
              <Input
                type="number"
                min="0"
                step={currency.decimals === 2 ? '0.01' : '1'}
                value={p.tenderedDisplay}
                onChange={(e) => onUpdateRow(idx, { tenderedDisplay: e.target.value })}
                className="h-9 text-xs"
              />
            ) : (
              <Input
                value={p.reference}
                onChange={(e) => onUpdateRow(idx, { reference: e.target.value })}
                placeholder="# comp."
                className="h-9 text-xs"
              />
            )}
          </div>

          <div className="col-span-1 flex justify-end">
            {payments.length > 1 && (
              <Button type="button" variant="ghost" size="icon" onClick={() => onRemoveRow(idx)}>
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
