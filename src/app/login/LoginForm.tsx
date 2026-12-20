"use client";
import { use, useActionState, useState } from "react";
import { login } from "./actions";

export function LoginForm({ searchParams, askEmail }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>; askEmail: boolean;
}) {
  const { next } = use(searchParams);
  const target = typeof next === "string" ? next : "/";
  const [error, action, pending] = useActionState(login, null);
  // Controlled: React resets uncontrolled fields after a form action, so a wrong password would also wipe the email.
  const [email, setEmail] = useState("");
  const field = "w-full rounded-xl border border-line bg-bg px-3 py-3 text-base outline-none focus:border-[var(--brand)]";
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="next" value={target} />
      {askEmail && <input name="email" type="email" autoComplete="username" placeholder="Email" required className={field} value={email} onChange={(e) => setEmail(e.target.value)} />}
      <input name="password" type="password" autoComplete="current-password" placeholder="Mot de passe" required className={field} />
      <button disabled={pending} className="w-full rounded-xl bg-[var(--brand)] py-3 text-base font-semibold text-white disabled:opacity-50">
        {pending ? "Connexion…" : "Se connecter"}
      </button>
      {error && <p className="text-sm text-[var(--critical)]">{error}</p>}
    </form>
  );
}
