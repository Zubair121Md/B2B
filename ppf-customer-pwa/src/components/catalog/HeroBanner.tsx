export function HeroBanner() {
  return (
    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-ppf-primary to-ppf-primary-dark p-5 text-white shadow-md sm:p-6 lg:p-8">
      <div className="relative z-10 max-w-md">
        <p className="text-xs font-semibold uppercase tracking-wider text-white/80">B2B Wholesale</p>
        <h2 className="mt-1 text-xl font-bold leading-tight sm:text-2xl">Farm-fresh vegetables, delivered to your market</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/85">Order in bulk with transparent pricing. Stock synced in real time.</p>
      </div>
      <span className="pointer-events-none absolute -right-2 -bottom-2 text-7xl opacity-30 sm:text-8xl">🥬</span>
      <span className="pointer-events-none absolute right-16 top-2 text-4xl opacity-20">🍅</span>
    </section>
  );
}
