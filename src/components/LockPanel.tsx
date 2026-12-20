"use client";
import { useState, useTransition } from "react";
import { lockInventory } from "@/app/inventaires/actions";

/** Locking is final (the database refuses any change after it), so it asks once. */
export function LockPanel({ sessionId, canLock, reason }: { sessionId: string; canLock: boolean; reason: string | null }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!confirm) {
    return (
      <div className="space-y-1">
        <button type="button" disabled={!canLock} onClick={() => setConfirm(true)} className="min-h-14 w-full rounded-2xl bg-ink text-base font-bold text-surface disabled:opacity-40">
          Verrouiller l&apos;inventaire
        </button>
        {reason && <p className="text-center text-xs text-ink-2">{reason}</p>}
      </div>
    );
  }
  return (
    <div className="space-y-2 rounded-2xl border border-[var(--critical)] p-3">
      <p className="text-sm">Une fois verrouillé, l&apos;inventaire ne pourra plus être modifié. On verrouille ?</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setConfirm(false)} className="min-h-12 rounded-xl border border-line font-semibold">Annuler</button>
        <button type="button" disabled={pending} onClick={() => start(async () => { const r = await lockInventory(sessionId); if (!r.ok) { setError(r.error); setConfirm(false); } })}
          className="min-h-12 rounded-xl bg-[var(--critical)] font-semibold text-white">{pending ? "…" : "Verrouiller"}</button>
      </div>
      {error && <p className="text-sm text-[var(--critical)]">{error}</p>}
    </div>
  );
}
