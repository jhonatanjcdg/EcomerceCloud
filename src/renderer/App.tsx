import * as React from 'react';
import { AppShell } from '@renderer/components/layout/AppShell';
import { NavRoute } from '@renderer/components/layout/Sidebar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Toaster } from '@renderer/components/ui/toaster';
import { FirstSetupWizard } from '@renderer/features/auth/FirstSetupWizard';
import { LoginPage } from '@renderer/features/auth/LoginPage';
import { CashRegisterPage } from '@renderer/features/cash-register/CashRegisterPage';
import { CustomersPage } from '@renderer/features/customers/CustomersPage';
import { InventoryPage } from '@renderer/features/inventory/InventoryPage';
import { PosPage } from '@renderer/features/pos/PosPage';
import { DashboardPage } from '@renderer/features/reports/DashboardPage';
import { UsersTab } from '@renderer/features/settings/UsersTab';
import { useAuthStore } from '@renderer/stores/auth.store';

function ModulePendingCard({ title, phase }: { title: string; phase: string }) {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          Módulo programado para la {phase}. La autenticación y permisos RBAC ya están activos.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-slate-600">
          Si eres administrador, puedes ir a <strong>Usuarios y Roles</strong> para crear cuentas
          de cajeros con PIN rápido y probar el acceso por roles.
        </p>
      </CardContent>
    </Card>
  );
}

export function App() {
  const isLoading = useAuthStore((s) => s.isLoading);
  const needsInitialSetup = useAuthStore((s) => s.needsInitialSetup);
  const user = useAuthStore((s) => s.user);
  const bootstrap = useAuthStore((s) => s.bootstrap);

  const [activeRoute, setActiveRoute] = React.useState<NavRoute>('pos');

  React.useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  React.useEffect(() => {
    if (user?.role === 'cashier' && ['inventory', 'reports', 'users', 'settings'].includes(activeRoute)) {
      setActiveRoute('pos');
    }
  }, [user, activeRoute]);

  let content: React.ReactNode;
  if (isLoading) {
    content = (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 text-sm text-slate-600">
        Iniciando EcomerceCloud...
      </div>
    );
  } else if (needsInitialSetup) {
    content = <FirstSetupWizard />;
  } else if (!user) {
    content = <LoginPage />;
  } else {
    content = (
      <AppShell activeRoute={activeRoute} onNavigate={setActiveRoute}>
        {activeRoute === 'users' && <UsersTab />}
        {activeRoute === 'pos' && <PosPage onGoToCash={() => setActiveRoute('cash')} />}
        {activeRoute === 'cash' && <CashRegisterPage />}
        {activeRoute === 'customers' && <CustomersPage />}
        {activeRoute === 'inventory' && <InventoryPage />}
        {activeRoute === 'reports' && <DashboardPage />}
        {activeRoute === 'settings' && <ModulePendingCard title="Respaldos y Nube" phase="Fase 8" />}
      </AppShell>
    );
  }

  return (
    <>
      {content}
      <Toaster />
    </>
  );
}
