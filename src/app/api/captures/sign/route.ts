import { z } from "zod";
import { currentBakeryId } from "@/lib/bakery";
import { db } from "@/lib/db";
import { capturePath, getSession } from "@/lib/inventory";

const Body = z.object({ sessionId: z.uuid(), clientId: z.uuid(), ext: z.enum(["webp", "jpg"]) });

/**
 * Step 1 of a photo sync: a signed URL the phone PUTs the compressed image to, straight into the private bucket.
 * The image never goes through this function (Vercel caps request bodies at 4.5 MB). Upsert: a retried upload
 * of the same photo overwrites itself.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Requête invalide." }, { status: 400 });
  const bakery = await currentBakeryId();
  const session = await getSession(bakery, parsed.data.sessionId);
  if (!session) return Response.json({ error: "Inventaire introuvable." }, { status: 404 });
  if (session.status === "locked") return Response.json({ error: "Inventaire verrouillé." }, { status: 409 });

  const path = capturePath(bakery, session.id, parsed.data.clientId, parsed.data.ext);
  const { data, error } = await db().storage.from("captures").createSignedUploadUrl(path, { upsert: true });
  if (error) return Response.json({ error: `Stockage : ${error.message}` }, { status: 502 });
  return Response.json({ path, signedUrl: data.signedUrl });
}
