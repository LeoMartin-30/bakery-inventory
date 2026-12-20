export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${className}`}>{children}</section>;
}

export type Tone = "inventory" | "catalog" | "export";

/** The coloured header of each page: eyebrow, title, one line, and an optional figure or controls on the right. */
export function PageBanner({ tone, eyebrow, title, subtitle, right, children }: {
  tone: Tone; eyebrow?: string; title: React.ReactNode; subtitle?: React.ReactNode; right?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <header className={`banner-${tone} relative rounded-3xl px-5 py-5 text-white shadow-sm lg:px-8 lg:py-7`}>
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="text-xs font-semibold tracking-[0.18em] uppercase opacity-80">{eyebrow}</p>}
          <h1 className="mt-1 text-2xl font-bold tracking-tight lg:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm opacity-90">{subtitle}</p>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      {children && <div className="relative mt-4">{children}</div>}
    </header>
  );
}

/** Section title with a small coloured marker. */
export function SectionTitle({ children, color = "var(--brand)", right }: { children: React.ReactNode; color?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold"><span aria-hidden className="h-4 w-1.5 rounded-full" style={{ background: color }} />{children}</h2>
      {right}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <div className="text-xs text-ink-2">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {hint && <div className="text-xs text-ink-2">{hint}</div>}
    </div>
  );
}
