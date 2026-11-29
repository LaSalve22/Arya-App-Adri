// Client Supabase (navigateur). Actif seulement si l'adresse et la clé publique du projet sont configurées :
// sans elles, l'appli fonctionne comme avant (pas de connexion, projets enregistrés dans le navigateur).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_SUPABASE = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CLE_ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseActif = !!(URL_SUPABASE && CLE_ANON);

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!supabaseActif) return null;
  client ??= createClient(URL_SUPABASE!, CLE_ANON!, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: "madrimmo.session" },
  });
  return client;
}
