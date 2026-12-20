"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CaptureStatus, CaptureType } from "@/lib/domain";
import type { DeliveryNoteAnalysis } from "@/lib/ai/schemas";

export type CaptureView = {
  id: string; type: CaptureType; status: CaptureStatus; error: string | null; model: string | null; takenAt: string; lineCount: number;
  delivery: (DeliveryNoteAnalysis & { matched: Record<string, string> }) | null;
};

const TYPE_LABEL: Record<CaptureType, string> = { shelf_photo: "Étagère", open_bag: "Sac entamé", scale_reading: "Balance", delivery_note: "Bon de livraison" };
const STATUS: Record<CaptureStatus, { label: string; cls: string }> = {
  queued: { label: "En file", cls: "bg-[var(--warning-soft)]" },
  processing: { label: "Analyse…", cls: "bg-[var(--warning-soft)]" },
  done: { label: "Lue", cls: "bg-[var(--good-soft)] text-[var(--good)]" },
  failed: { label: "Échec", cls: "bg-[var(--critical-soft)] text-[var(--critical)]" },
};
const eur = (n: number | null) => (n === null ? "" : ` · ${n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} HT`);

export function CaptureList({ captures, editable }: { captures: CaptureView[]; editable: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const retry = (id: string) => start(async () => {
    const r = await fetch(`/api/captures/${id}/retry`, { method: "POST" });
    if (!r.ok) setError("Relance impossible.");
    router.refresh();
  });
  if (!captures.length) return <p className="text-sm text-ink-2">Aucune photo envoyée pour l&apos;instant.</p>;
  return (
    <ul className="space-y-2">
      {error && <li className="text-sm text-[var(--critical)]">{error}</li>}
      {captures.map((c) => (
        <li key={c.id} className="rounded-2xl border border-line bg-surface p-2">
          <div className="flex items-center gap-3">
            <a href={`/api/captures/${c.id}/photo`} target="_blank" rel="noreferrer" className="shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived redirect: next/image cannot cache it */}
              <img src={`/api/captures/${c.id}/photo`} alt={`Photo ${TYPE_LABEL[c.type]}`} className="h-16 w-16 rounded-xl bg-bg object-cover" loading="lazy" />
            </a>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{TYPE_LABEL[c.type]} <span className="font-normal text-ink-2">· {new Date(c.takenAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}</span></p>
              <p className="text-xs text-ink-2">
                <span className={`mr-1 rounded-full px-2 py-0.5 font-semibold ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                {c.status === "done" && c.type !== "delivery_note" && `${c.lineCount} ligne(s)`}
                {c.model && ` · ${c.model}`}
              </p>
              {c.status === "failed" && c.error && <p className="mt-1 line-clamp-2 text-xs text-[var(--critical)]">{c.error}</p>}
            </div>
            {c.status === "failed" && editable && (
              <button type="button" disabled={pending} onClick={() => retry(c.id)} className="min-h-12 shrink-0 rounded-xl border border-line px-3 text-sm font-semibold">Relancer</button>
            )}
          </div>
          {c.delivery && (
            <div className="mt-2 rounded-xl bg-bg p-2 text-sm">
              <p className="font-semibold">{c.delivery.supplier_name ?? "Fournisseur ?"}{c.delivery.document_number ? ` · ${c.delivery.document_number}` : ""}{c.delivery.delivery_date ? ` · ${c.delivery.delivery_date}` : ""}</p>
              <p className="mb-1 text-xs text-ink-2">Suggestions : ces lignes ne sont pas ajoutées au stock compté.</p>
              <ul className="space-y-1">
                {c.delivery.lines.map((l, i) => (
                  <li key={i} className="text-xs">
                    <span className="font-medium">{l.supplier_label}</span> · {l.quantity} {l.quantity_unit}{l.weight_kg !== null ? ` (${l.weight_kg} kg)` : ""}{eur(l.unit_price_ht)}
                    {l.lot_number ? ` · lot ${l.lot_number}` : ""}{l.best_before ? ` · DLC ${l.best_before}` : ""}
                    <span className={l.matched_sku && c.delivery!.matched[l.matched_sku] ? " text-[var(--good)]" : " text-[var(--warning)]"}>
                      {" "}→ {l.matched_sku && c.delivery!.matched[l.matched_sku] ? c.delivery!.matched[l.matched_sku] : "absent du catalogue"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
