// Accès aux projets suivis : base Supabase partagée si elle est configurée, sinon navigateur.
import { supabase } from "../supabase";
import { listerProjets, lireProjet, enregistrerProjet, supprimerProjet } from "../projets";
import type { TypeProjet } from "../pipeline";
import { depuisLigne, suivreProjet, versLigne, type LigneProjet, type ProjetSuivi } from "./conversion";

/** Un autre membre a modifié le projet depuis son ouverture. */
export class ConflitProjet extends Error {
  constructor(public majDistante: string) {
    super("Ce projet a été modifié par ailleurs depuis son ouverture.");
  }
}

export const depotPartage = () => !!supabase();

export async function listerSuivis(type?: TypeProjet): Promise<ProjetSuivi[]> {
  const sb = supabase();
  if (!sb) {
    const tous = listerProjets().map((p) => suivreProjet(p));
    return type ? tous.filter((p) => p.type === type) : tous;
  }
  let q = sb.from("projets").select("*").order("maj_le", { ascending: false });
  if (type) q = q.eq("type", type);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data as LigneProjet[]).map(depuisLigne);
}

export async function lireSuivi(id: string): Promise<ProjetSuivi | null> {
  const sb = supabase();
  if (!sb) {
    const p = lireProjet(id);
    return p ? suivreProjet(p) : null;
  }
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await sb.from("projets").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? depuisLigne(data as LigneProjet) : null;
}

/**
 * Enregistre un projet. `majAttendue` (date de mise à jour lue à l'ouverture) détecte une modification
 * faite entre-temps par un autre membre ; `forcer` écrase quand même.
 */
export async function enregistrerSuivi(p: ProjetSuivi, opts: { majAttendue?: string; forcer?: boolean; evenement?: string } = {}): Promise<ProjetSuivi> {
  const sb = supabase();
  if (!sb) {
    enregistrerProjet(p);
    return { ...p, majLe: new Date().toISOString() };
  }
  const ligne = versLigne(p);
  if (ligne.id && opts.majAttendue && !opts.forcer) {
    const { data } = await sb.from("projets").select("maj_le").eq("id", ligne.id).maybeSingle();
    if (data && new Date(data.maj_le).getTime() !== new Date(opts.majAttendue).getTime()) throw new ConflitProjet(data.maj_le);
  }
  const { data, error } = await sb.from("projets").upsert(ligne).select("*").single();
  if (error) throw new Error(error.message);
  const r = depuisLigne(data as LigneProjet);
  await journaliser(r.id, opts.evenement ?? (ligne.id ? "mise_a_jour" : "creation"), { etape: r.etape });
  return r;
}

export async function supprimerSuivi(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return supprimerProjet(id);
  const { error } = await sb.from("projets").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function journaliser(projetId: string, type: string, contenu: Record<string, unknown> = {}): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await sb.from("journal").insert({ projet_id: projetId, type, contenu });
}

/** Projets enregistrés dans ce navigateur (avant la base partagée), pour la reprise. */
export const projetsDuNavigateur = () => listerProjets();
