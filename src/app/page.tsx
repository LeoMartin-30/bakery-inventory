import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Card, PageBanner, SectionTitle } from "@/components/ui";
import { currentBakeryId } from "@/lib/bakery";
import { fmtDate } from "@/lib/format";
import { listSessions } from "@/lib/inventory";
import { createInventory } from "./inventaires/actions";
import { logout } from "./login/actions";

export default function Home() {
  return (
    <div className="space-y-4">
      <PageBanner tone="inventory" eyebrow="Fournil" title="Inventaires" subtitle="Photos du stock, validation au pouce, export comptable."
        right={<form action={logout}><button className="rounded-xl bg-white/15 px-3 py-2 text-sm font-medium">Déconnexion</button></form>} />
      <Card>
        <form action={createInventory} className="space-y-2">
          <label className="block text-sm font-semibold" htmlFor="label">Nouvel inventaire</label>
          <input id="label" name="label" placeholder="ex : Fin de mois, chambre froide" maxLength={80}
            className="min-h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-[var(--brand)]" />
          <button className="min-h-14 w-full rounded-2xl bg-[var(--brand)] text-base font-bold text-white">Commencer</button>
        </form>
      </Card>
      <Suspense fallback={<p className="text-ink-2">Chargement…</p>}>
        <SessionList />
      </Suspense>
    </div>
  );
}

async function SessionList() {
  await connection();
  const sessions = await listSessions(await currentBakeryId());
  return (
    <section className="space-y-2">
      <SectionTitle>Historique</SectionTitle>
      {!sessions.length && <p className="text-sm text-ink-2">Aucun inventaire pour l&apos;instant.</p>}
      <ul className="space-y-2">
        {sessions.map((s) => (
          <li key={s.id}>
            <Link href={`/inventaires/${s.id}`} className="flex min-h-16 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{s.label || "Inventaire"}</span>
                <span className="block text-xs text-ink-2">Commencé le {fmtDate(s.started_at)}</span>
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === "locked" ? "bg-bg text-ink-2" : "bg-[var(--warning-soft)]"}`}>
                {s.status === "locked" ? "Verrouillé" : "En cours"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
