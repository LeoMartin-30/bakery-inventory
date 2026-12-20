import "server-only";
import { analyzeImage } from "./ai/analyze-inventory";
import { toLineDrafts } from "./ai/to-lines";
import { db, must } from "./db";
import type { BakeryId } from "./domain";
import { getCapture, listProducts } from "./inventory";

export const MAX_ATTEMPTS = 3;

/**
 * Reads one uploaded photo and writes its lines. Safe to run twice:
 *  - the claim only succeeds if nobody changed the row since we read it (same attempts count), so two runs never overlap;
 *  - the lines of a capture are replaced, not appended, so a retry never doubles a count.
 * Delivery notes write no stock line: their reading stays in raw_ai_json and is shown as suggestions.
 */
export async function processCapture(bakery: BakeryId, captureId: string): Promise<"done" | "failed" | "skipped"> {
  const c = await getCapture(bakery, captureId);
  if (!c || c.status === "done" || c.status === "processing" || c.attempts >= MAX_ATTEMPTS) return "skipped";

  const claimed = await must(db().from("inventory_captures")
    .update({ status: "processing", attempts: c.attempts + 1, error: null })
    .eq("bakery_id", bakery).eq("id", c.id).eq("attempts", c.attempts).in("status", ["queued", "failed"])
    .select("id"));
  if ((claimed as unknown[]).length === 0) return "skipped";

  try {
    const { data: blob, error } = await db().storage.from("captures").download(c.image_path);
    if (error || !blob) throw new Error(`Photo introuvable dans le stockage (${error?.message ?? "vide"}).`);
    const products = await listProducts(bakery);
    const result = await analyzeImage({
      type: c.capture_type,
      image: new Uint8Array(await blob.arrayBuffer()),
      mediaType: c.image_path.endsWith(".webp") ? "image/webp" : "image/jpeg",
      catalogue: products,
    });

    if (result.kind === "stock") {
      const drafts = toLineDrafts(result.output, products);
      await must(db().from("inventory_lines").delete().eq("bakery_id", bakery).eq("capture_id", c.id));
      if (drafts.length) {
        await must(db().from("inventory_lines").insert(drafts.map((d) => ({ ...d, bakery_id: bakery, session_id: c.session_id, capture_id: c.id }))));
      }
    }
    await must(db().from("inventory_captures").update({
      status: "done", provider_used: result.route.provider, model_used: result.route.model,
      raw_ai_json: result.output, error: result.failures.length ? result.failures.join(" | ") : null, processed_at: new Date().toISOString(),
    }).eq("bakery_id", bakery).eq("id", c.id));
    return "done";
  } catch (e) {
    console.error(`capture ${c.id}`, e);
    await must(db().from("inventory_captures").update({
      status: "failed", error: (e instanceof Error ? e.message : String(e)).slice(0, 1000), processed_at: new Date().toISOString(),
    }).eq("bakery_id", bakery).eq("id", c.id));
    return "failed";
  }
}

/**
 * The sweeper's work list: photos never picked up, failed ones with attempts left, and runs that died mid-way
 * (status still "processing" 10 minutes after the last attempt started). Those are put back to "failed" first.
 */
export async function pendingCaptures(bakery: BakeryId): Promise<string[]> {
  const stale = new Date(Date.now() - 10 * 60_000).toISOString();
  await must(db().from("inventory_captures").update({ status: "failed", error: "Analyse interrompue, relancée." })
    .eq("bakery_id", bakery).eq("status", "processing").lt("updated_at", stale));
  const rows = await must(db().from("inventory_captures").select("id")
    .eq("bakery_id", bakery).in("status", ["queued", "failed"]).lt("attempts", MAX_ATTEMPTS).order("created_at").limit(20));
  return (rows as { id: string }[]).map((r) => r.id);
}
