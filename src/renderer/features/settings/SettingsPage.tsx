import * as React from 'react';
import { RefreshCw } from 'lucide-react';
import { PrinterDevice } from '@shared/contracts';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { cn } from '@renderer/lib/utils';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';
import { BackupTab } from './BackupTab';
import { CloudSyncTab } from './CloudSyncTab';

export function SettingsPage() {
  const { config, setConfig } = useConfigStore();
  const [tab, setTab] = React.useState<'store' | 'backups' | 'cloud'>('backups');

  const [storeName, setStoreName] = React.useState(config?.storeName ?? '');
  const [taxId, setTaxId] = React.useState(config?.taxId ?? '');
  const [address, setAddress] = React.useState(config?.address ?? '');
  const [phone, setPhone] = React.useState(config?.phone ?? '');
  const [printerEnabled, setPrinterEnabled] = React.useState(config?.printer.enabled ?? false);
  const [deviceName, setDeviceName] = React.useState(config?.printer.deviceName ?? '');
  const [paperWidthMm, setPaperWidthMm] = React.useState<58 | 80>(
    config?.printer.paperWidthMm ?? 80
  );
  const [printers, setPrinters] = React.useState<PrinterDevice[]>([]);

  React.useEffect(() => {
    if (tab !== 'store') return;
    void (async () => {
      const list = await callApi(() => getApi().system.listPrinters(), { silentError: true });
      if (list) setPrinters(list);
    })();
  }, [tab]);

  const handleSaveStore = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const updated = await callApi(() =>
      getApi().system.updateConfig({
        storeName: storeName.trim(),
        taxId: taxId.trim(),
        address: address.trim(),
        phone: phone.trim(),
        printer: {
          enabled: printerEnabled,
          deviceName,
          paperWidthMm,
          autoPrintOnSale: config?.printer.autoPrintOnSale ?? false,
          copies: config?.printer.copies ?? 1,
        },
      })
    );
    if (updated) {
      setConfig(updated);
      toast.success('Configuración guardada', updated.storeName);
    }
  };

  const handleCheckUpdates = async (): Promise<void> => {
    const res = await callApi(() => getApi().system.checkForUpdates());
    if (res) {
      toast.info('Actualizaciones', `Estado: ${res.status}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-200/70 p-1">
          {([
            ['backups', 'Respaldos'],
            ['cloud', 'Nube (Sync)'],
            ['store', 'Tienda e Impresora'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm font-medium cursor-pointer',
                tab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => void handleCheckUpdates()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Buscar Actualizaciones
        </Button>
      </div>

      {tab === 'backups' && <BackupTab />}
      {tab === 'cloud' && <CloudSyncTab />}
      {tab === 'store' && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="text-base">Datos de Tienda e Impresora Térmica</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveStore} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="cfgStoreName">Nombre del Negocio</Label>
                <Input id="cfgStoreName" value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cfgTaxId">NIT / RUC</Label>
                  <Input id="cfgTaxId" value={taxId} onChange={(e) => setTaxId(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfgPhone">Teléfono</Label>
                  <Input id="cfgPhone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cfgAddress">Dirección</Label>
                <Input id="cfgAddress" value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>

              <label className="flex items-center gap-2 pt-2 text-sm cursor-pointer">
                <input type="checkbox" checked={printerEnabled} onChange={(e) => setPrinterEnabled(e.target.checked)} />
                Habilitar impresión térmica de tickets
              </label>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="cfgPrinter">Impresora</Label>
                  <select
                    id="cfgPrinter"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="">Predeterminada del sistema</option>
                    {printers.map((p) => (
                      <option key={p.name} value={p.name}>{p.displayName}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cfgPaper">Ancho papel</Label>
                  <select
                    id="cfgPaper"
                    value={paperWidthMm}
                    onChange={(e) => setPaperWidthMm(Number(e.target.value) as 58 | 80)}
                    className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value={80}>80 mm</option>
                    <option value={58}>58 mm</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button type="submit">Guardar Cambios</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    void callApi(() =>
                      getApi().system.testPrint({ deviceName: deviceName || undefined, paperWidthMm })
                    )
                  }
                >
                  Imprimir Prueba
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
