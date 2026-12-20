import { currentBakeryId } from "@/lib/bakery";
import { db } from "@/lib/db";
import { getCapture } from "@/lib/inventory";

/**
 * The proof photo, behind the app login (proxy). The bucket is private: each visit gets a fresh 10-minute
 * signed URL, so the link written in the Excel export never expires.
 */
export async function GET(_: Request, ctx: RouteContext<"/api/captures/[id]/photo">) {
  const { id } = await ctx.params;
  const capture = await getCapture(await currentBakeryId(), id);
  if (!capture) return new Response("Photo introuvable.", { status: 404 });
  const { data, error } = await db().storage.from("captures").createSignedUrl(capture.image_path, 600);
  if (error) return new Response(`Stockage : ${error.message}`, { status: 502 });
  return Response.redirect(data.signedUrl, 302);
}
