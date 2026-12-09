import * as React from 'react';
import { Delete, KeyRound, Lock, Store } from 'lucide-react';
import { APP_NAME } from '@shared/constants/app.constants';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { cn } from '@renderer/lib/utils';
import { useAuthStore } from '@renderer/stores/auth.store';

export function LoginPage() {
  const pinUsers = useAuthStore((s) => s.pinUsers);
  const loginWithPin = useAuthStore((s) => s.loginWithPin);
  const loginWithPassword = useAuthStore((s) => s.loginWithPassword);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);

  const [mode, setMode] = React.useState<'pin' | 'password'>(
    pinUsers.length > 0 ? 'pin' : 'password'
  );
  const [selectedUserId, setSelectedUserId] = React.useState<string>(pinUsers[0]?.id ?? '');
  const [pin, setPin] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');

  React.useEffect(() => {
    if (pinUsers.length > 0 && !pinUsers.some((u) => u.id === selectedUserId)) {
      setSelectedUserId(pinUsers[0]!.id);
    }
    if (pinUsers.length === 0 && mode === 'pin') {
      setMode('password');
    }
  }, [pinUsers, selectedUserId, mode]);

  const handlePinSubmit = async (e?: React.FormEvent): Promise<void> => {
    e?.preventDefault();
    if (!selectedUserId || pin.length < 4) {
      return;
    }
    const ok = await loginWithPin({ userId: selectedUserId, pin });
    if (!ok) {
      setPin('');
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const ok = await loginWithPassword({ username, password });
    if (!ok) {
      setPassword('');
    }
  };

  const appendDigit = (digit: string): void => {
    if (pin.length < 6) {
      setPin((prev) => prev + digit);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Store className="h-6 w-6" />
          </div>
          <CardTitle>{APP_NAME} POS</CardTitle>
          <CardDescription>Inicia sesión para abrir tu turno de trabajo</CardDescription>

          {pinUsers.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('pin')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium cursor-pointer',
                  mode === 'pin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                )}
              >
                <KeyRound className="h-4 w-4" />
                PIN Rápido
              </button>
              <button
                type="button"
                onClick={() => setMode('password')}
                className={cn(
                  'flex items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium cursor-pointer',
                  mode === 'password' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                )}
              >
                <Lock className="h-4 w-4" />
                Contraseña
              </button>
            </div>
          )}
        </CardHeader>

        <CardContent>
          {mode === 'pin' && pinUsers.length > 0 ? (
            <form onSubmit={handlePinSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Selecciona tu usuario</Label>
                <div className="grid grid-cols-1 gap-2">
                  {pinUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedUserId(u.id);
                        setPin('');
                      }}
                      className={cn(
                        'flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm cursor-pointer',
                        selectedUserId === u.id
                          ? 'border-slate-900 bg-slate-50 font-medium'
                          : 'border-slate-200 hover:bg-slate-50'
                      )}
                    >
                      <span>{u.fullName}</span>
                      <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>
                        {u.role === 'admin' ? 'Dueño' : 'Cajero'}
                      </Badge>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pinInput">PIN (4-6 dígitos)</Label>
                <Input
                  id="pinInput"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="text-center text-lg tracking-widest"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <Button
                    key={d}
                    type="button"
                    variant="outline"
                    onClick={() => appendDigit(d)}
                    className="h-11 text-base"
                  >
                    {d}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setPin('')}
                  className="h-11 text-xs"
                >
                  Limpiar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => appendDigit('0')}
                  className="h-11 text-base"
                >
                  0
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  className="h-11"
                  aria-label="Borrar dígito"
                >
                  <Delete className="h-4 w-4" />
                </Button>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting || pin.length < 4}
              >
                {isSubmitting ? 'Verificando...' : 'Ingresar con PIN'}
              </Button>
            </form>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="loginUsername">Usuario</Label>
                <Input
                  id="loginUsername"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  autoFocus
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="loginPassword">Contraseña</Label>
                <Input
                  id="loginPassword"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Ingresando...' : 'Iniciar Sesión'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
