import { currentBakeryId } from "@/lib/bakery";
import { safeEqual } from "@/lib/auth";
import { pendingCaptures, processCapture } from "@/lib/process-capture";

export const maxDuration = 60;

/** Safety net (Vercel cron): reads photos that were never picked up or whose analysis died. Bearer CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("unauthorized", { status: 401 });
  const bakery = await currentBakeryId();
  const deadline = Date.now() + 45_000;
  const results: Record<string, string> = {};
  for (const id of await pendingCaptures(bakery)) {
    if (Date.now() > deadline) break;
    results[id] = await processCapture(bakery, id);
  }
  return Response.json({ processed: results });
}
