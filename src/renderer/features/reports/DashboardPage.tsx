import * as React from 'react';
import { Download } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { DashboardMetrics } from '@shared/contracts';
import { formatMoney } from '@shared/domain';
import { Sale } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { callApi, getApi } from '@renderer/lib/api';
import { cn } from '@renderer/lib/utils';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';
import { SalesHistoryTable } from './SalesHistoryTable';

type RangeOption = 'today' | 'week' | 'month';

export function DashboardPage() {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const [range, setRange] = React.useState<RangeOption>('today');
  const [metrics, setMetrics] = React.useState<DashboardMetrics | null>(null);
  const [sales, setSales] = React.useState<Sale[]>([]);

  const loadAll = React.useCallback(async () => {
    const [m, s] = await Promise.all([
      callApi(() => getApi().reports.dashboard({ range })),
      callApi(() => getApi().sales.list({})),
    ]);
    if (m) setMetrics(m);
    if (s) setSales(s);
  }, [range]);

  React.useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleExport = async (dataset: 'sales' | 'products' | 'kardex' | 'customers'): Promise<void> => {
    const res = await callApi(() => getApi().reports.export({ dataset, format: 'csv' }));
    if (res) {
      toast.success('Reporte exportado', `${res.rowCount} fila(s) guardadas en ${res.savedPath}`);
    }
  };

  const handleVoid = async (sale: Sale): Promise<void> => {
    const res = await callApi(() =>
      getApi().sales.void({ saleId: sale.id, reason: 'Anulación desde historial de reportes' })
    );
    if (res) {
      toast.success('Venta anulada', `Recibo ${res.receiptNumber} revertido.`);
      await loadAll();
    }
  };

  const handleReprint = async (sale: Sale): Promise<void> => {
    const res = await callApi(() => getApi().sales.reprintTicket({ saleId: sale.id }));
    if (res?.printed) {
      toast.success('Ticket enviado a impresora', sale.receiptNumber);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-200/70 p-1">
          {([
            ['today', 'Hoy'],
            ['week', 'Últimos 7 días'],
            ['month', 'Este mes'],
          ] as Array<[RangeOption, string]>).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setRange(val)}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium cursor-pointer',
                range === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void handleExport('sales')}>
            <Download className="h-3.5 w-3.5" />
            Exportar Ventas CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleExport('products')}>
            <Download className="h-3.5 w-3.5" />
            Inventario CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void handleExport('customers')}>
            <Download className="h-3.5 w-3.5" />
            Fiados CSV
          </Button>
        </div>
      </div>

      {metrics && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">Ventas Totales ({metrics.salesCount})</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-bold">{formatMoney(metrics.grossSalesCents, currency)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">Ganancia Estimada</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-bold text-emerald-700">
                  {formatMoney(metrics.estimatedProfitCents, currency)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">Ticket Promedio</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-bold">{formatMoney(metrics.averageTicketCents, currency)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">Cartera Fiados</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-2xl font-bold text-amber-700">
                  {formatMoney(metrics.totalReceivablesCents, currency)}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Medios de Pago</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Efectivo</span><span className="font-mono font-semibold">{formatMoney(metrics.paymentBreakdown.cashCents, currency)}</span></div>
                <div className="flex justify-between"><span>Transferencia</span><span className="font-mono font-semibold">{formatMoney(metrics.paymentBreakdown.transferCents, currency)}</span></div>
                <div className="flex justify-between"><span>Tarjeta</span><span className="font-mono font-semibold">{formatMoney(metrics.paymentBreakdown.cardCents, currency)}</span></div>
                <div className="flex justify-between"><span>Fiado / Crédito</span><span className="font-mono font-semibold">{formatMoney(metrics.paymentBreakdown.creditCents, currency)}</span></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top 5 Productos Más Vendidos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {metrics.topProducts.length === 0 ? (
                  <p className="text-slate-500">Sin ventas en este rango.</p>
                ) : (
                  metrics.topProducts.map((tp) => (
                    <div key={tp.productId} className="flex justify-between">
                      <span>{tp.productName} ({tp.quantitySold})</span>
                      <span className="font-mono font-semibold">{formatMoney(tp.revenueCents, currency)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <SalesHistoryTable
        sales={sales}
        currency={currency}
        onReprint={(s) => void handleReprint(s)}
        onVoid={(s) => void handleVoid(s)}
      />
    </div>
  );
}
