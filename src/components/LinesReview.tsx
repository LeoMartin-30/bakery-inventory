"use client";
import { useOptimistic, useState, useTransition } from "react";
import { addLine, removeLine, setLineCounts, setLineProduct, setLineWeight } from "@/app/inventaires/actions";
import { FILL_RATIOS, type Confidence, type FillRatio, type StockUnit } from "@/lib/domain";
import { FILL_LABEL, fmtQty } from "@/lib/format";
import { quantityForLine } from "@/lib/quantity";

export type ProductOption = { id: string; sku: string; name: string; stock_unit: StockUnit; nominal_weight_kg: number | null };
export type LineView = {
  id: string; productId: string | null; label: string; captureId: string | null; full: number; fill: FillRatio; scaleKg: number | null;
  qty: number; unit: StockUnit; aiQty: number | null; confidence: Confidence | null; reasoning: string; adjusted: boolean;
};

const RANK: Record<string, number> = { low: 0, medium: 1, high: 2, manual: 3 };
const CONF: Record<Confidence, { label: string; cls: string }> = {
  low: { label: "À vérifier", cls: "bg-[var(--critical-soft)] text-[var(--critical)]" },
  medium: { label: "Moyenne", cls: "bg-[var(--warning-soft)]" },
  high: { label: "Sûre", cls: "bg-[var(--good-soft)] text-[var(--good)]" },
};

type Patch = { id: string; full?: number; fill?: FillRatio; scaleKg?: number | null; productId?: string; removed?: boolean };

/**
 * One-thumb review. Lines the AI is unsure about come first. Every change shows at once (optimistic) with the
 * same quantity formula as the server, then the server action saves and recomputes.
 */
export function LinesReview({ sessionId, lines, products, editable }: { sessionId: string; lines: LineView[]; products: ProductOption[]; editable: boolean }) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shown, apply] = useOptimistic(lines, (cur: LineView[], p: Patch) => cur.flatMap((l) => {
    if (l.id !== p.id) return [l];
    if (p.removed) return [];
    const next = { ...l, ...("full" in p ? { full: p.full! } : {}), ...("fill" in p ? { fill: p.fill! } : {}),
      ...("scaleKg" in p ? { scaleKg: p.scaleKg! } : {}), ...(p.productId ? { productId: p.productId } : {}), adjusted: true };
    const product = next.productId ? byId.get(next.productId) ?? null : null;
    const qty = quantityForLine(product, { full: next.full, fill: next.fill, scaleKg: next.scaleKg });
    return [{ ...next, qty: qty ?? next.qty, unit: product?.stock_unit ?? next.unit }];
  }));

  const run = (patch: Patch, action: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    apply(patch);
    const r = await action();
    setError(r.ok ? null : r.error ?? "Erreur");
  });

  const sorted = [...shown].sort((a, b) => RANK[a.confidence ?? "manual"] - RANK[b.confidence ?? "manual"]);
  const toCheck = shown.filter((l) => l.confidence === "low").length;

  return (
    <div className="space-y-3">
      {toCheck > 0 && <p className="rounded-xl bg-[var(--critical-soft)] px-3 py-2 text-sm font-medium text-[var(--critical)]">{toCheck} ligne(s) à vérifier en premier.</p>}
      {error && <p className="text-sm text-[var(--critical)]" role="alert">{error}</p>}
      {!sorted.length && <p className="text-sm text-ink-2">Les lignes apparaissent ici dès qu&apos;une photo est lue.</p>}
      {sorted.map((l) => {
        const product = l.productId ? byId.get(l.productId) : undefined;
        return (
          <article key={l.id} className={`rounded-2xl border bg-surface p-3 ${l.confidence === "low" ? "border-[var(--critical)]" : "border-line"}`}>
            <header className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base leading-tight font-semibold">{product ? product.name : <>Non reconnu : <span className="font-normal">{l.label}</span></>}</h3>
                {l.reasoning && <p className="mt-0.5 text-xs text-ink-2">{l.reasoning}</p>}
              </div>
              {l.confidence ? <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${CONF[l.confidence].cls}`}>{CONF[l.confidence].label}</span>
                : <span className="shrink-0 rounded-full bg-bg px-2 py-0.5 text-xs">Manuel</span>}
            </header>

            {editable && (!product || l.confidence === "low") && (
              <select aria-label="Produit du catalogue" value={l.productId ?? ""} disabled={pending}
                onChange={(e) => e.target.value && run({ id: l.id, productId: e.target.value }, () => setLineProduct(l.id, e.target.value))}
                className="mt-2 min-h-12 w-full rounded-xl border border-line bg-bg px-3 text-base">
                <option value="">Choisir le produit…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}

            {l.scaleKg !== null ? (
              <label className="mt-3 flex items-center gap-2 text-sm">
                <span className="text-ink-2">Pesé</span>
                <input type="number" inputMode="decimal" step="0.001" min="0" defaultValue={l.scaleKg} disabled={!editable || pending}
                  onBlur={(e) => { const v = Number(e.target.value.replace(",", ".")); if (v !== l.scaleKg && Number.isFinite(v)) run({ id: l.id, scaleKg: v }, () => setLineWeight(l.id, v)); }}
                  className="min-h-12 w-32 rounded-xl border border-line bg-bg px-3 text-lg tabular-nums" />
                <span>kg</span>
              </label>
            ) : (
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Une unité pleine de moins" disabled={!editable || !product || l.full === 0 || pending}
                    onClick={() => run({ id: l.id, full: l.full - 1 }, () => setLineCounts(l.id, l.full - 1, l.fill))}
                    className="h-14 w-14 rounded-2xl border border-line text-3xl font-bold disabled:opacity-30">−</button>
                  <div className="flex-1 text-center">
                    <div className="text-3xl font-bold tabular-nums">{l.full}</div>
                    <div className="text-xs text-ink-2">plein(s)</div>
                  </div>
                  <button type="button" aria-label="Une unité pleine de plus" disabled={!editable || !product || pending}
                    onClick={() => run({ id: l.id, full: l.full + 1 }, () => setLineCounts(l.id, l.full + 1, l.fill))}
                    className="h-14 w-14 rounded-2xl bg-[var(--brand)] text-3xl font-bold text-white disabled:opacity-30">+</button>
                </div>
                <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label="Remplissage de l'unité entamée">
                  {FILL_RATIOS.map((f) => (
                    <button key={f} type="button" role="radio" aria-checked={l.fill === f} disabled={!editable || !product || pending}
                      onClick={() => run({ id: l.id, fill: f }, () => setLineCounts(l.id, l.full, f))}
                      className={`min-h-12 rounded-xl text-sm font-semibold disabled:opacity-40 ${l.fill === f ? "bg-ink text-surface" : "border border-line bg-bg"}`}>
                      {f === 0 ? "Aucun" : FILL_LABEL[f]}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-ink-2">Crans = remplissage du contenant entamé.</p>
              </div>
            )}

            <footer className="mt-3 flex items-center justify-between gap-2">
              <div>
                <span className="text-lg font-bold tabular-nums">= {fmtQty(l.qty, l.unit)}</span>
                {l.adjusted && l.aiQty !== null && l.aiQty !== l.qty && <span className="ml-2 text-xs text-ink-2">IA : {fmtQty(l.aiQty, l.unit)}</span>}
              </div>
              <div className="flex items-center gap-3 text-sm">
                {l.captureId && <a href={`/api/captures/${l.captureId}/photo`} target="_blank" rel="noreferrer" className="underline">Photo</a>}
                {editable && <button type="button" disabled={pending} onClick={() => run({ id: l.id, removed: true }, () => removeLine(l.id))} className="text-[var(--critical)] underline">Supprimer</button>}
              </div>
            </footer>
          </article>
        );
      })}

      {editable && <AddLine sessionId={sessionId} products={products} />}
    </div>
  );
}

function AddLine({ sessionId, products }: { sessionId: string; products: ProductOption[] }) {
  const [productId, setProductId] = useState("");
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-2">
      <select aria-label="Ajouter un produit sans photo" value={productId} onChange={(e) => setProductId(e.target.value)} className="min-h-12 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-base">
        <option value="">Ajouter un produit sans photo…</option>
        {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button type="button" disabled={!productId || pending} onClick={() => start(async () => { await addLine(sessionId, productId); setProductId(""); })}
        className="min-h-12 rounded-xl bg-ink px-4 font-semibold text-surface disabled:opacity-40">Ajouter</button>
    </div>
  );
}
