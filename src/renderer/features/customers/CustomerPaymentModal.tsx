import * as React from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { formatMoney, fromMinorUnits, toMinorUnits } from '@shared/domain';
import { Customer } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';

interface CustomerPaymentModalProps {
  customer: Customer | null;
  onClose: () => void;
  onRecorded: () => Promise<void>;
}

export function CustomerPaymentModal({
  customer,
  onClose,
  onRecorded,
}: CustomerPaymentModalProps) {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const [method, setMethod] = React.useState<'cash' | 'transfer' | 'card'>('cash');
  const [amountDisplay, setAmountDisplay] = React.useState('');
  const [reference, setReference] = React.useState('');
  const [note, setNote] = React.useState('');

  React.useEffect(() => {
    if (customer) {
      setAmountDisplay(String(fromMinorUnits(customer.currentDebtCents, currency.decimals)));
      setReference('');
      setNote('');
    }
  }, [customer, currency.decimals]);

  if (!customer) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const amountCents = toMinorUnits(Number(amountDisplay) || 0, currency.decimals);
    if (amountCents <= 0) {
      toast.warning('Monto inválido', 'Ingresa un abono mayor a 0.');
      return;
    }

    const res = await callApi(() =>
      getApi().customers.recordPayment({
        customerId: customer.id,
        method,
        amountCents,
        reference: reference.trim(),
        note: note.trim(),
      })
    );

    if (res) {
      toast.success(
        'Abono registrado en caja',
        `Saldo restante de ${res.customer.fullName}: ${formatMoney(res.customer.currentDebtCents, currency)}`
      );
      await onRecorded();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Registrar Abono a Fiado</h2>
            <p className="text-xs text-slate-500">
              {customer.fullName} · Deuda actual:{' '}
              <strong>{formatMoney(customer.currentDebtCents, currency)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="payMethod">Medio de pago</Label>
            <select
              id="payMethod"
              value={method}
              onChange={(e) => setMethod(e.target.value as 'cash' | 'transfer' | 'card')}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="cash">Efectivo (ingresa a caja del turno)</option>
              <option value="transfer">Transferencia</option>
              <option value="card">Tarjeta</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label htmlFor="payAmount">Valor del abono ({currency.code})</Label>
            <Input
              id="payAmount"
              type="number"
              min="1"
              step={currency.decimals === 2 ? '0.01' : '1'}
              value={amountDisplay}
              onChange={(e) => setAmountDisplay(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="payRef">Referencia / Comprobante</Label>
            <Input
              id="payRef"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="payNote">Nota</Label>
            <Input id="payNote" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Opcional" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Guardar Abono</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
