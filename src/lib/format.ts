import type { StockUnit } from "./domain";

const qty = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const fmtQty = (n: number, unit: StockUnit) => `${qty.format(n)} ${unit === "kg" ? "kg" : n > 1 ? "unités" : "unité"}`;
export const fmtEur = (n: number) => eur.format(n);
export const fmtDate = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "medium", timeStyle: "short" });
export const FILL_LABEL: Record<number, string> = { 0: "0", 0.1: "10 %", 0.25: "25 %", 0.5: "50 %", 0.75: "75 %", 1: "100 %" };
