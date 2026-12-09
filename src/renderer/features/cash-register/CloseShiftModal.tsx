import * as React from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { CashLiveSummary } from '@shared/contracts';
import { calculateDiscrepancy, formatMoney, toMinorUnits } from '@shared/domain';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';

interface CloseShiftModalProps {
  isOpen: boolean;
  liveSummary: CashLiveSummary | null;
  onClose: () => void;
  onClosed: () => Promise<void>;
}

export function CloseShiftModal({
  isOpen,
  liveSummary,
  onClose,
  onClosed,
}: CloseShiftModalProps) {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const [countedDisplay, setCountedDisplay] = React.useState('0');
  const [closingNotes, setClosingNotes] = React.useState('');

  React.useEffect(() => {
    if (isOpen && liveSummary) {
      setCountedDisplay(String(liveSummary.expectedCashCents / (currency.decimals === 2 ? 100 : 1)));
      setClosingNotes('');
    }
  }, [isOpen, liveSummary, currency.decimals]);

  if (!isOpen || !liveSummary) {
    return null;
  }

  const countedCents = Math.max(0, toMinorUnits(Number(countedDisplay) || 0, currency.decimals));
  const discrepancyCents = calculateDiscrepancy(countedCents, liveSummary.expectedCashCents);

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const closed = await callApi(() =>
      getApi().cash.close({
        countedCashCents: countedCents,
        closingNotes: closingNotes.trim() || undefined,
      })
    );
    if (closed) {
      toast.success('Caja cerrada', 'El arqueo del turno se guardó correctamente.');
      await onClosed();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Cerrar Caja y Arqueo</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg bg-slate-50 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">Efectivo esperado en caja:</span>
              <span className="font-mono font-semibold">
                {formatMoney(liveSummary.expectedCashCents, currency)}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="countedCash">Efectivo contado ({currency.code})</Label>
            <Input
              id="countedCash"
              type="number"
              min="0"
              step={currency.decimals === 2 ? '0.01' : '1'}
              value={countedDisplay}
              onChange={(e) => setCountedDisplay(e.target.value)}
              required
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <span className="text-slate-600">Diferencia (Sobrante / Faltante):</span>
            <span
              className={
                discrepancyCents === 0
                  ? 'font-mono font-semibold text-emerald-700'
                  : discrepancyCents > 0
                    ? 'font-mono font-semibold text-amber-600'
                    : 'font-mono font-semibold text-red-600'
              }
            >
              {discrepancyCents > 0 ? '+' : ''}
              {formatMoney(discrepancyCents, currency)}
            </span>
          </div>

          <div className="space-y-1">
            <Label htmlFor="closingNotes">Observaciones del cierre</Label>
            <Input
              id="closingNotes"
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              placeholder="Opcional"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="destructive">
              Confirmar Cierre
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
