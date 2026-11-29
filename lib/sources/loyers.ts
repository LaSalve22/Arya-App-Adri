// Carte des loyers (ministère du Logement, data.gouv.fr) : loyer d'annonce charges comprises au m², par commune.
// Fichiers annuels : appartements (tous, T1-T2, T3 et plus) et maisons. On prend l'année la plus récente disponible.
import { getJSON, getTexteCacheDisque } from "./http";

import { LIBELLES_LOYER, type TypeLoyer } from "../etude/libelles";
export { LIBELLES_LOYER, type TypeLoyer };

export interface Loyer {
  /** Loyer prédit au m², charges comprises (€/m²/mois). */
  m2: number;
  bas: number | null;
  haut: number | null;
  /** « commune » : estimation propre à la commune ; sinon estimation à la maille (EPCI, zone) faute d'annonces. */
  maille: string | null;
  annonces: number | null;
  /** Année du jeu de données (chaque type peut venir d'une année différente). */
  annee?: number;
}

export interface LoyersCommune { annee: number; parType: Partial<Record<TypeLoyer, Loyer>> }

const nombre = (s: string | undefined) => {
  if (s == null) return null;
  const n = Number(s.trim().replace(/^"|"$/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** Lit un fichier de la carte des loyers (séparateur « ; », décimales « , ») et renvoie la ligne de la commune. */
export function loyerDansCsv(csv: string, code: string): Loyer | null {
  const lignes = csv.split(/\r?\n/).filter(Boolean);
  if (!lignes.length) return null;
  const sep = lignes[0].includes(";") ? ";" : ",";
  const entete = lignes[0].split(sep).map((x) => x.replace(/^"|"$/g, "").trim().toLowerCase());
  const col = (re: RegExp) => entete.findIndex((h) => re.test(h));
  const iCode = col(/^insee(_c)?$|code.?insee|insee_c/), iLoyer = col(/^loypredm2$/), iBas = col(/^lwr/), iHaut = col(/^upr/);
  const iMaille = col(/^typpred$/), iNb = col(/^nbobs_com$/);
  if (iCode < 0 || iLoyer < 0) return null;
  for (const l of lignes.slice(1)) {
    const c = l.split(sep);
    if (c[iCode]?.replace(/^"|"$/g, "").trim().padStart(5, "0") !== code) continue;
    const m2 = nombre(c[iLoyer]);
    if (m2 == null) return null;
    return {
      m2,
      bas: iBas >= 0 ? nombre(c[iBas]) : null,
      haut: iHaut >= 0 ? nombre(c[iHaut]) : null,
      maille: iMaille >= 0 ? c[iMaille]?.replace(/^"|"$/g, "").trim() || null : null,
      annonces: iNb >= 0 ? nombre(c[iNb]) : null,
    };
  }
  return null;
}

/** Fichier de la ressource selon son nom (pred-app-…, pred-app12-…, pred-app3-…, pred-mai-…). */
export function typeDeRessource(nom: string): TypeLoyer | null {
  const n = nom.toLowerCase();
  if (!n.endsWith(".csv") && !/csv/.test(n)) return null;
  if (/app12/.test(n)) return "appartementT1T2";
  if (/app3/.test(n)) return "appartementT3";
  if (/pred-app|appartement/.test(n)) return "appartement";
  if (/pred-mai|maison/.test(n)) return "maison";
  return null;
}

interface JeuDataGouv { resources: { title: string; url: string; format?: string }[] }

async function ressources(annee: number) {
  const slug = `carte-des-loyers-indicateurs-de-loyers-dannonce-par-commune-en-${annee}`;
  const d = await getJSON<JeuDataGouv>(`https://www.data.gouv.fr/api/1/datasets/${slug}/`, "Carte des loyers", 7 * 86400_000, 20_000);
  const r: Partial<Record<TypeLoyer, string>> = {};
  for (const x of d.resources) {
    const t = typeDeRessource(`${x.title} ${x.url.split("/").pop()}`);
    if (t && !r[t]) r[t] = x.url;
  }
  return r;
}

// Fichiers nationaux de plusieurs Mo : gardés en mémoire du serveur (Vercel n'a pas de disque persistant).
const fichiers = new Map<string, Promise<string | null>>();
function fichier(url: string, cle: string) {
  if (!fichiers.has(url)) {
    const telecharger = () => getTexteCacheDisque(url, cle, "Carte des loyers", 30 * 86400_000);
    // Une nouvelle tentative en cas de coupure réseau ; un échec n'est pas gardé en mémoire.
    fichiers.set(url, telecharger().catch(telecharger).catch(() => { fichiers.delete(url); return null; }));
  }
  return fichiers.get(url)!;
}

/** Jeux annuels du plus récent au plus ancien ; chaque type de logement prend l'année la plus récente où il est connu. */
export async function loyersCommune(code: string): Promise<LoyersCommune | null> {
  const an = new Date().getFullYear();
  const parType: LoyersCommune["parType"] = {};
  let annee = 0;
  for (const a of [an, an - 1, an - 2, an - 3]) {
    const r = await ressources(a).catch(() => ressources(a)).catch(() => null);
    if (!r) continue;
    const manquants = (Object.entries(r) as [TypeLoyer, string][]).filter(([t]) => !parType[t]);
    await Promise.all(
      manquants.map(async ([t, url]) => {
        const csv = await fichier(url, `loyers/${a}/${t}.csv`);
        const l = csv ? loyerDansCsv(csv, code) : null;
        if (l) { parType[t] = { ...l, annee: a }; annee = Math.max(annee, a); }
      }),
    );
    if (parType.appartement && parType.maison) break;
  }
  return Object.keys(parType).length ? { annee, parType } : null;
}
