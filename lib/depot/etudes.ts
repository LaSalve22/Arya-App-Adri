// Études de marché enregistrées : base Supabase partagée (table « etudes ») si elle est configurée, sinon ce navigateur.
import { supabase } from "../supabase";
import type { Etude } from "../etude/construire";
import type { Perimetre } from "../etude/perimetre";
import { dansPolygone, polygoneValide } from "../etude/perimetre";

export interface EtudeEnregistree {
  id: string;
  titre: string;
  perimetre: Perimetre;
  /** Chiffres à la date de l'étude (instantané). */
  donnees: Etude;
  synthese: string;
  notes: string;
  prive?: boolean;
  creePar: string | null;
  creeLe: string;
  majLe: string;
}

interface Ligne {
  id: string; titre: string; perimetre: Perimetre; donnees: Etude; synthese: string | null; notes: string | null;
  prive?: boolean; cree_par: string | null; cree_le: string; maj_le: string;
}
const depuisLigne = (l: Ligne): EtudeEnregistree => ({
  id: l.id, titre: l.titre, perimetre: l.perimetre, donnees: l.donnees, synthese: l.synthese ?? "", notes: l.notes ?? "",
  ...(l.prive !== undefined ? { prive: l.prive } : {}), creePar: l.cree_par, creeLe: l.cree_le, majLe: l.maj_le,
});

const CLE = "madrimmo.etudes.v1";
const locales = (): EtudeEnregistree[] => { try { return JSON.parse(localStorage.getItem(CLE) ?? "[]"); } catch { return []; } };
const ecrireLocales = (l: EtudeEnregistree[]) => {
  try { localStorage.setItem(CLE, JSON.stringify(l)); }
  catch { throw new Error("Stockage du navigateur plein : supprime d'anciennes études ou utilise la base partagée."); }
};
const estUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const tableAbsente = (m: string) => /relation|does not exist|schema cache/i.test(m)
  ? new Error("La base n'a pas encore la table des études : lance le script SQL « 04-etudes.sql » dans Supabase.")
  : new Error(m);

/** Liste légère (sans les chiffres) : titre, périmètre, dates. */
export async function listerEtudes(): Promise<Omit<EtudeEnregistree, "donnees">[]> {
  const sb = supabase();
  if (!sb) return locales().map(({ donnees: _d, ...e }) => e).sort((a, b) => b.majLe.localeCompare(a.majLe));
  const { data, error } = await sb.from("etudes").select("id, titre, perimetre, synthese, notes, prive, cree_par, cree_le, maj_le").order("maj_le", { ascending: false });
  if (error) throw tableAbsente(error.message);
  return (data as Ligne[]).map((l) => { const { donnees: _d, ...e } = depuisLigne({ ...l, donnees: null as unknown as Etude }); return e; });
}

export async function lireEtude(id: string): Promise<EtudeEnregistree | null> {
  const sb = supabase();
  if (!sb) return locales().find((e) => e.id === id) ?? null;
  if (!estUuid(id)) return null;
  const { data, error } = await sb.from("etudes").select("*").eq("id", id).maybeSingle();
  if (error) throw tableAbsente(error.message);
  return data ? depuisLigne(data as Ligne) : null;
}

export async function enregistrerEtude(e: Omit<EtudeEnregistree, "id" | "creeLe" | "majLe" | "creePar"> & { id?: string }): Promise<EtudeEnregistree> {
  const sb = supabase();
  const maintenant = new Date().toISOString();
  if (!sb) {
    const l = locales();
    const ancien = e.id ? l.find((x) => x.id === e.id) : undefined;
    const r: EtudeEnregistree = { ...e, id: ancien?.id ?? Math.random().toString(36).slice(2, 10), creePar: null, creeLe: ancien?.creeLe ?? maintenant, majLe: maintenant };
    ecrireLocales([r, ...l.filter((x) => x.id !== r.id)]);
    return r;
  }
  const ligne = {
    ...(e.id && estUuid(e.id) ? { id: e.id } : {}),
    titre: e.titre, perimetre: e.perimetre, donnees: e.donnees, synthese: e.synthese, notes: e.notes,
    ...(e.prive !== undefined ? { prive: e.prive } : {}),
  };
  const { data, error } = await sb.from("etudes").upsert(ligne).select("*").single();
  if (error) throw tableAbsente(error.message);
  return depuisLigne(data as Ligne);
}

export async function supprimerEtude(id: string): Promise<void> {
  const sb = supabase();
  if (!sb) return ecrireLocales(locales().filter((e) => e.id !== id));
  const { error } = await sb.from("etudes").delete().eq("id", id);
  if (error) throw tableAbsente(error.message);
}

/** Une étude couvre-t-elle ce bien ? Commune du bien dans l'étude et, pour un quartier dessiné, point à l'intérieur. */
export function etudeCouvre(p: Perimetre, bien: { codeInsee: string | null; lon: number; lat: number }): boolean {
  if (!bien.codeInsee || !p.communes.some((c) => c.code === bien.codeInsee)) return false;
  return polygoneValide(p.polygone) ? dansPolygone(bien.lon, bien.lat, p.polygone) : true;
}
