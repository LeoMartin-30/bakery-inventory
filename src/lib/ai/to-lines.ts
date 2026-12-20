import type { Confidence, FillRatio, StockUnit } from "../domain";
import type { FillLevel, StockAnalysis } from "./schemas";

/**
 * Turns the model's stock reading into inventory line drafts. Pure.
 * The quantity is recomputed here from counts and the catalogue's nominal weight: the model's own total is only
 * a cross-check. A SKU the catalogue does not hold is dropped (product_id null, confidence low).
 */
export type CatalogueProduct = { id: string; sku: string; stock_unit: StockUnit; nominal_weight_kg: number | null };

export type LineDraft = {
  product_id: string | null;
  detected_label: string;
  ai_full_units_count: number;
  ai_open_fill_ratio: FillRatio;
  ai_estimated_qty: number;
  scale_weight_kg: number | null;
  full_units_count: number;
  open_fill_ratio: FillRatio;
  validated_qty: number;
  qty_unit: StockUnit;
  confidence: Confidence;
  reasoning_short: string;
};

const FILL: Record<FillLevel, FillRatio> = { "1.0": 1, "0.75": 0.75, "0.5": 0.5, "0.25": 0.25, "0.1": 0.1, "0": 0 };
/** Above this gap between the model's total and ours, the line is flagged for a human look. */
const MISMATCH = 0.1;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function toLineDrafts(analysis: StockAnalysis, catalogue: CatalogueProduct[]): LineDraft[] {
  const bySku = new Map(catalogue.map((p) => [p.sku.toUpperCase(), p]));
  return analysis.items.map((item) => {
    const product = item.matched_sku ? bySku.get(item.matched_sku.trim().toUpperCase()) ?? null : null;
    const fill = FILL[item.open_unit_fill_level];
    const units = item.full_units_count + fill;
    const nominal = product?.nominal_weight_kg ?? item.packaging_weight_kg;
    const scale = item.scale_measured_weight_kg;

    let qty: number, unit: StockUnit;
    if (product?.stock_unit === "unit") {
      // Counted products: the scale can still give a count when the unit weight is known.
      unit = "unit";
      qty = scale !== null && product.nominal_weight_kg ? scale / product.nominal_weight_kg : units;
    } else if (scale !== null) {
      unit = "kg"; qty = scale;
    } else if (nominal) {
      unit = "kg"; qty = units * nominal;
    } else {
      // Unknown product, no weight anywhere: keep the model's estimate, it is flagged low below.
      unit = "kg"; qty = item.computed_total_kg;
    }
    qty = round3(qty);

    const aiKg = item.computed_total_kg;
    const ourKg = unit === "kg" ? qty : product?.nominal_weight_kg ? qty * product.nominal_weight_kg : null;
    const mismatch = ourKg !== null && Math.abs(aiKg - ourKg) > MISMATCH * Math.max(ourKg, 1);
    const unknown = item.matched_sku !== null && product === null;
    // Unmatched lines and totals that disagree go to the top of the review list.
    // A line that ends at zero means the model saw something it did not count: a human must look.
    const confidence: Confidence = product === null || mismatch || qty === 0 ? "low" : item.confidence;

    return {
      product_id: product?.id ?? null,
      detected_label: item.detected_name,
      ai_full_units_count: item.full_units_count,
      ai_open_fill_ratio: fill,
      ai_estimated_qty: qty,
      scale_weight_kg: scale,
      full_units_count: item.full_units_count,
      open_fill_ratio: fill,
      validated_qty: qty,
      qty_unit: unit,
      confidence,
      reasoning_short: unknown ? `${item.reasoning_short} (SKU ${item.matched_sku} absent du catalogue)` : item.reasoning_short,
    };
  });
}
