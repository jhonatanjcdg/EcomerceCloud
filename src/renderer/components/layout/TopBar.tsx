import { HardDrive, LogOut } from 'lucide-react';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { useAuthStore } from '@renderer/stores/auth.store';
import { useConfigStore } from '@renderer/stores/config.store';

export function TopBar({ title }: { title: string }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const currency = useConfigStore((s) => s.config?.currency.code ?? 'COP');

  return (
    <header className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-6">
      <h1 className="text-base font-semibold text-slate-900">{title}</h1>

      <div className="flex items-center gap-3">
        <Badge variant="success" className="gap-1">
          <HardDrive className="h-3 w-3" />
          Local ({currency})
        </Badge>

        {user && (
          <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
            <div className="text-right leading-tight">
              <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
              <p className="text-[11px] text-slate-500">
                {user.role === 'admin' ? 'Dueño / Admin' : 'Cajero'}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void logout()}
              title="Cerrar sesión"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
