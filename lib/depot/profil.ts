// Profil du membre connecté (prénom, coordonnées, préférences d'analyse) et fiche de la société, commune aux membres.
// Base Supabase si elle est configurée (tables « membres » et « societe »), sinon ce navigateur.
import { supabase } from "../supabase";
import { completerProfilFinancier, type ProfilFinancier } from "../bilan/dossierBancaire";

export type FormatPdfPrefere = "portrait" | "paysage";

export interface Preferences {
  /** Marge cible sur le chiffre d'affaires (0,15 = 15 %). */
  margeCible?: number;
  /** Frais de notaire en % du prix (0,045 = 4,5 %). */
  tauxNotaire?: number;
  formatPdf?: FormatPdfPrefere;
  /** Marge annualisée visée (vélocité du cash), 0,3 = 30 %/an. */
  velociteCible?: number;
  /** Profil emprunteur (revenus, épargne, crédits) pour les dossiers bancaires. Reste dans le compte, jamais dans le code. */
  financier?: Partial<ProfilFinancier>;
}

export interface Profil {
  email: string;
  nom: string;
  telephone: string;
  emailContact: string;
  preferences: Preferences;
}

export interface Societe {
  raisonSociale: string;
  forme: string;
  capital: string;
  siege: string;
  siret: string;
  rcs: string;
  telephone: string;
  email: string;
  site: string;
}

export const SOCIETE_VIDE: Societe = { raisonSociale: "", forme: "", capital: "", siege: "", siret: "", rcs: "", telephone: "", email: "", site: "" };

const CLE_PROFIL = "madrimmo.profil";
const CLE_SOCIETE = "madrimmo.societe";
const lireLocal = <T,>(cle: string): Partial<T> => {
  try { return JSON.parse(localStorage.getItem(cle) ?? "{}"); } catch { return {}; }
};

/** Message clair quand les colonnes ou tables du profil n'ont pas encore été créées dans Supabase. */
function erreurSql(m: string) {
  return /column|relation|does not exist|schema cache/i.test(m)
    ? new Error("La base n'est pas encore prête pour le profil : lance le script SQL « profil » dans Supabase (voir supabase/schema.sql).")
    : new Error(m);
}

interface LigneMembre { email: string; nom: string; telephone?: string | null; email_contact?: string | null; preferences?: Preferences | null }
const depuisLigne = (l: LigneMembre): Profil => ({
  email: l.email, nom: l.nom ?? "", telephone: l.telephone ?? "", emailContact: l.email_contact ?? "", preferences: l.preferences ?? {},
});

export async function lireProfil(): Promise<Profil | null> {
  const sb = supabase();
  if (!sb) {
    const p = lireLocal<Profil>(CLE_PROFIL);
    return { email: "", nom: p.nom ?? "", telephone: p.telephone ?? "", emailContact: p.emailContact ?? "", preferences: p.preferences ?? {} };
  }
  const { data: s } = await sb.auth.getSession();
  const email = s.session?.user.email;
  if (!email) return null;
  const { data, error } = await sb.from("membres").select("*").ilike("email", email).maybeSingle();
  if (error) throw erreurSql(error.message);
  return data ? depuisLigne(data as LigneMembre) : null;
}

export async function enregistrerProfil(p: Profil): Promise<void> {
  const sb = supabase();
  if (!sb) { localStorage.setItem(CLE_PROFIL, JSON.stringify(p)); return; }
  const { error } = await sb.from("membres")
    .update({ nom: p.nom.trim(), telephone: p.telephone.trim() || null, email_contact: p.emailContact.trim() || null, preferences: p.preferences })
    .ilike("email", p.email);
  if (error) throw erreurSql(error.message);
}

export async function lireSociete(): Promise<Societe> {
  const sb = supabase();
  if (!sb) return { ...SOCIETE_VIDE, ...lireLocal<Societe>(CLE_SOCIETE) };
  const { data, error } = await sb.from("societe").select("donnees").eq("id", 1).maybeSingle();
  if (error) throw erreurSql(error.message);
  return { ...SOCIETE_VIDE, ...((data?.donnees as Partial<Societe>) ?? {}) };
}

export async function enregistrerSociete(s: Societe): Promise<void> {
  const sb = supabase();
  if (!sb) { localStorage.setItem(CLE_SOCIETE, JSON.stringify(s)); return; }
  const { error } = await sb.from("societe").upsert({ id: 1, donnees: s, maj_le: new Date().toISOString() });
  if (error) throw erreurSql(error.message);
}

/** Bloc de signature des PDF : société, puis membre et ses coordonnées. */
export function signatureDuDossier(p: Profil | null, s: Societe | null): { societe?: string; lignes: string[] } {
  const societe = s?.raisonSociale ? [s.raisonSociale, s.forme].filter(Boolean).join(" · ") : undefined;
  const lignes: string[] = [];
  if (s?.siege) lignes.push(s.siege);
  if (s?.siret) lignes.push(`SIRET ${s.siret}`);
  const contact = [p?.nom, p?.telephone, p?.emailContact].filter(Boolean).join(" · ");
  if (contact) lignes.push(`Contact : ${contact}`);
  return { societe, lignes };
}

/** Préférences du membre connecté, sans faire échouer l'appelant si la base n'est pas prête. */
export async function preferencesCourantes(): Promise<Preferences> {
  try { return (await lireProfil())?.preferences ?? {}; } catch { return {}; }
}

/** Profil emprunteur du membre connecté, complété des valeurs vides. */
export async function profilFinancierCourant(): Promise<ProfilFinancier> {
  return completerProfilFinancier((await preferencesCourantes()).financier);
}
