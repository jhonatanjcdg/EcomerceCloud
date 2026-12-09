import * as React from 'react';
import { FolderTree, Plus, Search } from 'lucide-react';
import { DEFAULT_CURRENCY } from '@shared/constants/app.constants';
import { Category, Product } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';
import { Input } from '@renderer/components/ui/input';
import { callApi, getApi } from '@renderer/lib/api';
import { cn } from '@renderer/lib/utils';
import { useConfigStore } from '@renderer/stores/config.store';
import { toast } from '@renderer/stores/toast.store';
import { CategoryManagerModal } from './CategoryManagerModal';
import { KardexTab } from './KardexTab';
import { LowStockBanner } from './LowStockBanner';
import { ProductFormModal } from './ProductFormModal';
import { ProductsTable } from './ProductsTable';
import { StockAdjustmentModal } from './StockAdjustmentModal';

export function InventoryPage() {
  const currency = useConfigStore((s) => s.config?.currency ?? DEFAULT_CURRENCY);

  const [tab, setTab] = React.useState<'catalog' | 'kardex'>('catalog');
  const [products, setProducts] = React.useState<Product[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [lowStockProducts, setLowStockProducts] = React.useState<Product[]>([]);
  const [search, setSearch] = React.useState('');
  const [categoryFilter, setCategoryFilter] = React.useState('');
  const [lowStockOnly, setLowStockOnly] = React.useState(false);

  const [isProductModalOpen, setIsProductModalOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = React.useState(false);
  const [adjustingProduct, setAdjustingProduct] = React.useState<Product | null>(null);

  const loadData = React.useCallback(async () => {
    const [prods, cats, alerts] = await Promise.all([
      callApi(() =>
        getApi().catalog.products.list({
          search: search.trim() || undefined,
          categoryId: categoryFilter || undefined,
          lowStockOnly,
        })
      ),
      callApi(() => getApi().catalog.categories.list({})),
      callApi(() => getApi().inventory.lowStockAlerts()),
    ]);
    if (prods) setProducts(prods);
    if (cats) setCategories(cats);
    if (alerts) setLowStockProducts(alerts);
  }, [search, categoryFilter, lowStockOnly]);

  React.useEffect(() => {
    void loadData();
  }, [loadData]);

  const categoryMap = React.useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const handleDeleteProduct = async (product: Product): Promise<void> => {
    const res = await callApi(() => getApi().catalog.products.delete({ id: product.id }));
    if (res) {
      toast.success('Producto eliminado', product.name);
      await loadData();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium cursor-pointer',
              tab === 'catalog' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            )}
          >
            Catálogo ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('kardex')}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium cursor-pointer',
              tab === 'kardex' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            )}
          >
            Kardex de Movimientos
          </button>
        </div>

        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setIsCategoryModalOpen(true)}>
            <FolderTree className="h-4 w-4" />
            Categorías
          </Button>
          <Button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setIsProductModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nuevo Producto
          </Button>
        </div>
      </div>

      <LowStockBanner
        lowStockProducts={lowStockProducts}
        showingLowStockOnly={lowStockOnly}
        onToggleFilter={() => setLowStockOnly((v) => !v)}
      />

      {tab === 'kardex' ? (
        <KardexTab products={products} />
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <div className="relative min-w-64 flex-1">
              <Search className="absolute top-3 left-3 h-4 w-4 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, SKU o código de barras..."
                className="pl-9"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm"
            >
              <option value="">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <ProductsTable
            products={products}
            categoryMap={categoryMap}
            currency={currency}
            onAdjustStock={setAdjustingProduct}
            onEdit={(p) => {
              setEditingProduct(p);
              setIsProductModalOpen(true);
            }}
            onDelete={(p) => void handleDeleteProduct(p)}
          />
        </>
      )}

      <ProductFormModal
        isOpen={isProductModalOpen}
        editingProduct={editingProduct}
        categories={categories}
        onClose={() => setIsProductModalOpen(false)}
        onSaved={loadData}
      />
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        categories={categories}
        onClose={() => setIsCategoryModalOpen(false)}
        onChanged={loadData}
      />
      <StockAdjustmentModal
        product={adjustingProduct}
        onClose={() => setAdjustingProduct(null)}
        onAdjusted={loadData}
      />
    </div>
  );
}
