import { formatMoney } from '@shared/domain';
import { CashRegister, CurrencyConfig } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';

interface CashHistoryTableProps {
  history: CashRegister[];
  currency: CurrencyConfig;
}

export function CashHistoryTable({ history, currency }: CashHistoryTableProps) {
  if (history.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Historial de Turnos y Arqueos</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Apertura</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Base</th>
                <th className="px-4 py-2.5 text-right">Esperado</th>
                <th className="px-4 py-2.5 text-right">Contado</th>
                <th className="px-4 py-2.5 text-right">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2 text-xs">
                    {new Date(h.openedAt).toLocaleString('es-CO')}
                  </td>
                  <td className="px-4 py-2">
                    <Badge variant={h.status === 'open' ? 'success' : 'secondary'}>
                      {h.status === 'open' ? 'Abierta' : 'Cerrada'}
                    </Badge>
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {formatMoney(h.openingFloatCents, currency)}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {h.expectedCashCents !== null
                      ? formatMoney(h.expectedCashCents, currency)
                      : '—'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {h.countedCashCents !== null
                      ? formatMoney(h.countedCashCents, currency)
                      : '—'}
                  </td>
                  <td className="px-4 py-2 text-right font-mono">
                    {h.discrepancyCents !== null
                      ? formatMoney(h.discrepancyCents, currency)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
