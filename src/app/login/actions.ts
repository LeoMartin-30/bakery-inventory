"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AUTH_COOKIE, authConfig, safeNext, sameSecret, sessionCookie, sessionToken } from "@/lib/auth";

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const { email, password } = authConfig();
  if (!password) return "APP_PASSWORD n'est pas configuré.";
  const givenEmail = String(form.get("email") ?? "").trim().toLowerCase();
  const givenPassword = String(form.get("password") ?? "");
  const emailOk = !email || (await sameSecret(givenEmail, email));
  const passwordOk = await sameSecret(givenPassword, password);
  if (!emailOk || !passwordOk) return "Email ou mot de passe incorrect.";
  (await cookies()).set(sessionCookie(await sessionToken()));
  redirect(safeNext(form.get("next")));
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect("/login");
}
