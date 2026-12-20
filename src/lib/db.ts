import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import ws from "ws";
import type { WebSocketLikeConstructor } from "@supabase/realtime-js";

/**
 * Supabase, server side only (same pattern as hyrox-coach): service role key, RLS on with no policy,
 * so the anon and authenticated roles see nothing. Tables and storage arrive in step 2.
 */
let client: SupabaseClient | undefined;
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.");
    // Node < 22 (this Mac) has no native WebSocket; supabase-js needs one even though realtime is unused.
    client = createClient(url, key, { auth: { persistSession: false }, realtime: { transport: ws as unknown as WebSocketLikeConstructor } });
  }
  return client;
}

/** Throws on a Supabase error, returns the data otherwise. */
export async function must<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`Supabase: ${error.message}`);
  return data as T;
}
