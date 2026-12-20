import { after } from "next/server";
import { currentBakeryId } from "@/lib/bakery";
import { db, must } from "@/lib/db";
import { getCapture } from "@/lib/inventory";
import { processCapture } from "@/lib/process-capture";

export const maxDuration = 60;

/** The "Relancer" button on a failed photo: a fresh set of attempts, then a new read after the response. */
export async function POST(_: Request, ctx: RouteContext<"/api/captures/[id]/retry">) {
  const { id } = await ctx.params;
  const bakery = await currentBakeryId();
  const capture = await getCapture(bakery, id);
  if (!capture) return Response.json({ error: "Photo introuvable." }, { status: 404 });
  if (capture.status !== "failed") return Response.json({ status: capture.status });
  await must(db().from("inventory_captures").update({ status: "queued", attempts: 0, error: null }).eq("bakery_id", bakery).eq("id", id).eq("status", "failed"));
  after(() => processCapture(bakery, id));
  return Response.json({ status: "queued" });
}
