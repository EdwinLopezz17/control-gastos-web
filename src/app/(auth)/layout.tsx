export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#0e1726] p-12 text-[#f7f4ee] lg:flex lg:flex-col lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d9bc8c]">Control de</p>
          <p className="font-display text-4xl">Gastos</p>
        </div>
        <div className="relative z-10 max-w-md">
          <h2 className="font-display text-5xl leading-tight">Tus tarjetas y gastos, en la web y en tu bolsillo.</h2>
          <p className="mt-4 text-[#a8afbe]">
            Registra consumos, no olvides usar tus tarjetas antes del corte y mira a dónde se va tu dinero. Todo sincronizado con la app móvil.
          </p>
        </div>
        <div aria-hidden className="absolute -right-24 top-1/3 h-56 w-96 rotate-[-14deg] rounded-[28px] bg-gradient-to-br from-[#22324f] to-[#0e1726] shadow-2xl ring-1 ring-white/10" />
        <div aria-hidden className="absolute -right-10 top-[45%] h-56 w-96 rotate-[-6deg] rounded-[28px] bg-gradient-to-br from-[#0a3a2b] to-[#1f7d5b] shadow-2xl ring-1 ring-white/10" />
        <p className="relative z-10 text-xs text-[#a8afbe]">Moneda: soles (S/)</p>
      </aside>
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
