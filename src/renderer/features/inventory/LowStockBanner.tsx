import { AlertTriangle } from 'lucide-react';
import { Product } from '@shared/schemas';
import { Button } from '@renderer/components/ui/button';

interface LowStockBannerProps {
  lowStockProducts: Product[];
  showingLowStockOnly: boolean;
  onToggleFilter: () => void;
}

export function LowStockBanner({
  lowStockProducts,
  showingLowStockOnly,
  onToggleFilter,
}: LowStockBannerProps) {
  if (lowStockProducts.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <p className="text-sm">
          <strong>{lowStockProducts.length}</strong> producto(s) con stock bajo o agotado.
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onToggleFilter}>
        {showingLowStockOnly ? 'Ver todos los productos' : 'Filtrar stock bajo'}
      </Button>
    </div>
  );
}
