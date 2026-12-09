import * as React from 'react';
import { Cloud, RefreshCw } from 'lucide-react';
import { SyncStatusSummary } from '@shared/contracts';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';

export function CloudSyncTab() {
  const { config, setConfig } = useConfigStore();
  const [status, setStatus] = React.useState<SyncStatusSummary | null>(null);
  const [enabled, setEnabled] = React.useState(config?.cloudSync.enabled ?? false);
  const [provider, setProvider] = React.useState<'none' | 'rest' | 'supabase' | 'firebase'>(
    config?.cloudSync.provider ?? 'none'
  );
  const [endpointUrl, setEndpointUrl] = React.useState(config?.cloudSync.endpointUrl ?? '');
  const [plainApiKey, setPlainApiKey] = React.useState('');

  const loadStatus = React.useCallback(async () => {
    const s = await callApi(() => getApi().system.getSyncStatus(), { silentError: true });
    if (s) setStatus(s);
  }, []);

  React.useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleSave = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const updated = await callApi(() =>
      getApi().system.updateConfig({
        cloudSync: {
          enabled,
          provider,
          endpointUrl: endpointUrl.trim() || null,
          plainApiKey: plainApiKey.trim() ? plainApiKey.trim() : undefined,
        },
      })
    );
    if (updated) {
      setConfig(updated);
      setPlainApiKey('');
      toast.success('Configuración de nube guardada', 'Credenciales cifradas con safeStorage.');
      await loadStatus();
    }
  };

  const handleSyncNow = async (): Promise<void> => {
    const res = await callApi(() => getApi().system.triggerSync());
    if (res) {
      toast.success(
        'Sincronización completada',
        `Subidos: ${res.pushedCount}, Conflictos: ${res.conflictsDetected}`
      );
      await loadStatus();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cloud className="h-4 w-4" />
            Estado de Sincronización Offline-First
          </CardTitle>
          <CardDescription>
            Todos los registros usan UUID v4 y cola local `syncStatus`.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span>Estado:</span>
            <Badge variant={status?.enabled ? 'success' : 'secondary'}>
              {status?.enabled ? `Activo (${status.provider})` : '100% Offline Local'}
            </Badge>
          </div>
          <div className="flex justify-between">
            <span>Registros pendientes por subir:</span>
            <strong className="font-mono">{status?.pendingCount ?? 0}</strong>
          </div>
          <div className="flex justify-between">
            <span>Conflictos:</span>
            <strong className="font-mono">{status?.conflictCount ?? 0}</strong>
          </div>
          <Button type="button" variant="outline" className="w-full" onClick={() => void handleSyncNow()}>
            <RefreshCw className="h-4 w-4" />
            Sincronizar Ahora
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configurar Endpoint Nube</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
              Habilitar sincronización con la nube
            </label>
            <div className="space-y-1">
              <Label htmlFor="syncProvider">Proveedor</Label>
              <select
                id="syncProvider"
                value={provider}
                onChange={(e) => setProvider(e.target.value as 'none' | 'rest' | 'supabase' | 'firebase')}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="none">Ninguno (Offline)</option>
                <option value="rest">API REST Propia</option>
                <option value="supabase">Supabase</option>
                <option value="firebase">Firebase</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="syncUrl">URL del Endpoint</Label>
              <Input
                id="syncUrl"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder="https://api.mitienda.com"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="syncKey">
                API Key / Token {config?.cloudSync.hasApiKey ? '(Ya configurada)' : ''}
              </Label>
              <Input
                id="syncKey"
                type="password"
                value={plainApiKey}
                onChange={(e) => setPlainApiKey(e.target.value)}
                placeholder="Dejar vacío para conservar actual"
              />
            </div>
            <Button type="submit" className="w-full">Guardar Configuración Nube</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
