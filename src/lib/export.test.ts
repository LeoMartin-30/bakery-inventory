import { test } from "node:test";
import assert from "node:assert/strict";
import { buildExport, cell, toCsv, type ExportLine, type ExportProduct } from "./export";

const products: ExportProduct[] = [
  { id: "t65", sku: "FAR-T65-25", name: "Farine T65, sac 25 kg", category: "flour", stock_unit: "kg", unit_price_ht: 0.9, min_stock_alert: 75 },
  { id: "sac", sku: "EMB-SAC-BAG", name: "Sacs baguette; kraft", category: "packaging", stock_unit: "unit", unit_price_ht: 18, min_stock_alert: 2 },
  { id: "lev", sku: "LEV-FRAI-500", name: "Levure fraîche", category: "other", stock_unit: "kg", unit_price_ht: 3.2, min_stock_alert: 2 },
];
const line = (o: Partial<ExportLine>): ExportLine => ({ id: "l", product_id: null, detected_label: "", capture_id: null, ai_estimated_qty: null,
  validated_qty: 0, qty_unit: "kg", confidence: "high", is_manually_adjusted: false, reasoning_short: "", ...o });
const lines = [
  line({ id: "a", product_id: "t65", capture_id: "c1", ai_estimated_qty: 75, validated_qty: 50 }),
  line({ id: "b", product_id: "t65", capture_id: "c2", ai_estimated_qty: 12.5, validated_qty: 12.5 }),
  line({ id: "c", product_id: "sac", validated_qty: 3, qty_unit: "unit", confidence: null, is_manually_adjusted: true }),
  line({ id: "d", detected_label: "=HYPERLINK(\"x\")", capture_id: "c2", validated_qty: 4, confidence: "low" }),
];
const captures = [{ id: "c1", taken_at: "2026-12-20T05:10:00Z" }, { id: "c2", taken_at: "2026-12-20T05:11:00Z" }];
const out = buildExport(products, lines, captures, "https://app.example");

test("synthèse: lines of one product are summed and valued", () => {
  const t65 = out.summary.find((r) => r.sku === "FAR-T65-25")!;
  assert.equal(t65.qty, 62.5);
  assert.equal(t65.value, 56.25);
  assert.equal(out.summary.find((r) => r.sku === "EMB-SAC-BAG")!.value, 54);
  assert.equal(out.totalValue, 110.25);
});

test("synthèse: an unmatched line is kept, without value", () => {
  const r = out.summary.find((x) => x.product.startsWith("Non reconnu"))!;
  assert.equal(r.qty, 4);
  assert.equal(r.value, null);
});

test("alertes: T65 below 75 kg; levure never counted shows at 0, after the counted ones; sacs above threshold absent", () => {
  assert.deepEqual(out.alerts.map((a) => [a.sku, a.qty, a.counted]), [["FAR-T65-25", 62.5, true], ["LEV-FRAI-500", 0, false]]);
});

test("audit: AI estimate vs validated, with a link to the photo", () => {
  assert.equal(out.audit[0].aiQty, 75);
  assert.equal(out.audit[0].validatedQty, 50);
  assert.equal(out.audit[0].photoUrl, "https://app.example/api/captures/c1/photo");
  assert.equal(out.audit[2].photoUrl, null);
  assert.equal(out.audit[2].confidence, "saisie manuelle");
});

test("csv: BOM, semicolons, decimal comma, quoting and formula neutralised", () => {
  const csv = toCsv(out, products, lines);
  assert.ok(csv.startsWith("\uFEFFSKU;Produit;"));
  const rows = csv.trimEnd().split("\r\n");
  assert.equal(rows.length, 5);
  assert.match(rows[2], /^FAR-T65-25;Farine T65, sac 25 kg;Farines;12,5;kg;0,9;11,25;12,5;haute;non;https:\/\/app\.example\/api\/captures\/c2\/photo;/);
  assert.match(rows[3], /^EMB-SAC-BAG;"Sacs baguette; kraft";/);
  assert.match(rows[4], /;"Non reconnu : =HYPERLINK\(""x""\)";/);
});

test("csv cell: a value starting like a formula is neutralised", () => {
  assert.equal(cell("=1+1"), "'=1+1");
  assert.equal(cell("-3"), "'-3");
  assert.equal(cell("Farine"), "Farine");
});
