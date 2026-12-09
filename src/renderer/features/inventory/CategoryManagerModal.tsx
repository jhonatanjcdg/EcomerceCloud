import * as React from 'react';
import { Trash2, X } from 'lucide-react';
import { Category } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { Label } from '@renderer/components/ui/label';
import { callApi, getApi } from '@renderer/lib/api';
import { toast } from '@renderer/stores/toast.store';

interface CategoryManagerModalProps {
  isOpen: boolean;
  categories: Category[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}

export function CategoryManagerModal({
  isOpen,
  categories,
  onClose,
  onChanged,
}: CategoryManagerModalProps) {
  const [name, setName] = React.useState('');
  const [colorHex, setColorHex] = React.useState('#2563EB');

  if (!isOpen) {
    return null;
  }

  const handleAdd = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const created = await callApi(() =>
      getApi().catalog.categories.upsert({ name: name.trim(), colorHex })
    );
    if (created) {
      toast.success('Categoría guardada', created.name);
      setName('');
      await onChanged();
    }
  };

  const handleDelete = async (cat: Category): Promise<void> => {
    const res = await callApi(() => getApi().catalog.categories.delete({ id: cat.id }));
    if (res) {
      toast.success('Categoría eliminada', cat.name);
      await onChanged();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">Categorías de Productos</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="mb-4 flex items-end gap-2">
          <div className="flex-1 space-y-1">
            <Label htmlFor="catName">Nueva categoría</Label>
            <Input
              id="catName"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Bebidas"
              required
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="catColor">Color</Label>
            <input
              id="catColor"
              type="color"
              value={colorHex}
              onChange={(e) => setColorHex(e.target.value)}
              className="h-10 w-12 cursor-pointer rounded-md border border-slate-200 p-1"
            />
          </div>
          <Button type="submit">Agregar</Button>
        </form>

        <div className="max-h-60 divide-y divide-slate-200 overflow-y-auto">
          {categories.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">No hay categorías creadas.</p>
          ) : (
            categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 rounded-full"
                    style={{ backgroundColor: cat.colorHex }}
                  />
                  <span className="text-sm font-medium">{cat.name}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => void handleDelete(cat)}
                  aria-label={`Eliminar ${cat.name}`}
                >
                  <Trash2 className="h-4 w-4 text-red-600" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
