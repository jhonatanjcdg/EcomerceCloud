import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '@renderer/lib/utils';
import { ToastVariant, useToastStore } from '@renderer/stores/toast.store';

const VARIANT_STYLES: Record<ToastVariant, string> = {
  default: 'border-slate-200 bg-white text-slate-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  error: 'border-red-200 bg-red-50 text-red-950',
  warning: 'border-amber-200 bg-amber-50 text-amber-950',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') return <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />;
  if (variant === 'error') return <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />;
  if (variant === 'warning') return <TriangleAlert className="h-5 w-5 shrink-0 text-amber-600" />;
  return <Info className="h-5 w-5 shrink-0 text-slate-600" />;
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2">
      {toasts.map((item) => (
        <div
          key={item.id}
          role="alert"
          className={cn(
            'flex items-start gap-3 rounded-lg border p-4 shadow-lg transition-all',
            VARIANT_STYLES[item.variant]
          )}
        >
          <ToastIcon variant={item.variant} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{item.title}</p>
            {item.description && (
              <p className="mt-0.5 text-xs opacity-90">{item.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => dismiss(item.id)}
            className="rounded p-1 opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Cerrar notificación"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
