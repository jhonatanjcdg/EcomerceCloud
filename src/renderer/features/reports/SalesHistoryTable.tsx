import { Ban, Printer } from 'lucide-react';
import { formatMoney } from '@shared/domain';
import { CurrencyConfig, Sale } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';

interface SalesHistoryTableProps {
  sales: Sale[];
  currency: CurrencyConfig;
  onReprint: (sale: Sale) => void;
  onVoid: (sale: Sale) => void;
}

export function SalesHistoryTable({
  sales,
  currency,
  onReprint,
  onVoid,
}: SalesHistoryTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Historial de Ventas Recientes</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2.5">Recibo</th>
                <th className="px-4 py-2.5">Fecha</th>
                <th className="px-4 py-2.5">Ítems</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sales.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    No hay ventas registradas aún.
                  </td>
                </tr>
              ) : (
                sales.slice(0, 25).map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 font-mono text-xs font-semibold">{s.receiptNumber}</td>
                    <td className="px-4 py-2 text-xs text-slate-500">
                      {new Date(s.createdAt).toLocaleString('es-CO')}
                    </td>
                    <td className="px-4 py-2 text-xs">{s.items.length}</td>
                    <td className="px-4 py-2">
                      <Badge variant={s.status === 'completed' ? 'success' : 'destructive'}>
                        {s.status === 'completed' ? 'Completada' : 'Anulada'}
                      </Badge>
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">
                      {formatMoney(s.totalCents, currency)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Reimprimir Ticket"
                          onClick={() => onReprint(s)}
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        {s.status === 'completed' && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            title="Anular Venta"
                            onClick={() => onVoid(s)}
                          >
                            <Ban className="h-4 w-4 text-red-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
