"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { currentBakeryId } from "@/lib/bakery";
import { FILL_RATIOS, type FillRatio } from "@/lib/domain";
import { createSession, deleteLine, getLine, getSession, insertLine, listProducts, lockSession, updateLine } from "@/lib/inventory";
import { quantityForLine } from "@/lib/quantity";

type Result = { ok: true } | { ok: false; error: string };
const Fill = z.number().refine((v): v is FillRatio => (FILL_RATIOS as readonly number[]).includes(v), "Cran de remplissage invalide.");
const Units = z.number().int().min(0).max(999);

const refresh = (sessionId: string) => revalidatePath(`/inventaires/${sessionId}`);

export async function createInventory(form: FormData) {
  const label = String(form.get("label") ?? "").trim().slice(0, 80);
  const id = await createSession(await currentBakeryId(), label);
  revalidatePath("/");
  redirect(`/inventaires/${id}`);
}

/** Loads a line of a draft inventory with its product, or says why it cannot be edited. */
async function editable(lineId: string) {
  const bakery = await currentBakeryId();
  const line = await getLine(bakery, lineId);
  if (!line) return { ok: false as const, error: "Ligne introuvable." };
  const session = await getSession(bakery, line.session_id);
  if (session?.status !== "draft") return { ok: false as const, error: "Inventaire verrouillé." };
  const product = line.product_id ? (await listProducts(bakery, false)).find((p) => p.id === line.product_id) ?? null : null;
  return { ok: true as const, bakery, line, product };
}

/** The + / - buttons and the fill notches. The quantity is recomputed here, never taken from the client. */
export async function setLineCounts(lineId: string, fullUnits: number, fill: number): Promise<Result> {
  const u = Units.safeParse(fullUnits), f = Fill.safeParse(fill);
  if (!u.success || !f.success) return { ok: false, error: "Valeurs invalides." };
  const e = await editable(lineId);
  if (!e.ok) return { ok: false, error: e.error };
  const qty = quantityForLine(e.product, { full: u.data, fill: f.data, scaleKg: null });
  await updateLine(e.bakery, lineId, { full_units_count: u.data, open_fill_ratio: f.data, scale_weight_kg: null, is_manually_adjusted: true,
    ...(qty === null ? {} : { validated_qty: qty }) });
  refresh(e.line.session_id);
  return { ok: true };
}

/** A scale reading corrected by hand. */
export async function setLineWeight(lineId: string, kg: number): Promise<Result> {
  const w = z.number().min(0).max(10_000).safeParse(kg);
  if (!w.success) return { ok: false, error: "Poids invalide." };
  const e = await editable(lineId);
  if (!e.ok) return { ok: false, error: e.error };
  const qty = quantityForLine(e.product, { full: e.line.full_units_count, fill: e.line.open_fill_ratio, scaleKg: w.data }) ?? w.data;
  await updateLine(e.bakery, lineId, { scale_weight_kg: w.data, validated_qty: qty, is_manually_adjusted: true });
  refresh(e.line.session_id);
  return { ok: true };
}

/** Matching a line the AI could not place (or got wrong) to a catalogue product: the quantity follows the product's unit. */
export async function setLineProduct(lineId: string, productId: string): Promise<Result> {
  const e = await editable(lineId);
  if (!e.ok) return { ok: false, error: e.error };
  const product = (await listProducts(e.bakery)).find((p) => p.id === productId);
  if (!product) return { ok: false, error: "Produit introuvable." };
  const qty = quantityForLine(product, { full: e.line.full_units_count, fill: e.line.open_fill_ratio, scaleKg: e.line.scale_weight_kg })!;
  await updateLine(e.bakery, lineId, { product_id: product.id, qty_unit: product.stock_unit, validated_qty: qty, is_manually_adjusted: true });
  refresh(e.line.session_id);
  return { ok: true };
}

export async function removeLine(lineId: string): Promise<Result> {
  const e = await editable(lineId);
  if (!e.ok) return { ok: false, error: e.error };
  await deleteLine(e.bakery, lineId);
  refresh(e.line.session_id);
  return { ok: true };
}

/** A product counted without a photo. */
export async function addLine(sessionId: string, productId: string): Promise<Result> {
  const bakery = await currentBakeryId();
  const session = await getSession(bakery, sessionId);
  if (session?.status !== "draft") return { ok: false, error: "Inventaire verrouillé ou introuvable." };
  const product = (await listProducts(bakery)).find((p) => p.id === productId);
  if (!product) return { ok: false, error: "Produit introuvable." };
  await insertLine(bakery, sessionId, {
    product_id: product.id, detected_label: product.name, ai_full_units_count: null, ai_open_fill_ratio: null, ai_estimated_qty: null,
    scale_weight_kg: null, full_units_count: 1, open_fill_ratio: 0, validated_qty: quantityForLine(product, { full: 1, fill: 0, scaleKg: null })!,
    qty_unit: product.stock_unit, confidence: null, reasoning_short: "Ajouté à la main", is_manually_adjusted: true,
  });
  refresh(sessionId);
  return { ok: true };
}

export async function lockInventory(sessionId: string): Promise<Result> {
  const r = await lockSession(await currentBakeryId(), sessionId);
  refresh(sessionId);
  revalidatePath("/");
  return r;
}
