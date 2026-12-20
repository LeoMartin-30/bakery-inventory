import "server-only";
import { db, must } from "./db";
import type { BakeryId } from "./domain";

/**
 * Which bakery a request works on. Today: BAKERY_ID if set, else the only bakery in the database.
 * Multi-bakery later: read it from the signed-in user's membership instead; every query already filters on it.
 */
export function pickBakery(rows: { id: string }[], envId: string | undefined): BakeryId {
  if (envId) {
    if (!rows.some((r) => r.id === envId)) throw new Error(`BAKERY_ID ${envId} introuvable.`);
    return envId as BakeryId;
  }
  if (rows.length === 1) return rows[0].id as BakeryId;
  throw new Error(rows.length === 0
    ? "Aucune boulangerie en base : lancer le seed (supabase db push --include-seed)."
    : "Plusieurs boulangeries en base : définir BAKERY_ID.");
}

let cached: Promise<BakeryId> | undefined;
export function currentBakeryId(): Promise<BakeryId> {
  const envId = process.env.BAKERY_ID || undefined;
  // With BAKERY_ID, look that one up (a limit would miss it among many); without, two rows are enough to see "several".
  const q = db().from("bakeries").select("id");
  cached ??= must(envId ? q.eq("id", envId) : q.limit(2))
    .then((rows) => pickBakery(rows, envId))
    .catch((e) => { cached = undefined; throw e; });
  return cached;
}
