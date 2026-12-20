import type { CaptureType } from "../domain";

/**
 * Which model reads which photo, in order of attempt. Pure: reads only the env object it is given.
 * - Stock photos (shelf, open bag, scale): Gemini Flash first, Mistral as fallback.
 * - Delivery notes: Mistral first, Gemini as fallback.
 * Mistral default is Large: on a test shelf (3 full T65 bags + 1 open at half) it found the open bag 3/3 in 6-9 s,
 * Medium 0/3 and Small 2/3 in under 2 s. Processing runs in the background, so accuracy wins over speed.
 * A provider without its API key is skipped. With Mistral alone, its fallback is a second Mistral model.
 */
export type Provider = "google" | "mistral";
export type Route = { provider: Provider; model: string };

type Env = Record<string, string | undefined>;

export function routesFor(type: CaptureType, env: Env): Route[] {
  const gemini: Route | null = env.GOOGLE_GENERATIVE_AI_API_KEY
    ? { provider: "google", model: env.GEMINI_MODEL || "gemini-2.5-flash" } : null;
  const mistral: Route | null = env.MISTRAL_API_KEY
    ? { provider: "mistral", model: env.MISTRAL_VISION_MODEL || "mistral-large-latest" } : null;
  const mistralBackup: Route | null = env.MISTRAL_API_KEY
    ? { provider: "mistral", model: env.MISTRAL_FALLBACK_MODEL || "mistral-small-latest" } : null;

  const ordered = type === "delivery_note" ? [mistral, gemini] : [gemini, mistral];
  const routes = ordered.filter((r): r is Route => r !== null);
  if (routes.length === 0) throw new Error("Aucune clé IA : définir MISTRAL_API_KEY (et GOOGLE_GENERATIVE_AI_API_KEY pour Gemini).");
  if (routes.length === 1 && mistralBackup && mistralBackup.model !== routes[0].model) routes.push(mistralBackup);
  return routes;
}
