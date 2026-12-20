import { test } from "node:test";
import assert from "node:assert/strict";
import { drainQueue, type PhotoStore, type QueuedPhoto } from "./sync";

function memoryStore(photos: QueuedPhoto[]): PhotoStore & { all: Map<string, QueuedPhoto> } {
  const all = new Map(photos.map((p) => [p.clientId, { ...p }]));
  return { all, list: async () => [...all.values()].map((p) => ({ ...p })), put: async (p) => { all.set(p.clientId, { ...p }); }, remove: async (id) => { all.delete(id); } };
}
const photo = (id: string, state: QueuedPhoto["state"] = "pending"): QueuedPhoto => ({
  clientId: id, sessionId: "s", type: "shelf_photo", blob: new Blob(["x"]), ext: "webp", mediaType: "image/webp", takenAt: `2026-12-20T05:00:0${id}Z`, state,
});
const ok = (body: unknown = {}) => new Response(JSON.stringify(body), { status: 200 });

/** A fake network: answers by URL, records the calls. */
function network(script: (url: string) => Response | "offline") {
  const calls: string[] = [];
  const f = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url.startsWith("https://") ? "PUT" : url);
    const r = script(url);
    if (r === "offline") throw new TypeError("Failed to fetch");
    return r;
  }) as typeof fetch;
  return { f, calls };
}

test("two photos online: signed, uploaded, registered, removed", async () => {
  const store = memoryStore([photo("1"), photo("2")]);
  const net = network((u) => (u.endsWith("/sign") ? ok({ signedUrl: "https://bucket/upload" }) : ok()));
  assert.deepEqual(await drainQueue(store, net.f), { synced: 2, left: 0, offline: false });
  assert.deepEqual(net.calls, ["/api/captures/sign", "PUT", "/api/captures", "/api/captures/sign", "PUT", "/api/captures"]);
});

test("offline: nothing lost, nothing called twice", async () => {
  const store = memoryStore([photo("1"), photo("2")]);
  const net = network(() => "offline");
  assert.deepEqual(await drainQueue(store, net.f), { synced: 0, left: 2, offline: true });
  assert.equal(net.calls.length, 1);
});

test("cut after the upload: the next run only registers (no second upload)", async () => {
  const store = memoryStore([photo("1")]);
  await drainQueue(store, network((u) => (u.endsWith("/sign") ? ok({ signedUrl: "https://bucket/upload" }) : u === "/api/captures" ? "offline" : ok())).f);
  assert.equal(store.all.get("1")?.state, "uploaded");
  const again = network(() => ok());
  assert.deepEqual(await drainQueue(store, again.f), { synced: 1, left: 0, offline: false });
  assert.deepEqual(again.calls, ["/api/captures"]);
});

test("inventory locked (409): the photo is parked with the reason, the next one still goes", async () => {
  const store = memoryStore([photo("1"), photo("2")]);
  let first = true;
  const net = network((u) => {
    if (u.endsWith("/sign") && first) { first = false; return new Response(JSON.stringify({ error: "Inventaire verrouillé." }), { status: 409 }); }
    return u.endsWith("/sign") ? ok({ signedUrl: "https://bucket/upload" }) : ok();
  });
  assert.deepEqual(await drainQueue(store, net.f), { synced: 1, left: 0, offline: false });
  assert.equal(store.all.get("1")?.state, "rejected");
  assert.equal(store.all.get("1")?.error, "Inventaire verrouillé.");
});

test("server error (503): stop and keep the photo for later", async () => {
  const store = memoryStore([photo("1")]);
  const net = network(() => new Response("{}", { status: 503 }));
  assert.deepEqual(await drainQueue(store, net.f), { synced: 0, left: 1, offline: false });
  assert.equal(store.all.get("1")?.state, "pending");
});
