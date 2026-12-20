import type { CaptureType, StockUnit, UnitType } from "../domain";

/** The catalogue as the model sees it: what it needs to recognise and weigh a product, nothing else. */
export type CatalogueEntry = {
  sku: string;
  name: string;
  unit_type: UnitType;
  stock_unit: StockUnit;
  nominal_weight_kg: number | null;
};

export function catalogueBlock(catalogue: CatalogueEntry[]): string {
  const rows = catalogue.map((p) =>
    `${p.sku} | ${p.name} | ${p.unit_type} | ${p.nominal_weight_kg === null ? "-" : `${p.nominal_weight_kg} kg`} | compté en ${p.stock_unit === "kg" ? "kg" : "unités"}`);
  return ["CATALOGUE (SKU | produit | contenant | poids nominal | unité de stock) :", ...rows].join("\n");
}

const COMMON = `Tu aides un boulanger à faire l'inventaire de ses matières premières à partir de photos prises au téléphone, dans un fournil, une réserve ou une chambre froide.
Règles :
- Ne compte que ce que tu vois. Ne suppose pas de stock caché derrière ou dessous.
- matched_sku : recopie exactement un SKU du catalogue, ou null si le produit n'y est pas ou si tu hésites entre deux.
- Méthode : repère d'abord chaque contenant un par un (de gauche à droite, de haut en bas), puis regroupe par produit. Un même produit fait une seule ligne.
- confidence : "high" si l'étiquette et le compte sont nets, "medium" si un des deux est incertain, "low" si la photo est floue, masquée ou si tu devines.
- reasoning_short : une phrase, en français, qui dit ce que tu vois (ex : "3 sacs T65 fermés + 1 sac ouvert à moitié").`;

const STOCK = `${COMMON}
- full_units_count : unités pleines et fermées. Un contenant ouvert, entamé, affaissé ou visiblement pas plein n'est PAS une unité pleine : c'est l'unité entamée.
- Chaque ligne a au plus une unité entamée. S'il y a deux contenants entamés du même produit, fais deux lignes.
- open_unit_fill_level : pour l'unité entamée, choisis le cran le plus proche parmi 1.0, 0.75, 0.5, 0.25, 0.1. "0" s'il n'y a pas d'unité entamée. Ne donne jamais de poids libre pour un contenant entamé.
- packaging_weight_kg : le poids nominal lu sur l'emballage (ex : "25 kg" sur un sac de farine), sinon null.
- computed_total_kg = (full_units_count + remplissage) × poids nominal. Si le poids nominal est inconnu, mets ta meilleure estimation et confidence "low".
- scale_measured_weight_kg : null, sauf si l'afficheur d'une balance est lisible.`;

const SCALE = `${STOCK}
Cette photo montre une balance d'atelier avec un produit posé dessus.
- Lis les chiffres de l'afficheur LCD et convertis en kg (ex : "2.350" sur une balance en kg = 2.35 ; "850 g" = 0.85).
- scale_measured_weight_kg = ce poids ; computed_total_kg = ce même poids ; full_units_count = 0 ; open_unit_fill_level = "0".
- Si l'afficheur est illisible, scale_measured_weight_kg = null et confidence "low".`;

const OPEN_BAG = `${STOCK}
Cette photo montre surtout un contenant entamé (sac, seau, carton ouvert). Lis la capacité nominale imprimée puis classe le remplissage visible dans un des crans.`;

const DELIVERY = `Tu lis un bon de livraison ou une facture fournisseur papier d'une boulangerie française.
Règles :
- Une ligne par article livré. Ignore les totaux, la TVA, les frais de port et les consignes.
- supplier_label : la désignation telle qu'écrite. quantity et quantity_unit : tels qu'écrits.
- weight_kg : le poids total livré en kg s'il est écrit ou se déduit sans doute (ex : 4 sacs de 25 kg = 100).
- unit_price_ht : le prix unitaire hors taxes en euros s'il est écrit, sinon null. Les nombres français utilisent la virgule décimale.
- lot_number et best_before (AAAA-MM-JJ) : seulement s'ils sont lisibles.
- matched_sku : un SKU exact du catalogue si c'est clairement le même produit (même nature, même conditionnement), sinon null.
- confidence par ligne : "low" si un chiffre est douteux.`;

const BY_TYPE: Record<CaptureType, string> = {
  shelf_photo: `${STOCK}\nCette photo montre une étagère ou une zone de stockage : compte chaque produit visible.`,
  open_bag: OPEN_BAG,
  scale_reading: SCALE,
  delivery_note: DELIVERY,
};

export function systemPrompt(type: CaptureType, catalogue: CatalogueEntry[]): string {
  return `${BY_TYPE[type]}\n\n${catalogueBlock(catalogue)}`;
}
