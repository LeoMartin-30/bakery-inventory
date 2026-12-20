import type { FillRatio, StockUnit } from "./domain";

/**
 * The validated quantity of a line, from what the baker set with the big buttons. Pure, shared by the server
 * actions and the optimistic UI, so the number shown while saving is the number saved.
 * Weighed products: (full units + open fill) × nominal weight. Counted products: full units + open fill.
 */
export type QtyProduct = { stock_unit: StockUnit; nominal_weight_kg: number | null };

export function quantityFor(product: QtyProduct, fullUnits: number, fill: FillRatio): number {
  const units = fullUnits + fill;
  if (product.stock_unit === "unit") return round3(units);
  if (product.nominal_weight_kg === null) throw new Error("Produit au kg sans poids nominal.");
  return round3(units * product.nominal_weight_kg);
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Same, for a line that may carry a scale reading: the scale wins for weighed products, and gives a count
 * for counted products whose unit weight is known. Null when the line has no product yet (nothing to compute from).
 */
export function quantityForLine(product: QtyProduct | null, line: { full: number; fill: FillRatio; scaleKg: number | null }): number | null {
  if (!product) return null;
  if (line.scaleKg !== null) {
    if (product.stock_unit === "kg") return round3(line.scaleKg);
    if (product.nominal_weight_kg) return round3(line.scaleKg / product.nominal_weight_kg);
  }
  return quantityFor(product, line.full, line.fill);
}
