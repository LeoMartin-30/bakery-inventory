import ExcelJS from "exceljs";
import { currentBakeryId } from "@/lib/bakery";
import { buildExport, toCsv } from "@/lib/export";
import { getSession, listCaptures, listLines, listProducts } from "@/lib/inventory";

/** GET ?format=xlsx|csv — only for a locked inventory: an export is a snapshot that will not move. */
export async function GET(req: Request, ctx: RouteContext<"/api/inventories/[id]/export">) {
  const { id } = await ctx.params;
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const bakery = await currentBakeryId();
  const session = await getSession(bakery, id);
  if (!session) return new Response("Inventaire introuvable.", { status: 404 });
  if (session.status !== "locked") return new Response("Verrouille l'inventaire avant de l'exporter.", { status: 409 });

  const [products, lines, captures] = await Promise.all([listProducts(bakery, false), listLines(bakery, id), listCaptures(bakery, id)]);
  const rows = buildExport(products, lines, captures, new URL(req.url).origin);
  const day = (session.locked_at ?? session.started_at).slice(0, 10);
  const slug = session.label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  const name = `inventaire-${day}${slug ? `-${slug}` : ""}`;

  if (format === "csv") {
    return new Response(toCsv(rows, products, lines), { headers: {
      "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Fournil";
  const qtyFmt = "#,##0.###", euroFmt = '#,##0.00 "€"';
  const header = (ws: ExcelJS.Worksheet) => { ws.getRow(1).font = { bold: true }; ws.views = [{ state: "frozen", ySplit: 1 }]; };

  const s = wb.addWorksheet("Synthese_Valorisee");
  s.columns = [
    { header: "SKU", key: "sku", width: 16 }, { header: "Produit", key: "product", width: 48 }, { header: "Catégorie", key: "category", width: 20 },
    { header: "Quantité validée", key: "qty", width: 16, style: { numFmt: qtyFmt } }, { header: "Unité", key: "unit", width: 8 },
    { header: "Prix unitaire HT", key: "unitPrice", width: 16, style: { numFmt: euroFmt } }, { header: "Valeur totale HT", key: "value", width: 16, style: { numFmt: euroFmt } },
  ];
  rows.summary.forEach((r) => s.addRow(r));
  const total = s.addRow({ product: "Total", value: rows.totalValue });
  total.font = { bold: true };
  header(s);

  const a = wb.addWorksheet("Alertes_Reassort");
  a.columns = [
    { header: "SKU", key: "sku", width: 16 }, { header: "Produit", key: "product", width: 48 }, { header: "Catégorie", key: "category", width: 20 },
    { header: "Stock compté", key: "qty", width: 14, style: { numFmt: qtyFmt } }, { header: "Seuil d'alerte", key: "threshold", width: 14, style: { numFmt: qtyFmt } },
    { header: "Unité", key: "unit", width: 8 }, { header: "Compté dans cet inventaire", key: "counted", width: 26 },
  ];
  rows.alerts.forEach((r) => a.addRow({ ...r, counted: r.counted ? "oui" : "non (absent des photos)" }));
  header(a);

  const au = wb.addWorksheet("Audit_Photos");
  au.columns = [
    { header: "Ligne", key: "n", width: 7 }, { header: "Produit", key: "product", width: 44 },
    { header: "Estimation IA initiale", key: "aiQty", width: 20, style: { numFmt: qtyFmt } }, { header: "Valeur validée", key: "validatedQty", width: 15, style: { numFmt: qtyFmt } },
    { header: "Unité", key: "unit", width: 8 }, { header: "Confiance", key: "confidence", width: 16 }, { header: "Ajusté à la main", key: "adjusted", width: 16 },
    { header: "Photo", key: "photo", width: 22 }, { header: "Prise le", key: "takenAt", width: 20 }, { header: "Ce que l'IA a vu", key: "reasoning", width: 60 },
  ];
  rows.audit.forEach((r) => au.addRow({
    ...r, adjusted: r.adjusted ? "oui" : "non",
    photo: r.photoUrl ? { text: "Voir la photo", hyperlink: r.photoUrl } : "",
    takenAt: r.takenAt ? new Date(r.takenAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }) : "",
  }));
  au.getColumn("photo").font = { color: { argb: "FF1D4ED8" }, underline: true };
  header(au);

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"` } });
}
