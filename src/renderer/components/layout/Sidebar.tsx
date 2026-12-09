import {
  BarChart3,
  BookUser,
  Calculator,
  Package,
  Settings,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { APP_NAME } from '@shared/constants/app.constants';
import { Permission, hasPermission } from '@shared/domain';
import { cn } from '@renderer/lib/utils';
import { useAuthStore } from '@renderer/stores/auth.store';
import { useConfigStore } from '@renderer/stores/config.store';

export type NavRoute =
  | 'pos'
  | 'cash'
  | 'customers'
  | 'inventory'
  | 'reports'
  | 'users'
  | 'settings';

interface NavItem {
  id: NavRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPermission: Permission;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'pos', label: 'Punto de Venta', icon: ShoppingCart, requiredPermission: 'pos:sell' },
  { id: 'cash', label: 'Control de Caja', icon: Calculator, requiredPermission: 'cash:operate' },
  { id: 'customers', label: 'Clientes y Fiados', icon: BookUser, requiredPermission: 'customers:read' },
  { id: 'inventory', label: 'Inventario', icon: Package, requiredPermission: 'catalog:write' },
  { id: 'reports', label: 'Dashboard y Reportes', icon: BarChart3, requiredPermission: 'reports:view_dashboard' },
  { id: 'users', label: 'Usuarios y Roles', icon: Users, requiredPermission: 'users:manage' },
  { id: 'settings', label: 'Respaldos y Nube', icon: Settings, requiredPermission: 'config:manage' },
];

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
}

export function Sidebar({ activeRoute, onNavigate }: SidebarProps) {
  const user = useAuthStore((s) => s.user);
  const storeName = useConfigStore((s) => s.config?.storeName ?? APP_NAME);

  if (!user) {
    return null;
  }

  const visibleItems = NAV_ITEMS.filter((item) =>
    hasPermission(user.role, item.requiredPermission)
  );

  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex h-14 items-center border-b border-slate-200 px-4">
        <span className="truncate text-base font-bold text-slate-900">{storeName}</span>
      </div>
      <nav className="flex-1 space-y-1 p-3">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer',
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-3 text-xs text-slate-400">
        Modo Offline-First Local
      </div>
    </aside>
  );
}
