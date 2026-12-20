import type { Category, Confidence, StockUnit } from "./domain";

/**
 * The rows of the exports, computed once and written to XLSX or CSV. Pure.
 * Photo links point to the app (/api/captures/<id>/photo, behind the login), which signs a fresh URL on each click:
 * a signed storage URL written in a file would expire.
 */
export type ExportProduct = { id: string; sku: string; name: string; category: Category; stock_unit: StockUnit; unit_price_ht: number | null; min_stock_alert: number | null };
export type ExportLine = {
  id: string; product_id: string | null; detected_label: string; capture_id: string | null;
  ai_estimated_qty: number | null; validated_qty: number; qty_unit: StockUnit;
  confidence: Confidence | null; is_manually_adjusted: boolean; reasoning_short: string;
};
export type ExportCapture = { id: string; taken_at: string };

export const CATEGORY_LABEL: Record<Category, string> = {
  flour: "Farines", butter_dairy: "Beurre et crèmerie", sugar_chocolate: "Sucre et chocolat", frozen: "Surgelés", packaging: "Emballages", other: "Divers",
};
export const UNIT_LABEL: Record<StockUnit, string> = { kg: "kg", unit: "unité" };
const CONFIDENCE_LABEL: Record<Confidence, string> = { high: "haute", medium: "moyenne", low: "basse" };

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export type SummaryRow = { sku: string; product: string; category: string; qty: number; unit: string; unitPrice: number | null; value: number | null };
export type AlertRow = { sku: string; product: string; category: string; qty: number; threshold: number; unit: string; counted: boolean };
export type AuditRow = { n: number; product: string; aiQty: number | null; validatedQty: number; unit: string; confidence: string; adjusted: boolean; photoUrl: string | null; takenAt: string | null; reasoning: string };

export function buildExport(products: ExportProduct[], lines: ExportLine[], captures: ExportCapture[], baseUrl: string) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const capturesById = new Map(captures.map((c) => [c.id, c]));

  // Synthèse: one row per catalogue product counted, then one row per line the AI could not match.
  const totals = new Map<string, number>();
  for (const l of lines) if (l.product_id) totals.set(l.product_id, (totals.get(l.product_id) ?? 0) + l.validated_qty);
  const summary: SummaryRow[] = [...totals].map(([id, qty]) => {
    const p = byId.get(id)!;
    return { sku: p.sku, product: p.name, category: CATEGORY_LABEL[p.category], qty: round3(qty), unit: UNIT_LABEL[p.stock_unit],
      unitPrice: p.unit_price_ht, value: p.unit_price_ht === null ? null : round2(qty * p.unit_price_ht) };
  }).sort((a, b) => a.category.localeCompare(b.category) || a.product.localeCompare(b.product));
  for (const l of lines) if (!l.product_id) {
    summary.push({ sku: "", product: `Non reconnu : ${l.detected_label}`, category: "", qty: l.validated_qty, unit: UNIT_LABEL[l.qty_unit], unitPrice: null, value: null });
  }

  // Alertes: every active product with a threshold, counted or not (an uncounted product shows at 0, flagged).
  const alerts: AlertRow[] = products
    .filter((p) => p.min_stock_alert !== null && (totals.get(p.id) ?? 0) < p.min_stock_alert)
    .map((p) => ({ sku: p.sku, product: p.name, category: CATEGORY_LABEL[p.category], qty: round3(totals.get(p.id) ?? 0),
      threshold: p.min_stock_alert!, unit: UNIT_LABEL[p.stock_unit], counted: totals.has(p.id) }))
    .sort((a, b) => Number(b.counted) - Number(a.counted) || a.category.localeCompare(b.category) || a.product.localeCompare(b.product));

  const audit: AuditRow[] = lines.map((l, i) => {
    const c = l.capture_id ? capturesById.get(l.capture_id) : undefined;
    return {
      n: i + 1, product: l.product_id ? byId.get(l.product_id)?.name ?? "?" : `Non reconnu : ${l.detected_label}`,
      aiQty: l.ai_estimated_qty, validatedQty: l.validated_qty, unit: UNIT_LABEL[l.qty_unit],
      confidence: l.confidence ? CONFIDENCE_LABEL[l.confidence] : "saisie manuelle", adjusted: l.is_manually_adjusted,
      photoUrl: c ? `${baseUrl}/api/captures/${c.id}/photo` : null, takenAt: c?.taken_at ?? null, reasoning: l.reasoning_short,
    };
  });

  const totalValue = round2(summary.reduce((s, r) => s + (r.value ?? 0), 0));
  return { summary, alerts, audit, totalValue };
}

// ---------- CSV for French Excel ----------

/** French Excel: UTF-8 BOM so accents survive, ";" between fields, "," as the decimal mark. */
export const BOM = "\uFEFF";
export const frNumber = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export function cell(v: string): string {
  // Quote when needed; neutralise formulas a cell could smuggle into Excel (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One row per validated line: what an accountant pivots on, with its proof photo. */
export function toCsv(rows: { audit: AuditRow[]; summary: SummaryRow[] }, products: ExportProduct[], lines: ExportLine[]): string {
  const byId = new Map(products.map((p) => [p.id, p]));
  const header = ["SKU", "Produit", "Catégorie", "Quantité validée", "Unité", "Prix unitaire HT", "Valeur HT", "Estimation IA", "Confiance IA", "Ajusté à la main", "Photo", "Prise le"];
  const body = lines.map((l, i) => {
    const p = l.product_id ? byId.get(l.product_id) : undefined;
    const a = rows.audit[i];
    const price = p?.unit_price_ht ?? null;
    return [
      p?.sku ?? "", a.product, p ? CATEGORY_LABEL[p.category] : "", frNumber(l.validated_qty), a.unit, frNumber(price),
      frNumber(price === null ? null : round2(l.validated_qty * price)), frNumber(l.ai_estimated_qty), a.confidence,
      a.adjusted ? "oui" : "non", a.photoUrl ?? "", a.takenAt ?? "",
    ];
  });
  return BOM + [header, ...body].map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
}
