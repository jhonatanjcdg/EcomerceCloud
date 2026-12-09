import * as React from 'react';
import { Banknote, Pencil, Plus, Search } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { formatMoney } from '@shared/domain';
import { Customer } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { callApi, getApi } from '@renderer/lib/api';
import { useCashRegisterStore } from '@renderer/stores/cash-register.store';
import { useConfigStore } from '@renderer/stores/config.store';
import { CustomerFormModal } from './CustomerFormModal';
import { CustomerPaymentModal } from './CustomerPaymentModal';

export function CustomersPage() {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const refreshCash = useCashRegisterStore((s) => s.refresh);

  const [customers, setCustomers] = React.useState<Customer[]>([]);
  const [search, setSearch] = React.useState('');
  const [withDebtOnly, setWithDebtOnly] = React.useState(false);
  const [isFormOpen, setIsFormOpen] = React.useState(false);
  const [editingCustomer, setEditingCustomer] = React.useState<Customer | null>(null);
  const [payingCustomer, setPayingCustomer] = React.useState<Customer | null>(null);

  const loadCustomers = React.useCallback(async () => {
    const list = await callApi(() =>
      getApi().customers.list({
        search: search.trim() || undefined,
        withDebtOnly,
      })
    );
    if (list) setCustomers(list);
  }, [search, withDebtOnly]);

  React.useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const totalDebtCents = customers.reduce((acc, c) => acc + c.currentDebtCents, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-64">
            <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, documento o teléfono..."
              className="pl-9"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={withDebtOnly}
              onChange={(e) => setWithDebtOnly(e.target.checked)}
            />
            Solo con deuda (Fiados)
          </label>
        </div>

        <div className="flex items-center gap-3">
          <Badge variant="warning" className="px-3 py-1 text-xs">
            Cartera total: {formatMoney(totalDebtCents, currency)}
          </Badge>
          <Button
            type="button"
            onClick={() => {
              setEditingCustomer(null);
              setIsFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nuevo Cliente
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Documento / Teléfono</th>
                  <th className="px-4 py-3 text-right">Cupo Crédito</th>
                  <th className="px-4 py-3 text-right">Deuda Actual</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No hay clientes registrados.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5 font-medium">{c.fullName}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        <div>{c.documentId || '—'}</div>
                        <div>{c.phone || ''}</div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">
                        {c.allowCredit
                          ? c.creditLimitCents > 0
                            ? formatMoney(c.creditLimitCents, currency)
                            : 'Sin límite'
                          : 'Bloqueado'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge variant={c.currentDebtCents > 0 ? 'destructive' : 'success'}>
                          {formatMoney(c.currentDebtCents, currency)}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          {c.currentDebtCents > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setPayingCustomer(c)}
                            >
                              <Banknote className="h-4 w-4" />
                              Abonar
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              setEditingCustomer(c);
                              setIsFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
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

      <CustomerFormModal
        isOpen={isFormOpen}
        editingCustomer={editingCustomer}
        onClose={() => setIsFormOpen(false)}
        onSaved={loadCustomers}
      />
      <CustomerPaymentModal
        customer={payingCustomer}
        onClose={() => setPayingCustomer(null)}
        onRecorded={async () => {
          await loadCustomers();
          await refreshCash();
        }}
      />
    </div>
  );
}
