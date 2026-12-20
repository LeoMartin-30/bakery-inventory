import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createMistral } from "@ai-sdk/mistral";
import { generateText, Output, type LanguageModel } from "ai";
import type { CaptureType } from "../domain";
import { systemPrompt, type CatalogueEntry } from "./prompts";
import { routesFor, type Route } from "./routing";
import { DeliveryNoteAnalysis, StockAnalysis } from "./schemas";

/**
 * Reads one inventory photo with a vision model and returns the structured result.
 * Tries each route of routing.ts in order; any failure (HTTP error, timeout, output that does not fit the schema)
 * moves on to the next route with the same schema. The caller gets which provider and model answered, plus the
 * errors of the routes that failed, for inventory_captures.provider_used / model_used / error.
 */
export type AnalysisInput = {
  type: CaptureType;
  image: Uint8Array;
  mediaType: "image/webp" | "image/jpeg";
  catalogue: CatalogueEntry[];
};

export type AnalysisResult =
  | { kind: "stock"; output: StockAnalysis; route: Route; failures: string[] }
  | { kind: "delivery"; output: DeliveryNoteAnalysis; route: Route; failures: string[] };

export type Deps = {
  env?: Record<string, string | undefined>;
  /** Builds the SDK model for a route. Swapped for mock models in tests. */
  model?: (route: Route) => LanguageModel;
  timeoutMs?: number;
};

export class AnalysisFailed extends Error {
  constructor(public failures: string[]) {
    super(`Aucun modèle n'a pu lire la photo : ${failures.join(" | ")}`);
  }
}

function sdkModel(route: Route, env: Record<string, string | undefined>): LanguageModel {
  return route.provider === "google"
    ? createGoogleGenerativeAI({ apiKey: env.GOOGLE_GENERATIVE_AI_API_KEY })(route.model)
    : createMistral({ apiKey: env.MISTRAL_API_KEY })(route.model);
}

const USER_TEXT: Record<CaptureType, string> = {
  shelf_photo: "Inventorie les produits visibles sur cette photo.",
  open_bag: "Estime le contenu de ce contenant entamé.",
  scale_reading: "Lis le produit et le poids affiché par la balance.",
  delivery_note: "Extrais les lignes livrées de ce bon de livraison.",
};

export async function analyzeImage(input: AnalysisInput, deps: Deps = {}): Promise<AnalysisResult> {
  const env = deps.env ?? process.env;
  const build = deps.model ?? ((r: Route) => sdkModel(r, env));
  const timeout = deps.timeoutMs ?? Number(env.AI_TIMEOUT_MS || 35_000);
  const delivery = input.type === "delivery_note";
  const failures: string[] = [];

  for (const route of routesFor(input.type, env)) {
    try {
      const common = {
        model: build(route),
        system: systemPrompt(input.type, input.catalogue),
        messages: [{
          role: "user" as const,
          content: [
            { type: "text" as const, text: USER_TEXT[input.type] },
            { type: "file" as const, mediaType: input.mediaType, data: input.image },
          ],
        }],
        temperature: 0,
        // The fallback route is the retry: one attempt per route keeps the total under the function's time limit.
        maxRetries: 0,
        timeout,
      };
      if (delivery) {
        const { output } = await generateText({ ...common, output: Output.object({ schema: DeliveryNoteAnalysis }) });
        return { kind: "delivery", output, route, failures };
      }
      const { output } = await generateText({ ...common, output: Output.object({ schema: StockAnalysis }) });
      return { kind: "stock", output, route, failures };
    } catch (e) {
      failures.push(`${route.provider}:${route.model} → ${e instanceof Error ? e.message.slice(0, 200) : String(e)}`);
    }
  }
  throw new AnalysisFailed(failures);
}
