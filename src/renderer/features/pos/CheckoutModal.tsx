import * as React from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { PaymentInputDto } from '@shared/contracts';
import { formatMoney, fromMinorUnits, toMinorUnits } from '@shared/domain';
import { Customer } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';
import { PaymentDraft, PaymentRowsList } from './PaymentRowsList';

interface CheckoutModalProps {
  isOpen: boolean;
  totalCents: number;
  customerId: string | null;
  onSelectCustomer: (id: string | null) => void;
  onClose: () => void;
  onConfirm: (payments: PaymentInputDto[], printTicket: boolean) => Promise<void>;
}

export function CheckoutModal({
  isOpen,
  totalCents,
  customerId,
  onSelectCustomer,
  onClose,
  onConfirm,
}: CheckoutModalProps) {
  const config = useConfigStore((s) => s.config);
  const currency = config?.currency ?? DEFAULT_CURRENCY;

  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [payments, setPayments] = React.useState<PaymentDraft[]>([]);
  const [printTicket, setPrintTicket] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    const totalDisp = String(fromMinorUnits(totalCents, currency.decimals));
    setPayments([
      { id: 'p1', method: 'cash', amountDisplay: totalDisp, tenderedDisplay: totalDisp, reference: '' },
    ]);
    setPrintTicket(Boolean(config?.printer.enabled && config.printer.autoPrintOnSale));
    void (async () => {
      const list = await callApi(() => getApi().customers.list({}), { silentError: true });
      if (list) setCustomers(list);
    })();
  }, [isOpen, totalCents, currency.decimals, config]);

  if (!isOpen) {
    return null;
  }

  const totalAppliedCents = payments.reduce(
    (acc, p) => acc + Math.max(0, toMinorUnits(Number(p.amountDisplay) || 0, currency.decimals)),
    0
  );
  const remainingCents = totalCents - totalAppliedCents;
  const hasCredit = payments.some((p) => p.method === 'credit');

  const cashChangeCents = payments.reduce((acc, p) => {
    if (p.method !== 'cash') return acc;
    const amt = Math.max(0, toMinorUnits(Number(p.amountDisplay) || 0, currency.decimals));
    const tend = Math.max(0, toMinorUnits(Number(p.tenderedDisplay) || 0, currency.decimals));
    return acc + Math.max(0, tend - amt);
  }, 0);

  const addPaymentRow = (): void => {
    const remDisp = String(fromMinorUnits(Math.max(0, remainingCents), currency.decimals));
    setPayments((prev) => [
      ...prev,
      { id: `${Date.now()}`, method: 'transfer', amountDisplay: remDisp, tenderedDisplay: remDisp, reference: '' },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (remainingCents !== 0) {
      toast.warning('Total incompleto', 'La suma de los pagos debe coincidir exactamente con el total.');
      return;
    }
    if (hasCredit && !customerId) {
      toast.warning('Cliente requerido', 'Selecciona un cliente para registrar el pago fiado.');
      return;
    }

    const dtoPayments: PaymentInputDto[] = payments.map((p) => ({
      method: p.method,
      amountCents: toMinorUnits(Number(p.amountDisplay) || 0, currency.decimals),
      tenderedCents:
        p.method === 'cash'
          ? toMinorUnits(Number(p.tenderedDisplay) || 0, currency.decimals)
          : null,
      reference: p.reference.trim() || undefined,
    }));

    setIsSubmitting(true);
    await onConfirm(dtoPayments, printTicket);
    setIsSubmitting(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Cobrar Venta (F12)</h2>
            <p className="text-sm text-slate-500">
              Total a pagar: <strong className="font-mono text-slate-900">{formatMoney(totalCents, currency)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <PaymentRowsList
            payments={payments}
            currency={currency}
            onAddRow={addPaymentRow}
            onUpdateRow={(idx, patch) =>
              setPayments((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)))
            }
            onRemoveRow={(idx) => setPayments((prev) => prev.filter((_, i) => i !== idx))}
          />

          <div className="space-y-1">
            <Label htmlFor="checkoutCustomer">Cliente {hasCredit ? '(Obligatorio para fiado)' : '(Opcional)'}</Label>
            <select
              id="checkoutCustomer"
              value={customerId ?? ''}
              onChange={(e) => onSelectCustomer(e.target.value || null)}
              className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">Consumidor final</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} {c.currentDebtCents > 0 ? `(Deuda: ${formatMoney(c.currentDebtCents, currency)})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm">
            <span>Vuelto a entregar:</span>
            <strong className="font-mono text-lg text-emerald-700">
              {formatMoney(cashChangeCents, currency)}
            </strong>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={printTicket} onChange={(e) => setPrintTicket(e.target.checked)} />
            Imprimir ticket térmico al confirmar
          </label>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar (Esc)</Button>
            <Button type="submit" disabled={isSubmitting || remainingCents !== 0}>
              {isSubmitting ? 'Procesando...' : 'Confirmar Venta'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
