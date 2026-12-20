import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CaptureList, type CaptureView } from "@/components/CaptureList";
import { CapturePanel } from "@/components/CapturePanel";
import { LinesReview, type LineView } from "@/components/LinesReview";
import { LockPanel } from "@/components/LockPanel";
import { Card, PageBanner, SectionTitle, Stat } from "@/components/ui";
import { DeliveryNoteAnalysis } from "@/lib/ai/schemas";
import { currentBakeryId } from "@/lib/bakery";
import { buildExport } from "@/lib/export";
import { fmtDate, fmtEur } from "@/lib/format";
import { getSession, listCaptures, listLines, listProducts } from "@/lib/inventory";

export default function InventoryPage({ params }: PageProps<"/inventaires/[id]">) {
  return (
    <Suspense fallback={<p className="text-ink-2">Chargement…</p>}>
      <Inventory params={params} />
    </Suspense>
  );
}

async function Inventory({ params }: { params: PageProps<"/inventaires/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const bakery = await currentBakeryId();
  const session = await getSession(bakery, id);
  if (!session) notFound();
  const [allProducts, captures, lines] = await Promise.all([listProducts(bakery, false), listCaptures(bakery, id), listLines(bakery, id)]);
  const products = allProducts.filter((p) => p.active);
  const editable = session.status === "draft";
  const skuName = Object.fromEntries(products.map((p) => [p.sku, p.name]));

  const captureViews: CaptureView[] = captures.map((c) => {
    const bl = c.capture_type === "delivery_note" && c.status === "done" ? DeliveryNoteAnalysis.safeParse(c.raw_ai_json) : null;
    return { id: c.id, type: c.capture_type, status: c.status, error: c.error, model: c.model_used, takenAt: c.taken_at,
      lineCount: lines.filter((l) => l.capture_id === c.id).length, delivery: bl?.success ? { ...bl.data, matched: skuName } : null };
  });
  const lineViews: LineView[] = lines.map((l) => ({
    id: l.id, productId: l.product_id, label: l.detected_label, captureId: l.capture_id, full: l.full_units_count, fill: l.open_fill_ratio,
    scaleKg: l.scale_weight_kg, qty: l.validated_qty, unit: l.qty_unit, aiQty: l.ai_estimated_qty, confidence: l.confidence,
    reasoning: l.reasoning_short, adjusted: l.is_manually_adjusted,
  }));
  const analysing = captures.filter((c) => c.status === "queued" || c.status === "processing").length;
  const { totalValue, alerts } = buildExport(allProducts, lines, captures, "");
  const unmatched = lines.filter((l) => !l.product_id).length;
  const lockReason = analysing ? `${analysing} photo(s) encore en analyse.` : unmatched ? `${unmatched} ligne(s) sans produit : elles seront exportées sans valeur.` : null;

  return (
    <div className="space-y-4">
      <AutoRefresh active={analysing > 0} />
      <Link href="/" className="text-sm text-ink-2 underline">← Inventaires</Link>
      <PageBanner tone="inventory" eyebrow={editable ? "Inventaire en cours" : `Verrouillé le ${fmtDate(session.locked_at!)}`}
        title={session.label || "Inventaire"} subtitle={`Commencé le ${fmtDate(session.started_at)}`} />

      <Card className="grid grid-cols-3 gap-2">
        <Stat label="Lignes" value={String(lines.length)} />
        <Stat label="Valeur HT" value={fmtEur(totalValue)} />
        <Stat label="Sous le seuil" value={String(alerts.filter((a) => a.counted).length)} hint="produits comptés" />
      </Card>

      {editable && (
        <Card className="space-y-3">
          <SectionTitle>Photos</SectionTitle>
          <CapturePanel sessionId={session.id} />
        </Card>
      )}

      <section className="space-y-2">
        <SectionTitle right={analysing ? <span className="text-xs text-ink-2">{analysing} en analyse…</span> : null}>Photos envoyées</SectionTitle>
        <CaptureList captures={captureViews} editable={editable} />
      </section>

      <section className="space-y-2">
        <SectionTitle>Stock compté</SectionTitle>
        <LinesReview sessionId={session.id} lines={lineViews} editable={editable}
          products={products.map((p) => ({ id: p.id, sku: p.sku, name: p.name, stock_unit: p.stock_unit, nominal_weight_kg: p.nominal_weight_kg }))} />
      </section>

      {editable ? (
        <LockPanel sessionId={session.id} canLock={analysing === 0 && lines.length > 0} reason={lines.length === 0 ? "Aucune ligne à verrouiller." : lockReason} />
      ) : (
        <Card className="space-y-2">
          <SectionTitle>Exports</SectionTitle>
          <a href={`/api/inventories/${session.id}/export?format=xlsx`} className="flex min-h-14 items-center justify-center rounded-2xl bg-[var(--brand)] font-bold text-white">Excel (.xlsx), 3 onglets</a>
          <a href={`/api/inventories/${session.id}/export?format=csv`} className="flex min-h-14 items-center justify-center rounded-2xl border border-line font-bold">CSV comptable (Excel FR)</a>
        </Card>
      )}
    </div>
  );
}
