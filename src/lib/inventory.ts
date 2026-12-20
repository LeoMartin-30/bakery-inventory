import "server-only";
import { z } from "zod";
import { db, must } from "./db";
import { CAPTURE_STATUSES, CAPTURE_TYPES, CATEGORIES, CONFIDENCES, FILL_RATIOS, SESSION_STATUSES, STOCK_UNITS, UNIT_TYPES, type BakeryId } from "./domain";

/**
 * Reads and writes of the inventory tables. Every function takes the bakery id and filters on it,
 * so the day the app serves several bakeries, nothing here changes.
 * Rows are parsed at this boundary: numeric columns come back from PostgREST as numbers or strings.
 */
const num = z.coerce.number();
const numOrNull = z.union([z.null(), z.coerce.number()]);
const fill = z.coerce.number().refine((v) => (FILL_RATIOS as readonly number[]).includes(v)).transform((v) => v as (typeof FILL_RATIOS)[number]);

export const Product = z.object({
  id: z.string(), sku: z.string(), name: z.string(), category: z.enum(CATEGORIES), unit_type: z.enum(UNIT_TYPES),
  stock_unit: z.enum(STOCK_UNITS), nominal_weight_kg: numOrNull, unit_price_ht: numOrNull, min_stock_alert: numOrNull, active: z.boolean(),
});
export type Product = z.infer<typeof Product>;

export const Session = z.object({
  id: z.string(), label: z.string(), notes: z.string(), status: z.enum(SESSION_STATUSES), started_at: z.string(), locked_at: z.string().nullable(),
});
export type Session = z.infer<typeof Session>;

export const Capture = z.object({
  id: z.string(), session_id: z.string(), client_id: z.string(), image_path: z.string(), capture_type: z.enum(CAPTURE_TYPES),
  status: z.enum(CAPTURE_STATUSES), provider_used: z.string().nullable(), model_used: z.string().nullable(), raw_ai_json: z.unknown(),
  error: z.string().nullable(), attempts: num, taken_at: z.string(), created_at: z.string(), processed_at: z.string().nullable(),
});
export type Capture = z.infer<typeof Capture>;

export const Line = z.object({
  id: z.string(), session_id: z.string(), capture_id: z.string().nullable(), product_id: z.string().nullable(), detected_label: z.string(),
  ai_full_units_count: numOrNull, ai_open_fill_ratio: z.union([z.null(), fill]), ai_estimated_qty: numOrNull, scale_weight_kg: numOrNull,
  full_units_count: num, open_fill_ratio: fill, validated_qty: num, qty_unit: z.enum(STOCK_UNITS),
  confidence: z.enum(CONFIDENCES).nullable(), reasoning_short: z.string(), is_manually_adjusted: z.boolean(), created_at: z.string(),
});
export type Line = z.infer<typeof Line>;

const PRODUCT_COLS = "id, sku, name, category, unit_type, stock_unit, nominal_weight_kg, unit_price_ht, min_stock_alert, active";
const SESSION_COLS = "id, label, notes, status, started_at, locked_at";
const CAPTURE_COLS = "id, session_id, client_id, image_path, capture_type, status, provider_used, model_used, raw_ai_json, error, attempts, taken_at, created_at, processed_at";
const LINE_COLS = "id, session_id, capture_id, product_id, detected_label, ai_full_units_count, ai_open_fill_ratio, ai_estimated_qty, scale_weight_kg, full_units_count, open_fill_ratio, validated_qty, qty_unit, confidence, reasoning_short, is_manually_adjusted, created_at";

// ---------- products ----------

export async function listProducts(bakery: BakeryId, onlyActive = true): Promise<Product[]> {
  let q = db().from("products").select(PRODUCT_COLS).eq("bakery_id", bakery);
  if (onlyActive) q = q.eq("active", true);
  return z.array(Product).parse(await must(q.order("category").order("name")));
}

// ---------- sessions ----------

export async function listSessions(bakery: BakeryId): Promise<Session[]> {
  return z.array(Session).parse(await must(db().from("inventory_sessions").select(SESSION_COLS).eq("bakery_id", bakery).order("started_at", { ascending: false }).limit(100)));
}

export async function getSession(bakery: BakeryId, id: string): Promise<Session | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const row = await must(db().from("inventory_sessions").select(SESSION_COLS).eq("bakery_id", bakery).eq("id", id).maybeSingle());
  return row ? Session.parse(row) : null;
}

export async function createSession(bakery: BakeryId, label: string): Promise<string> {
  const row = await must(db().from("inventory_sessions").insert({ bakery_id: bakery, label }).select("id").single());
  return (row as unknown as { id: string }).id;
}

/** Refuses while a photo is still waiting or being read: its lines would land after the lock (and the trigger would reject them). */
export async function lockSession(bakery: BakeryId, id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const pending = await must(db().from("inventory_captures").select("id").eq("bakery_id", bakery).eq("session_id", id).in("status", ["queued", "processing"]));
  if ((pending as unknown[]).length) return { ok: false, error: `${(pending as unknown[]).length} photo(s) encore en analyse. Attends la fin avant de verrouiller.` };
  await must(db().from("inventory_sessions").update({ status: "locked", locked_at: new Date().toISOString() }).eq("bakery_id", bakery).eq("id", id).eq("status", "draft"));
  return { ok: true };
}

// ---------- captures ----------

export async function listCaptures(bakery: BakeryId, sessionId: string): Promise<Capture[]> {
  return z.array(Capture).parse(await must(db().from("inventory_captures").select(CAPTURE_COLS).eq("bakery_id", bakery).eq("session_id", sessionId).order("taken_at")));
}

export async function getCapture(bakery: BakeryId, id: string): Promise<Capture | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const row = await must(db().from("inventory_captures").select(CAPTURE_COLS).eq("bakery_id", bakery).eq("id", id).maybeSingle());
  return row ? Capture.parse(row) : null;
}

export const capturePath = (bakery: BakeryId, sessionId: string, clientId: string, ext: "webp" | "jpg") => `${bakery}/${sessionId}/${clientId}.${ext}`;

/** Idempotent on client_id: a sync replayed after a network cut returns the row of the first one. */
export async function registerCapture(bakery: BakeryId, c: { sessionId: string; clientId: string; path: string; type: Capture["capture_type"]; takenAt: string }): Promise<Capture> {
  await must(db().from("inventory_captures").upsert({
    bakery_id: bakery, session_id: c.sessionId, client_id: c.clientId, image_path: c.path, capture_type: c.type, taken_at: c.takenAt,
  }, { onConflict: "client_id", ignoreDuplicates: true }));
  const row = await must(db().from("inventory_captures").select(CAPTURE_COLS).eq("bakery_id", bakery).eq("client_id", c.clientId).single());
  return Capture.parse(row);
}

// ---------- lines ----------

export async function listLines(bakery: BakeryId, sessionId: string): Promise<Line[]> {
  return z.array(Line).parse(await must(db().from("inventory_lines").select(LINE_COLS).eq("bakery_id", bakery).eq("session_id", sessionId).order("created_at")));
}

export async function getLine(bakery: BakeryId, id: string): Promise<Line | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const row = await must(db().from("inventory_lines").select(LINE_COLS).eq("bakery_id", bakery).eq("id", id).maybeSingle());
  return row ? Line.parse(row) : null;
}

export async function updateLine(bakery: BakeryId, id: string, patch: Partial<Pick<Line, "product_id" | "full_units_count" | "open_fill_ratio" | "validated_qty" | "qty_unit" | "scale_weight_kg" | "is_manually_adjusted">>) {
  await must(db().from("inventory_lines").update({ ...patch, updated_at: new Date().toISOString() }).eq("bakery_id", bakery).eq("id", id));
}

export async function deleteLine(bakery: BakeryId, id: string) {
  await must(db().from("inventory_lines").delete().eq("bakery_id", bakery).eq("id", id));
}

export async function insertLine(bakery: BakeryId, sessionId: string, line: Omit<Line, "id" | "session_id" | "created_at" | "capture_id"> & { capture_id?: string | null }) {
  await must(db().from("inventory_lines").insert({ ...line, bakery_id: bakery, session_id: sessionId }));
}
