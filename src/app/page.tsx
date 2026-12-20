import { Card, PageBanner } from "@/components/ui";
import { logout } from "./login/actions";

/** Placeholder until step 2 (tables) and step 5 (inventory list). */
export default function Home() {
  return (
    <div className="space-y-4">
      <PageBanner tone="inventory" eyebrow="Fournil" title="Inventaires" subtitle="Aucun inventaire pour l'instant."
        right={<form action={logout}><button className="rounded-xl bg-white/15 px-3 py-2 text-sm font-medium">Déconnexion</button></form>} />
      <Card>
        <p className="text-sm text-ink-2">La base de données et la capture photo arrivent aux étapes suivantes.</p>
      </Card>
    </div>
  );
}
