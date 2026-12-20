/**
 * Login gate, same design as hyrox-coach: one account per deployment (APP_EMAIL + APP_PASSWORD).
 * The cookie holds HMAC(secret, email): changing APP_PASSWORD or AUTH_SECRET logs every device out.
 * Multi-bakery later: swap this for Supabase Auth + a bakery membership table; the rest of the app
 * only asks "which bakery is this request for" (src/lib/bakery.ts, step 2).
 */
export const AUTH_COOKIE = "fournil_auth";

export const authConfig = () => ({
  email: (process.env.APP_EMAIL ?? "").trim().toLowerCase(),
  password: process.env.APP_PASSWORD ?? "",
  secret: process.env.AUTH_SECRET || process.env.APP_PASSWORD || "",
});

/** No password: the app is open (dev only, the proxy refuses in production). */
export const authEnabled = () => Boolean(authConfig().secret);

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The session cookie value for the one allowed account. */
export async function sessionToken(): Promise<string> {
  const { secret, email } = authConfig();
  return hmac(secret, `fournil-v1|${email}`);
}

/** Compare two strings by their HMACs, so length and content leak nothing. */
export async function sameSecret(a: string, b: string): Promise<boolean> {
  const k = authConfig().secret || "x";
  return safeEqual(await hmac(k, a), await hmac(k, b));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export const sessionCookie = (value: string) => ({
  name: AUTH_COOKIE, value, httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 180,
});

/** Only same-site paths after login. */
export const safeNext = (next: unknown) => (typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/");
