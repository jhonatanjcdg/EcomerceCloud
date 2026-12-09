import * as React from 'react';
import { UserPlus } from 'lucide-react';
import { PublicUser, UserRole } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Button } from '@renderer/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@renderer/components/ui/card';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { toast } from '@renderer/stores/toast.store';

export function UsersTab() {
  const [users, setUsers] = React.useState<PublicUser[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [fullName, setFullName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [role, setRole] = React.useState<UserRole>('cashier');
  const [password, setPassword] = React.useState('');
  const [pin, setPin] = React.useState('');

  const loadUsers = React.useCallback(async () => {
    setIsLoading(true);
    const list = await callApi(() => getApi().users.list({ includeInactive: true }));
    if (list) {
      setUsers(list);
    }
    setIsLoading(false);
  }, []);

  React.useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (pin.length > 0 && !/^\d{4,6}$/.test(pin)) {
      toast.warning('PIN inválido', 'Debe tener de 4 a 6 dígitos numéricos.');
      return;
    }

    const created = await callApi(() =>
      getApi().users.create({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        role,
        password,
        pin: pin.length > 0 ? pin : undefined,
        pinEnabled: pin.length > 0,
      })
    );

    if (created) {
      toast.success('Usuario creado', `${created.fullName} ya puede iniciar sesión.`);
      setFullName('');
      setUsername('');
      setPassword('');
      setPin('');
      await loadUsers();
    }
  };

  const toggleActive = async (user: PublicUser): Promise<void> => {
    const updated = await callApi(() =>
      getApi().users.update({ id: user.id, isActive: !user.isActive })
    );
    if (updated) {
      toast.success(
        updated.isActive ? 'Usuario activado' : 'Usuario desactivado',
        updated.fullName
      );
      await loadUsers();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <UserPlus className="h-4 w-4" />
            Nuevo Usuario
          </CardTitle>
          <CardDescription>Agrega cajeros o administradores locales.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="newFullName">Nombre completo</Label>
              <Input
                id="newFullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ej. María Gómez"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="newUsername">Usuario</Label>
              <Input
                id="newUsername"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="maria.caja"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="newRole">Rol</Label>
              <select
                id="newRole"
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="cashier">Cajero (POS, Caja y Clientes)</option>
                <option value="admin">Dueño / Admin (Acceso Total)</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="newPassword">Contraseña (mín. 6)</Label>
              <Input
                id="newPassword"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="newPin">PIN rápido opcional (4-6 dígitos)</Label>
              <Input
                id="newPin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              />
            </div>
            <Button type="submit" className="w-full">
              Crear Usuario
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Equipo Registrado</CardTitle>
          <CardDescription>Control de acceso local basado en roles.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-slate-500">Cargando usuarios...</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {users.map((u) => (
                <div key={u.id} className="flex items-center justify-between py-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">
                      @{u.username} · {u.pinEnabled ? 'PIN activo' : 'Solo contraseña'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>
                      {u.role === 'admin' ? 'Dueño' : 'Cajero'}
                    </Badge>
                    <Badge variant={u.isActive ? 'success' : 'destructive'}>
                      {u.isActive ? 'Activo' : 'Inactivo'}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void toggleActive(u)}
                    >
                      {u.isActive ? 'Desactivar' : 'Activar'}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
