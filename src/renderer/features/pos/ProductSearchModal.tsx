import * as React from 'react';
import { Search, X } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { formatMoney } from '@shared/domain';
import { Product } from '@shared/schemas';
import { Badge } from '@renderer/components/ui/badge';
import { Input } from '@renderer/components/ui/input';
import { callApi, getApi } from '@renderer/lib/api';
import { useConfigStore } from '@renderer/stores/config.store';

interface ProductSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (product: Product) => void;
}

export function ProductSearchModal({
  isOpen,
  onClose,
  onSelect,
}: ProductSearchModalProps) {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);
  const [search, setSearch] = React.useState('');
  const [products, setProducts] = React.useState<Product[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  React.useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setSelectedIndex(0);
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    void (async () => {
      const list = await callApi(() =>
        getApi().catalog.products.list({ search: search.trim() || undefined })
      );
      if (list) {
        setProducts(list.slice(0, 40));
        setSelectedIndex(0);
      }
    })();
  }, [isOpen, search]);

  if (!isOpen) {
    return null;
  }

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((i) => Math.min(products.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && products[selectedIndex]) {
      e.preventDefault();
      onSelect(products[selectedIndex]!);
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-16 p-4">
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
        onKeyDown={handleKeyDown}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold">Buscar Producto (F2)</h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Escribe nombre, SKU o código de barras... (↑ ↓ Enter)"
            className="pl-9"
            autoFocus
          />
        </div>

        <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
          {products.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">Sin resultados.</p>
          ) : (
            products.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p);
                  onClose();
                }}
                className={`flex w-full items-center justify-between px-3 py-2.5 text-left text-sm cursor-pointer ${
                  idx === selectedIndex ? 'bg-slate-100' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="font-medium text-slate-900">{p.name}</p>
                  <p className="text-xs text-slate-500">
                    SKU: {p.sku} {p.barcode ? `· ${p.barcode}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {p.trackInventory && (
                    <Badge variant={p.stock <= 0 ? 'destructive' : 'secondary'}>
                      Stock: {p.stock}
                    </Badge>
                  )}
                  <span className="font-mono font-semibold">
                    {formatMoney(p.salePriceCents, currency)}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
