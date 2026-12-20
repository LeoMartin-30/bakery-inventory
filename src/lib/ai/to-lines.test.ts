import { test } from "node:test";
import assert from "node:assert/strict";
import { toLineDrafts, type CatalogueProduct } from "./to-lines";
import type { StockItem } from "./schemas";

const CATALOGUE: CatalogueProduct[] = [
  { id: "p-t65", sku: "FAR-T65-25", stock_unit: "kg", nominal_weight_kg: 25 },
  { id: "p-lev", sku: "LEV-FRAI-500", stock_unit: "kg", nominal_weight_kg: 0.5 },
  { id: "p-sac", sku: "EMB-SAC-BAG", stock_unit: "unit", nominal_weight_kg: null },
  { id: "p-oeuf", sku: "OEUF-30", stock_unit: "unit", nominal_weight_kg: 1.8 },
];
const item = (o: Partial<StockItem>): StockItem => ({
  matched_sku: null, detected_name: "x", packaging_weight_kg: null, full_units_count: 0, open_unit_fill_level: "0",
  scale_measured_weight_kg: null, computed_total_kg: 0, confidence: "high", reasoning_short: "vu", ...o,
});
const one = (o: Partial<StockItem>) => toLineDrafts({ items: [item(o)] }, CATALOGUE)[0];

test("3 full T65 bags + one half bag = 87.5 kg, from the catalogue weight", () => {
  const l = one({ matched_sku: "FAR-T65-25", full_units_count: 3, open_unit_fill_level: "0.5", computed_total_kg: 87.5 });
  assert.equal(l.product_id, "p-t65");
  assert.equal(l.validated_qty, 87.5);
  assert.equal(l.qty_unit, "kg");
  assert.equal(l.open_fill_ratio, 0.5);
  assert.equal(l.confidence, "high");
});

test("the model's total is ignored when it disagrees, and the line drops to low", () => {
  const l = one({ matched_sku: "FAR-T65-25", full_units_count: 3, computed_total_kg: 100 });
  assert.equal(l.validated_qty, 75);
  assert.equal(l.confidence, "low");
});

test("counted product: 2 cartons + a quarter = 2.25 units", () => {
  const l = one({ matched_sku: "EMB-SAC-BAG", full_units_count: 2, open_unit_fill_level: "0.25", computed_total_kg: 0, confidence: "medium" });
  assert.equal(l.validated_qty, 2.25);
  assert.equal(l.qty_unit, "unit");
  assert.equal(l.confidence, "medium");
});

test("scale reading wins for a weighed product", () => {
  const l = one({ matched_sku: "LEV-FRAI-500", scale_measured_weight_kg: 1.35, computed_total_kg: 1.35 });
  assert.equal(l.validated_qty, 1.35);
  assert.equal(l.scale_weight_kg, 1.35);
});

test("scale on a counted product with a unit weight gives a count", () => {
  const l = one({ matched_sku: "OEUF-30", scale_measured_weight_kg: 3.6, computed_total_kg: 3.6 });
  assert.equal(l.validated_qty, 2);
  assert.equal(l.qty_unit, "unit");
});

test("SKU invented by the model: no product, low, said in the reasoning", () => {
  const l = one({ matched_sku: "FAR-XYZ", packaging_weight_kg: 25, full_units_count: 1, computed_total_kg: 25 });
  assert.equal(l.product_id, null);
  assert.equal(l.validated_qty, 25);
  assert.equal(l.confidence, "low");
  assert.match(l.reasoning_short, /FAR-XYZ absent/);
});

test("SKU matching ignores case and spaces", () => {
  assert.equal(one({ matched_sku: " far-t65-25 ", full_units_count: 1, computed_total_kg: 25 }).product_id, "p-t65");
});

test("unknown product without any weight keeps the model's estimate, low", () => {
  const l = one({ full_units_count: 2, computed_total_kg: 4 });
  assert.equal(l.validated_qty, 4);
  assert.equal(l.confidence, "low");
});

test("a line counted at zero is flagged low (an open bag read as empty)", () => {
  const l = one({ matched_sku: "FAR-T65-25", detected_name: "T65 OUVERT", full_units_count: 0, open_unit_fill_level: "0", computed_total_kg: 0 });
  assert.equal(l.validated_qty, 0);
  assert.equal(l.confidence, "low");
});
