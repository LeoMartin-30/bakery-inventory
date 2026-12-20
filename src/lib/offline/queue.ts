"use client";
import Dexie, { liveQuery, type Table } from "dexie";
import { drainQueue, type PhotoStore, type QueuedPhoto, type SyncReport } from "./sync";

/** IndexedDB: photos taken offline (cold room, cellar) wait here until the network is back. */
class Queue extends Dexie {
  photos!: Table<QueuedPhoto, string>;
  constructor() {
    super("fournil-inventaire");
    this.version(1).stores({ photos: "clientId, sessionId, state" });
  }
}

let queue: Queue | null = null;
const q = () => (queue ??= new Queue());

const store: PhotoStore = {
  list: () => q().photos.toArray(),
  put: async (p) => { await q().photos.put(p); },
  remove: async (id) => { await q().photos.delete(id); },
};

export const enqueue = (p: QueuedPhoto) => q().photos.put(p);
export const discard = (clientId: string) => q().photos.delete(clientId);

/** Live view of one inventory's waiting photos, for the counter under the camera button. */
export const watchQueue = (sessionId: string, onChange: (photos: QueuedPhoto[]) => void) =>
  liveQuery(() => q().photos.where("sessionId").equals(sessionId).toArray()).subscribe({ next: onChange });

let running: Promise<SyncReport> | null = null;
/** One run at a time: the camera, the online event and the timer may all ask at once. */
export function syncNow(): Promise<SyncReport> {
  running ??= drainQueue(store).finally(() => { running = null; });
  return running;
}
