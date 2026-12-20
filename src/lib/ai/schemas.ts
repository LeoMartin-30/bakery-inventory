import { z } from "zod";
import { CONFIDENCES } from "../domain";

/**
 * What the vision models must return. One schema per family of capture; the fallback provider gets the same one.
 * Products are matched by SKU (short, readable, easy to check against the catalogue), not by database id.
 */

export const FILL_LEVELS = ["1.0", "0.75", "0.5", "0.25", "0.1", "0"] as const;
export type FillLevel = (typeof FILL_LEVELS)[number];

export const StockItem = z.object({
  matched_sku: z.string().nullable().describe("SKU exact du catalogue, ou null si le produit n'y est pas"),
  detected_name: z.string().describe("Ce qui est lu ou vu sur l'emballage"),
  packaging_weight_kg: z.number().nullable().describe("Poids nominal lu sur l'emballage (ex: 25 pour un sac de 25 kg), sinon null"),
  full_units_count: z.number().int().min(0).describe("Nombre d'unités pleines, fermées"),
  open_unit_fill_level: z.enum(FILL_LEVELS).describe("Remplissage de l'unité entamée, \"0\" s'il n'y en a pas"),
  scale_measured_weight_kg: z.number().nullable().describe("Poids affiché par la balance en kg, uniquement si l'écran est lisible"),
  computed_total_kg: z.number().min(0).describe("Poids total estimé en kg"),
  confidence: z.enum(CONFIDENCES),
  reasoning_short: z.string().describe("Une phrase courte : ce qui est vu, pour l'audit"),
});
export type StockItem = z.infer<typeof StockItem>;

export const StockAnalysis = z.object({ items: z.array(StockItem) });
export type StockAnalysis = z.infer<typeof StockAnalysis>;

export const DeliveryLine = z.object({
  supplier_label: z.string().describe("Désignation telle qu'écrite sur le BL"),
  matched_sku: z.string().nullable().describe("SKU exact du catalogue si c'est clairement le même produit, sinon null"),
  quantity: z.number().min(0).describe("Quantité livrée, dans l'unité du BL"),
  quantity_unit: z.string().describe("Unité du BL telle qu'écrite : sac, carton, kg, colis, pièce..."),
  weight_kg: z.number().nullable().describe("Poids total livré en kg s'il est écrit ou déductible, sinon null"),
  unit_price_ht: z.number().nullable().describe("Prix unitaire HT en euros s'il est écrit, sinon null"),
  lot_number: z.string().nullable(),
  best_before: z.string().nullable().describe("DLC ou DDM au format AAAA-MM-JJ si lisible, sinon null"),
  confidence: z.enum(CONFIDENCES),
});
export type DeliveryLine = z.infer<typeof DeliveryLine>;

export const DeliveryNoteAnalysis = z.object({
  supplier_name: z.string().nullable(),
  delivery_date: z.string().nullable().describe("AAAA-MM-JJ si lisible"),
  document_number: z.string().nullable(),
  lines: z.array(DeliveryLine),
});
export type DeliveryNoteAnalysis = z.infer<typeof DeliveryNoteAnalysis>;
