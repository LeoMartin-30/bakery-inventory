import { after } from "next/server";
import { z } from "zod";
import { currentBakeryId } from "@/lib/bakery";
import { CAPTURE_TYPES } from "@/lib/domain";
import { capturePath, getSession, registerCapture } from "@/lib/inventory";
import { processCapture } from "@/lib/process-capture";

export const maxDuration = 60;

const Body = z.object({
  sessionId: z.uuid(), clientId: z.uuid(), ext: z.enum(["webp", "jpg"]),
  type: z.enum(CAPTURE_TYPES), takenAt: z.iso.datetime({ offset: true }),
});

/**
 * Step 2 of a photo sync, once the image is in the bucket: record the capture and read it after the response.
 * Idempotent on clientId, so the phone can replay it after a network cut.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Requête invalide." }, { status: 400 });
  const b = parsed.data;
  const bakery = await currentBakeryId();
  const session = await getSession(bakery, b.sessionId);
  if (!session) return Response.json({ error: "Inventaire introuvable." }, { status: 404 });
  if (session.status === "locked") return Response.json({ error: "Inventaire verrouillé." }, { status: 409 });

  const capture = await registerCapture(bakery, {
    sessionId: session.id, clientId: b.clientId, path: capturePath(bakery, session.id, b.clientId, b.ext), type: b.type, takenAt: b.takenAt,
  });
  if (capture.status === "queued") after(() => processCapture(bakery, capture.id));
  return Response.json({ id: capture.id, status: capture.status });
}
