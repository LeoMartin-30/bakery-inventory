/**
 * Runs the AI service on one local photo against the Supabase catalogue, without writing anything.
 *   npm run analyze -- <photo.jpg|webp> <shelf_photo|open_bag|scale_reading|delivery_note>
 */
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { analyzeImage } from "../src/lib/ai/analyze-inventory";
import { toLineDrafts } from "../src/lib/ai/to-lines";
import { CAPTURE_TYPES, type CaptureType } from "../src/lib/domain";

const [file, type] = process.argv.slice(2);
if (!file || !CAPTURE_TYPES.includes(type as CaptureType)) {
  console.error(`usage: npm run analyze -- <photo> <${CAPTURE_TYPES.join("|")}>`);
  process.exit(2);
}
const mediaType = /\.webp$/i.test(file) ? "image/webp" : /\.jpe?g$/i.test(file) ? "image/jpeg" : null;
if (!mediaType) throw new Error("Photo .jpg ou .webp attendue (l'app compresse en WebP/JPEG).");

const s = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false }, realtime: { transport: ws as never } });
const { data: products, error } = await s.from("products").select("id, sku, name, unit_type, stock_unit, nominal_weight_kg").eq("active", true);
if (error) throw new Error(error.message);
const catalogue = products.map((p) => ({ ...p, nominal_weight_kg: p.nominal_weight_kg === null ? null : Number(p.nominal_weight_kg) }));

const started = Date.now();
const r = await analyzeImage({ type: type as CaptureType, image: new Uint8Array(await readFile(file)), mediaType, catalogue });
console.log(`${r.route.provider}:${r.route.model} en ${((Date.now() - started) / 1000).toFixed(1)} s${r.failures.length ? `, après échecs : ${r.failures.join(" | ")}` : ""}`);
console.log(JSON.stringify(r.output, null, 2));
if (r.kind === "stock") console.table(toLineDrafts(r.output, catalogue).map((l) => ({
  sku: catalogue.find((p) => p.id === l.product_id)?.sku ?? "—", label: l.detected_label, pleins: l.full_units_count,
  entamé: l.open_fill_ratio, qty: l.validated_qty, unité: l.qty_unit, confiance: l.confidence,
})));
