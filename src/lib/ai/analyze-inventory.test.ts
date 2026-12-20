import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { analyzeImage, AnalysisFailed } from "./analyze-inventory";
import type { Route } from "./routing";

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } };
const answer = (text: string) => new MockLanguageModelV4({
  doGenerate: async () => ({ content: [{ type: "text", text }], finishReason: { unified: "stop", raw: undefined }, usage, warnings: [] }),
});
const failing = (msg: string) => new MockLanguageModelV4({ doGenerate: async () => { throw new Error(msg); } });

const STOCK = JSON.stringify({ items: [{ matched_sku: "FAR-T65-25", detected_name: "Farine T65", packaging_weight_kg: 25, full_units_count: 2,
  open_unit_fill_level: "0", scale_measured_weight_kg: null, computed_total_kg: 50, confidence: "high", reasoning_short: "2 sacs" }] });
const input = { type: "shelf_photo" as const, image: new Uint8Array([1, 2, 3]), mediaType: "image/webp" as const,
  catalogue: [{ sku: "FAR-T65-25", name: "Farine T65", unit_type: "bag" as const, stock_unit: "kg" as const, nominal_weight_kg: 25 }] };
const env = { MISTRAL_API_KEY: "k" };

test("first route answers: no fallback", async () => {
  const seen: string[] = [];
  const r = await analyzeImage(input, { env, model: (route: Route) => { seen.push(route.model); return answer(STOCK); } });
  assert.equal(r.kind, "stock");
  assert.deepEqual(seen, ["mistral-large-latest"]);
  assert.equal(r.route.model, "mistral-large-latest");
  assert.deepEqual(r.failures, []);
});

test("first route errors: the second one answers with the same schema", async () => {
  const r = await analyzeImage(input, { env, model: (route) => (route.model === "mistral-large-latest" ? failing("503 overloaded") : answer(STOCK)) });
  assert.equal(r.route.model, "mistral-small-latest");
  assert.equal(r.kind === "stock" && r.output.items[0].full_units_count, 2);
  assert.match(r.failures[0], /mistral-large-latest → 503 overloaded/);
});

test("output that breaks the schema counts as a failure", async () => {
  const bad = JSON.stringify({ items: [{ matched_sku: "X", open_unit_fill_level: "0.3" }] });
  const r = await analyzeImage(input, { env, model: (route) => answer(route.model === "mistral-large-latest" ? bad : STOCK) });
  assert.equal(r.route.model, "mistral-small-latest");
  assert.equal(r.failures.length, 1);
});

test("a slow model times out and falls through", async () => {
  // A real 2 s timer keeps the event loop alive; the 50 ms timeout must cut it short.
  const slow = new MockLanguageModelV4({ doGenerate: ({ abortSignal }) => new Promise((resolve, reject) => {
    const t = setTimeout(() => resolve({ content: [{ type: "text", text: STOCK }], finishReason: { unified: "stop", raw: undefined }, usage, warnings: [] }), 2000);
    abortSignal?.addEventListener("abort", () => { clearTimeout(t); reject(new Error("aborted")); });
  }) });
  const started = Date.now();
  const r = await analyzeImage(input, { env, timeoutMs: 50, model: (route) => (route.model === "mistral-large-latest" ? slow : answer(STOCK)) });
  assert.equal(r.route.model, "mistral-small-latest");
  assert.ok(Date.now() - started < 1000, `took ${Date.now() - started} ms`);
});

test("every route fails: AnalysisFailed lists them all", async () => {
  await assert.rejects(analyzeImage(input, { env, model: () => failing("401 bad key") }), (e: unknown) => {
    assert.ok(e instanceof AnalysisFailed);
    assert.equal(e.failures.length, 2);
    return true;
  });
});

test("delivery note uses the delivery schema", async () => {
  const bl = JSON.stringify({ supplier_name: "Moulin X", delivery_date: "2026-12-18", document_number: "BL-42", lines: [
    { supplier_label: "T65 25KG", matched_sku: "FAR-T65-25", quantity: 4, quantity_unit: "sac", weight_kg: 100, unit_price_ht: 22.5, lot_number: null, best_before: null, confidence: "high" }] });
  const r = await analyzeImage({ ...input, type: "delivery_note" }, { env, model: () => answer(bl) });
  assert.equal(r.kind, "delivery");
  assert.equal(r.kind === "delivery" && r.output.lines[0].weight_kg, 100);
});
