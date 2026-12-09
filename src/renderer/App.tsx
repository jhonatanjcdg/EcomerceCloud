import { ShieldCheck } from 'lucide-react';

export function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
      <section className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">EcomerceCloud — Motor de Persistencia Fase 2 listo</h1>
            <p className="text-sm text-slate-500">
              Persistencia atómica, migración de esquemas y respaldos locales verificados.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
