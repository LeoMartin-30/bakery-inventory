"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CaptureType } from "@/lib/domain";
import { compressPhoto } from "@/lib/offline/compress";
import { discard, enqueue, syncNow, watchQueue } from "@/lib/offline/queue";
import type { QueuedPhoto } from "@/lib/offline/sync";

const TYPES: { type: CaptureType; label: string; hint: string }[] = [
  { type: "shelf_photo", label: "Étagère", hint: "sacs, cartons, seaux" },
  { type: "open_bag", label: "Sac entamé", hint: "capacité + niveau" },
  { type: "scale_reading", label: "Balance", hint: "produit + écran lisible" },
  { type: "delivery_note", label: "Bon de livraison", hint: "BL ou facture" },
];

/**
 * The camera button. Every photo is compressed, put in IndexedDB, then sent when the network allows:
 * right away, when the phone comes back online, when the app comes back to the front, and every 20 s.
 */
export function CapturePanel({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<CaptureType>("shelf_photo");
  const [queue, setQueue] = useState<QueuedPhoto[]>([]);
  const [busy, setBusy] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const sub = watchQueue(sessionId, setQueue);
    const run = () => syncNow().then((r) => {
      if (r.synced) router.refresh();
      setNote(r.offline && r.left ? "Hors ligne : les photos partiront au retour du réseau." : null);
    }).catch(() => {});
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(run, 20_000);
    return () => { sub.unsubscribe(); window.removeEventListener("online", run); document.removeEventListener("visibilitychange", onVisible); clearInterval(timer); };
  }, [sessionId, router]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy((n) => n + files.length);
    for (const file of Array.from(files)) {
      try {
        const c = await compressPhoto(file);
        await enqueue({ clientId: crypto.randomUUID(), sessionId, type, blob: c.blob, ext: c.ext, mediaType: c.mediaType,
          takenAt: new Date(file.lastModified || Date.now()).toISOString(), state: "pending" });
      } catch (e) {
        setNote(`Photo illisible : ${e instanceof Error ? e.message : "erreur"}`);
      } finally {
        setBusy((n) => n - 1);
      }
    }
    syncNow().then((r) => r.synced && router.refresh()).catch(() => {});
  }

  const waiting = queue.filter((p) => p.state !== "rejected");
  const rejected = queue.filter((p) => p.state === "rejected");
  const input = (ref: React.RefObject<HTMLInputElement | null>, withCamera: boolean) => (
    <input ref={ref} type="file" accept="image/*" multiple className="hidden" {...(withCamera ? { capture: "environment" as const } : {})}
      onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
  );

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Type de photo">
        {TYPES.map((t) => (
          <button key={t.type} type="button" role="radio" aria-checked={type === t.type} onClick={() => setType(t.type)}
            className={`min-h-16 rounded-2xl border-2 px-3 py-2 text-left transition ${type === t.type ? "border-[var(--brand)] bg-[var(--brand)]/10" : "border-line bg-surface"}`}>
            <span className="block text-base font-semibold">{t.label}</span>
            <span className="block text-xs text-ink-2">{t.hint}</span>
          </button>
        ))}
      </div>
      {input(camera, true)}
      {input(gallery, false)}
      <button type="button" onClick={() => camera.current?.click()}
        className="flex min-h-20 w-full items-center justify-center gap-3 rounded-3xl bg-[var(--brand)] text-xl font-bold text-white shadow-sm active:scale-[0.99]">
        <svg aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 8h3l2-3h8l2 3h3v12H3z" /><circle cx="12" cy="13" r="4" /></svg>
        Prendre une photo
      </button>
      <button type="button" onClick={() => gallery.current?.click()} className="w-full py-1 text-sm text-ink-2 underline">ou importer depuis la galerie</button>

      {(busy > 0 || waiting.length > 0) && (
        <p className="rounded-xl bg-[var(--warning-soft)] px-3 py-2 text-sm" aria-live="polite">
          {busy > 0 ? `Compression de ${busy} photo(s)… ` : ""}
          {waiting.length > 0 ? `${waiting.length} photo(s) en attente d'envoi, gardées sur le téléphone.` : ""}
        </p>
      )}
      {note && <p className="text-sm text-ink-2">{note}</p>}
      {rejected.map((p) => (
        <p key={p.clientId} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--critical-soft)] px-3 py-2 text-sm">
          <span>Photo refusée : {p.error}</span>
          <button type="button" onClick={() => discard(p.clientId)} className="shrink-0 font-semibold underline">Retirer</button>
        </p>
      ))}
    </div>
  );
}
