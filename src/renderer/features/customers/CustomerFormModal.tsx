import * as React from 'react';
import { X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { fromMinorUnits, toMinorUnits } from '@shared/domain';
import { Customer } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { usePermission } from '@renderer/hooks/usePermission';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';

interface CustomerFormModalProps {
  isOpen: boolean;
  editingCustomer: Customer | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export function CustomerFormModal({
  isOpen,
  editingCustomer,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const canEditCredit = usePermission('customers:edit_credit_limit');

  const [fullName, setFullName] = React.useState('');
  const [documentId, setDocumentId] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [creditLimitDisplay, setCreditLimitDisplay] = React.useState('0');
  const [allowCredit, setAllowCredit] = React.useState(true);

  React.useEffect(() => {
    if (!isOpen) return;
    if (editingCustomer) {
      setFullName(editingCustomer.fullName);
      setDocumentId(editingCustomer.documentId);
      setPhone(editingCustomer.phone);
      setAddress(editingCustomer.address);
      setCreditLimitDisplay(String(fromMinorUnits(editingCustomer.creditLimitCents, currency.decimals)));
      setAllowCredit(editingCustomer.allowCredit);
      return;
    }
    setFullName(''); setDocumentId(''); setPhone(''); setAddress('');
    setCreditLimitDisplay('0'); setAllowCredit(true);
  }, [isOpen, editingCustomer, currency.decimals]);

  if (!isOpen) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const creditLimitCents = Math.max(
      0,
      toMinorUnits(Number(creditLimitDisplay) || 0, currency.decimals)
    );

    const saved = await callApi(() =>
      getApi().customers.upsert({
        id: editingCustomer?.id,
        fullName: fullName.trim(),
        documentId: documentId.trim(),
        phone: phone.trim(),
        address: address.trim(),
        creditLimitCents: canEditCredit ? creditLimitCents : undefined,
        allowCredit: canEditCredit ? allowCredit : undefined,
      })
    );

    if (saved) {
      toast.success(editingCustomer ? 'Cliente actualizado' : 'Cliente creado', saved.fullName);
      await onSaved();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">
            {editingCustomer ? 'Editar Cliente' : 'Nuevo Cliente'}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="custName">Nombre completo</Label>
            <Input id="custName" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="custDoc">Documento / NIT</Label>
              <Input id="custDoc" value={documentId} onChange={(e) => setDocumentId(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="custPhone">Teléfono</Label>
              <Input id="custPhone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="custAddress">Dirección</Label>
            <Input id="custAddress" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>

          {canEditCredit && (
            <>
              <div className="space-y-1">
                <Label htmlFor="custCredit">Cupo máximo de fiado ({currency.code}, 0 = sin límite)</Label>
                <Input
                  id="custCredit"
                  type="number"
                  min="0"
                  step={currency.decimals === 2 ? '0.01' : '1'}
                  value={creditLimitDisplay}
                  onChange={(e) => setCreditLimitDisplay(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowCredit}
                  onChange={(e) => setAllowCredit(e.target.checked)}
                />
                Permitir ventas a crédito (fiado)
              </label>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Guardar</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
