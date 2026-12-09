import * as React from 'react';
import { Download, FolderUp, Plus } from 'lucide-react';
import { BackupEntry } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { callApi, getApi } from '@renderer/lib/api';
import { toast } from '@renderer/stores/toast.store';

export function BackupTab() {
  const [backups, setBackups] = React.useState<BackupEntry[]>([]);

  const loadBackups = React.useCallback(async () => {
    const list = await callApi(() => getApi().system.listBackups());
    if (list) setBackups(list);
  }, []);

  React.useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleCreateManual = async (): Promise<void> => {
    const created = await callApi(() => getApi().system.createManualBackup());
    if (created) {
      toast.success('Respaldo creado', `${created.fileCount} archivo(s) respaldados.`);
      await loadBackups();
    }
  };

  const handleExport = async (): Promise<void> => {
    const res = await callApi(() => getApi().system.exportBackup());
    if (res) {
      toast.success('Copia exportada', res.exportedPath);
    }
  };

  const handleRestore = async (): Promise<void> => {
    const res = await callApi(() =>
      getApi().system.restoreBackup({ source: 'file-dialog' })
    );
    if (res?.restored) {
      toast.success('Copia restaurada', 'Se creó respaldo previo en ' + res.backupCreatedPath);
      await loadBackups();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => void handleCreateManual()}>
          <Plus className="h-4 w-4" />
          Crear Respaldo Local
        </Button>
        <Button type="button" variant="outline" onClick={() => void handleExport()}>
          <Download className="h-4 w-4" />
          Exportar Copia (.json)
        </Button>
        <Button type="button" variant="outline" onClick={() => void handleRestore()}>
          <FolderUp className="h-4 w-4" />
          Restaurar Copia de Seguridad
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historial de Respaldos en userData</CardTitle>
          <CardDescription>
            Respaldos diarios automáticos (últimos 7 días), pre-migración y manuales.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-slate-200">
            {backups.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">Sin respaldos registrados.</p>
            ) : (
              backups.slice(0, 20).map((b) => (
                <div key={b.id} className="flex items-center justify-between px-6 py-3 text-sm">
                  <div>
                    <p className="font-medium">{new Date(b.createdAt).toLocaleString('es-CO')}</p>
                    <p className="text-xs text-slate-500">{b.fileCount} archivo(s) · v{b.appVersion}</p>
                  </div>
                  <Badge variant="secondary">{b.reason}</Badge>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
