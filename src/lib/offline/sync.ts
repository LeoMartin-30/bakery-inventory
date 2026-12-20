import type { CaptureType } from "../domain";

/**
 * The offline photo queue, drained in order. Each photo goes through two server calls and one upload:
 *   pending  --sign + PUT to the bucket-->  uploaded  --register-->  (removed from the queue)
 * The state is saved after the upload, so a cut between the two never re-uploads; both server calls are idempotent
 * on clientId anyway. A network failure stops the run (still offline); a refusal from the server (inventory locked,
 * deleted) parks the photo with its error so it is shown, not retried forever.
 */
export type QueuedPhoto = {
  clientId: string;
  sessionId: string;
  type: CaptureType;
  blob: Blob;
  ext: "webp" | "jpg";
  mediaType: "image/webp" | "image/jpeg";
  takenAt: string;
  state: "pending" | "uploaded" | "rejected";
  error?: string;
};

export interface PhotoStore {
  list(): Promise<QueuedPhoto[]>;
  put(p: QueuedPhoto): Promise<void>;
  remove(clientId: string): Promise<void>;
}

export type SyncReport = { synced: number; left: number; offline: boolean };

class Rejected extends Error {}

async function call(fetcher: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  const res = await fetcher(url, init); // throws on a network failure: we are offline
  if (res.ok) return res;
  const msg = await res.json().then((j: { error?: string }) => j.error).catch(() => null) ?? `HTTP ${res.status}`;
  if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) throw new Rejected(msg);
  throw new Error(msg); // 5xx, 408, 429: transient, retry later
}

export async function drainQueue(store: PhotoStore, fetcher: typeof fetch = fetch): Promise<SyncReport> {
  let synced = 0, offline = false;
  const photos = (await store.list()).filter((p) => p.state !== "rejected").sort((a, b) => a.takenAt.localeCompare(b.takenAt));
  for (const photo of photos) {
    const json = { "Content-Type": "application/json" };
    try {
      if (photo.state === "pending") {
        const sign = await call(fetcher, "/api/captures/sign", { method: "POST", headers: json,
          body: JSON.stringify({ sessionId: photo.sessionId, clientId: photo.clientId, ext: photo.ext }) });
        const { signedUrl } = (await sign.json()) as { signedUrl: string };
        await call(fetcher, signedUrl, { method: "PUT", headers: { "Content-Type": photo.mediaType, "x-upsert": "true" }, body: photo.blob });
        photo.state = "uploaded";
        await store.put(photo);
      }
      await call(fetcher, "/api/captures", { method: "POST", headers: json, body: JSON.stringify({
        sessionId: photo.sessionId, clientId: photo.clientId, ext: photo.ext, type: photo.type, takenAt: photo.takenAt }) });
      await store.remove(photo.clientId);
      synced++;
    } catch (e) {
      if (e instanceof Rejected) {
        await store.put({ ...photo, state: "rejected", error: e.message });
        continue;
      }
      offline = e instanceof TypeError; // fetch's network error
      break;
    }
  }
  const left = (await store.list()).filter((p) => p.state !== "rejected").length;
  return { synced, left, offline };
}
