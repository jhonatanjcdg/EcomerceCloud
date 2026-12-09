import * as React from 'react';
import { ArrowDownCircle, ArrowUpCircle, Lock, Unlock } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { formatMoney, toMinorUnits } from '@shared/domain';
import { CashRegister } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { usePermission } from '@renderer/hooks/usePermission';
import { callApi, getApi } from '@renderer/lib/api';
import { useCashRegisterStore } from '@renderer/stores/cash-register.store';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';
import { CashHistoryTable } from './CashHistoryTable';
import { CloseShiftModal } from './CloseShiftModal';

export function CashRegisterPage() {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const { session, liveSummary, refresh } = useCashRegisterStore();
  const canViewHistory = usePermission('cash:view_history');

  const [openingFloatDisplay, setOpeningFloatDisplay] = React.useState('0');
  const [movType, setMovType] = React.useState<'cash_in' | 'cash_out'>('cash_in');
  const [movAmountDisplay, setMovAmountDisplay] = React.useState('');
  const [movReason, setMovReason] = React.useState('');
  const [isCloseModalOpen, setIsCloseModalOpen] = React.useState(false);
  const [history, setHistory] = React.useState<CashRegister[]>([]);

  const loadHistory = React.useCallback(async () => {
    if (!canViewHistory) return;
    const rows = await callApi(() => getApi().cash.listHistory({}), { silentError: true });
    if (rows) setHistory(rows.slice(0, 15));
  }, [canViewHistory]);

  React.useEffect(() => {
    void refresh();
    void loadHistory();
  }, [refresh, loadHistory]);

  const handleOpenCash = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const openingFloatCents = Math.max(
      0,
      toMinorUnits(Number(openingFloatDisplay) || 0, currency.decimals)
    );
    const opened = await callApi(() => getApi().cash.open({ openingFloatCents }));
    if (opened) {
      toast.success('Caja abierta', `Base inicial: ${formatMoney(openingFloatCents, currency)}`);
      await refresh();
      await loadHistory();
    }
  };

  const handleAddMovement = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const amountCents = toMinorUnits(Number(movAmountDisplay) || 0, currency.decimals);
    if (amountCents <= 0) {
      toast.warning('Monto inválido', 'Ingresa un valor mayor a 0.');
      return;
    }
    const created = await callApi(() =>
      getApi().cash.addMovement({ type: movType, amountCents, reason: movReason.trim() })
    );
    if (created) {
      toast.success('Movimiento registrado', created.reason);
      setMovAmountDisplay('');
      setMovReason('');
      await refresh();
    }
  };

  return (
    <div className="space-y-6">
      {!session || !liveSummary ? (
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Unlock className="h-4 w-4" />
              Abrir Turno de Caja
            </CardTitle>
            <CardDescription>
              Ingresa la base inicial de efectivo para comenzar a vender y registrar abonos.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleOpenCash} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="openingFloat">Base inicial ({currency.code})</Label>
                <Input
                  id="openingFloat"
                  type="number"
                  min="0"
                  step={currency.decimals === 2 ? '0.01' : '1'}
                  value={openingFloatDisplay}
                  onChange={(e) => setOpeningFloatDisplay(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full">
                Abrir Caja
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Turno Activo</CardTitle>
                <CardDescription>
                  Abierto: {new Date(session.openedAt).toLocaleString('es-CO')} · {liveSummary.salesCount} venta(s)
                </CardDescription>
              </div>
              <Button type="button" variant="destructive" onClick={() => setIsCloseModalOpen(true)}>
                <Lock className="h-4 w-4" />
                Cerrar Caja (Arqueo)
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Base Inicial</p>
                <p className="font-mono text-base font-semibold">{formatMoney(liveSummary.openingFloatCents, currency)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Ventas Efectivo</p>
                <p className="font-mono text-base font-semibold">{formatMoney(liveSummary.cashSalesCents, currency)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Abonos Efectivo</p>
                <p className="font-mono text-base font-semibold">{formatMoney(liveSummary.customerPaymentsCashCents, currency)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Entradas / Salidas</p>
                <p className="font-mono text-sm font-semibold">
                  +{formatMoney(liveSummary.cashInCents, currency)} / -{formatMoney(liveSummary.cashOutCents, currency)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Transf. / Tarjeta / Fiado</p>
                <p className="font-mono text-xs font-medium">
                  {formatMoney(liveSummary.transferSalesCents + liveSummary.cardSalesCents, currency)} / {formatMoney(liveSummary.creditSalesCents, currency)}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700">Efectivo Esperado</p>
                <p className="font-mono text-lg font-bold text-emerald-800">
                  {formatMoney(liveSummary.expectedCashCents, currency)}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Movimiento de Efectivo</CardTitle>
              <CardDescription>Registra entradas de cambio o pagos a proveedores.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddMovement} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={movType === 'cash_in' ? 'default' : 'outline'}
                    onClick={() => setMovType('cash_in')}
                  >
                    <ArrowDownCircle className="h-4 w-4" />
                    Entrada
                  </Button>
                  <Button
                    type="button"
                    variant={movType === 'cash_out' ? 'default' : 'outline'}
                    onClick={() => setMovType('cash_out')}
                  >
                    <ArrowUpCircle className="h-4 w-4" />
                    Salida
                  </Button>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="movAmount">Monto ({currency.code})</Label>
                  <Input
                    id="movAmount"
                    type="number"
                    min="1"
                    step={currency.decimals === 2 ? '0.01' : '1'}
                    value={movAmountDisplay}
                    onChange={(e) => setMovAmountDisplay(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="movReason">Motivo</Label>
                  <Input
                    id="movReason"
                    value={movReason}
                    onChange={(e) => setMovReason(e.target.value)}
                    placeholder="Ej. Pago domicilio / Base extra"
                    required
                  />
                </div>
                <Button type="submit" className="w-full">
                  Registrar
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {canViewHistory && <CashHistoryTable history={history} currency={currency} />}

      <CloseShiftModal
        isOpen={isCloseModalOpen}
        liveSummary={liveSummary}
        onClose={() => setIsCloseModalOpen(false)}
        onClosed={async () => {
          await refresh();
          await loadHistory();
        }}
      />
    </div>
  );
}
