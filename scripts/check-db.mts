/**
 * Smoke check of the linked Supabase project: seed loaded, bucket private, tables closed to the public key.
 * npm run db:check  (reads .env.local; SUPABASE_PUBLISHABLE_KEY optional for the RLS check)
 */
import { createClient } from "@supabase/supabase-js";
import ws from "ws";

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis dans .env.local.");
const client = (k: string) => createClient(url, k, { auth: { persistSession: false }, realtime: { transport: ws as never } });
const s = client(key);

const bakeries = await s.from("bakeries").select("slug, name");
const products = await s.from("products").select("category");
const byCategory: Record<string, number> = {};
(products.data ?? []).forEach((r) => (byCategory[r.category] = (byCategory[r.category] ?? 0) + 1));
const bucket = await s.storage.getBucket("captures");

let publicKeySees: string | number = "non testé (SUPABASE_PUBLISHABLE_KEY absent)";
if (process.env.SUPABASE_PUBLISHABLE_KEY) {
  const r = await client(process.env.SUPABASE_PUBLISHABLE_KEY).from("products").select("id");
  publicKeySees = r.error ? `refusé (${r.error.message})` : r.data.length;
}

console.log({
  bakeries: bakeries.error?.message ?? bakeries.data,
  products: products.error?.message ?? products.data?.length,
  byCategory,
  bucket: bucket.data ? { public: bucket.data.public, file_size_limit: bucket.data.file_size_limit, mimes: bucket.data.allowed_mime_types } : bucket.error?.message,
  publicKeySees,
});
