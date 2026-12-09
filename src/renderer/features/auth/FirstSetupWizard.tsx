import * as React from 'react';
import { Store } from 'lucide-react';
import { APP_NAME } from '@shared/constants/app.constants';
import { CurrencyConfig } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { useAuthStore } from '@renderer/stores/auth.store';
import { toast } from '@renderer/stores/toast.store';

const CURRENCY_PRESETS: Record<string, CurrencyConfig> = {
  COP: { code: 'COP', symbol: '$', decimals: 0, locale: 'es-CO' },
  USD: { code: 'USD', symbol: '$', decimals: 2, locale: 'en-US' },
  MXN: { code: 'MXN', symbol: '$', decimals: 2, locale: 'es-MX' },
  PEN: { code: 'PEN', symbol: 'S/', decimals: 2, locale: 'es-PE' },
};

export function FirstSetupWizard() {
  const completeInitialSetup = useAuthStore((s) => s.completeInitialSetup);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);

  const [storeName, setStoreName] = React.useState(APP_NAME);
  const [currencyCode, setCurrencyCode] = React.useState('COP');
  const [fullName, setFullName] = React.useState('');
  const [username, setUsername] = React.useState('admin');
  const [password, setPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [pin, setPin] = React.useState('');

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (password.length < 6) {
      toast.warning('Contraseña muy corta', 'Debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      toast.warning('Las contraseñas no coinciden', 'Verifica la confirmación.');
      return;
    }
    if (pin.length > 0 && !/^\d{4,6}$/.test(pin)) {
      toast.warning('PIN inválido', 'El PIN rápido debe tener entre 4 y 6 dígitos numéricos.');
      return;
    }

    const currency = CURRENCY_PRESETS[currencyCode] ?? CURRENCY_PRESETS['COP']!;
    await completeInitialSetup({
      storeName: storeName.trim(),
      currency,
      admin: {
        username: username.trim().toLowerCase(),
        fullName: fullName.trim(),
        password,
        pin: pin.length > 0 ? pin : undefined,
      },
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Configuración Inicial de {APP_NAME}</CardTitle>
              <CardDescription>
                Crea el negocio y la cuenta principal de Dueño / Administrador.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="storeName">Nombre del Negocio</Label>
                <Input
                  id="storeName"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="currencyCode">Moneda</Label>
                <select
                  id="currencyCode"
                  value={currencyCode}
                  onChange={(e) => setCurrencyCode(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  <option value="COP">COP — Peso Colombiano ($)</option>
                  <option value="USD">USD — Dólar ($)</option>
                  <option value="MXN">MXN — Peso Mexicano ($)</option>
                  <option value="PEN">PEN — Sol Peruano (S/)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="fullName">Nombre del Dueño</Label>
                <Input
                  id="fullName"
                  placeholder="Ej. Carlos Pérez"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="username">Usuario</Label>
                <Input
                  id="username"
                  placeholder="admin"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña (mín. 6)</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirmar Contraseña</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pin">PIN rápido opcional (4 a 6 dígitos)</Label>
              <Input
                id="pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="Ej. 1234"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              />
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Guardando...' : 'Crear Negocio y Entrar'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
