import * as React from 'react';
import { NavRoute, Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const ROUTE_TITLES: Record<NavRoute, string> = {
  pos: 'Punto de Venta (POS)',
  cash: 'Control de Caja y Arqueo',
  customers: 'Clientes y Fiados',
  inventory: 'Inventario y Kardex',
  reports: 'Dashboard y Reportes',
  users: 'Usuarios y Roles (RBAC)',
  settings: 'Respaldos y Configuración',
};

interface AppShellProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  children: React.ReactNode;
}

export function AppShell({ activeRoute, onNavigate, children }: AppShellProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar activeRoute={activeRoute} onNavigate={onNavigate} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={ROUTE_TITLES[activeRoute]} />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
