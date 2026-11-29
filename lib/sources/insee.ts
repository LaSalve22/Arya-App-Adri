// INSEE (API Mélodi, ouverte sans clé) : population historique, logements (recensement) et revenus (Filosofi) par commune.
import { getJSON } from "./http";

const BASE = "https://api.insee.fr/melodi/data";
const TTL = 30 * 86400_000;

interface Obs { dimensions: Record<string, string>; measures: { OBS_VALUE_NIVEAU?: { value?: number } } }
interface ReponseMelodi { observations?: Obs[] }

async function observations(jeu: string, filtres: string): Promise<Obs[]> {
  const d = await getJSON<ReponseMelodi>(`${BASE}/${jeu}?${filtres}&maxResult=1000`, "INSEE", TTL, 25_000);
  return d.observations ?? [];
}
const valeur = (o: Obs) => o.measures.OBS_VALUE_NIVEAU?.value;
const total = (o: Obs, cles: string[]) => cles.every((k) => (o.dimensions[k] ?? "_T") === "_T");

export interface PopulationHistorique { annee: number; population: number }

/** Population municipale par recensement (1968 → dernier). */
export function lirePopulation(obs: Obs[]): PopulationHistorique[] {
  const m = new Map<number, number>();
  for (const o of obs) {
    const v = valeur(o), a = Number(o.dimensions.TIME_PERIOD);
    // PMUN (population municipale) de préférence, sinon population sans doubles comptes (PSDC) des anciens recensements
    if (v == null || !a) continue;
    const mesure = o.dimensions.POPREF_MEASURE;
    if (mesure === "PMUN" || !m.has(a)) m.set(a, v);
  }
  return [...m.entries()].sort(([a], [b]) => a - b).map(([annee, population]) => ({ annee, population: Math.round(population) }));
}

export async function populationHistorique(code: string) {
  return lirePopulation(await observations("DS_POPULATIONS_HISTORIQUES", `GEO=COM-${code}`));
}

export interface Logements {
  annee: number;
  total: number;
  principales: number;
  secondaires: number;
  vacants: number;
  maisons: number;
  appartements: number;
  proprietaires: number;
  locataires: number;
  /** Locataires HLM (sous-ensemble des locataires). */
  hlm: number;
  /** Même indicateurs au recensement précédent (évolution). */
  precedent?: { annee: number; total: number; vacants: number };
}

/** Lit le recensement des logements (DS_RP_LOGEMENT_PRINC) : dernière année, et la précédente pour l'évolution. */
export function lireLogements(obs: Obs[]): Logements | null {
  const parAnnee = new Map<number, Obs[]>();
  for (const o of obs) {
    if (o.dimensions.RP_MEASURE !== "DWELLINGS") continue;
    const a = Number(o.dimensions.TIME_PERIOD);
    parAnnee.set(a, [...(parAnnee.get(a) ?? []), o]);
  }
  const annees = [...parAnnee.keys()].sort((a, b) => a - b);
  if (!annees.length) return null;
  const lire = (a: number) => {
    const l = parAnnee.get(a)!;
    const v = (f: (o: Obs) => boolean) => Math.round(l.filter(f).reduce((s, o) => s + (valeur(o) ?? 0), 0));
    const ocs = (x: string) => v((o) => o.dimensions.OCS === x && total(o, ["TDW", "TSH"]));
    return {
      annee: a,
      total: v((o) => (o.dimensions.OCS ?? "_T") === "_T" && total(o, ["TDW", "TSH"])),
      principales: ocs("DW_MAIN"),
      secondaires: ocs("DW_SEC_DW_OCC"),
      vacants: ocs("DW_VAC"),
      maisons: v((o) => (o.dimensions.OCS ?? "_T") === "_T" && o.dimensions.TDW === "1"),
      appartements: v((o) => (o.dimensions.OCS ?? "_T") === "_T" && o.dimensions.TDW === "2"),
      proprietaires: v((o) => o.dimensions.OCS === "DW_MAIN" && o.dimensions.TSH === "100"),
      locataires: v((o) => o.dimensions.OCS === "DW_MAIN" && o.dimensions.TSH === "200"),
      hlm: v((o) => o.dimensions.OCS === "DW_MAIN" && o.dimensions.TSH === "221"),
    };
  };
  const der = lire(annees[annees.length - 1]);
  const prec = annees.length > 1 ? lire(annees[annees.length - 2]) : null;
  return { ...der, ...(prec ? { precedent: { annee: prec.annee, total: prec.total, vacants: prec.vacants } } : {}) };
}

export async function logements(code: string) {
  const f = "BUILD_END=_T&CARS=_T&NRG_SRC=_T&CARPARK=_T&NOR=_T&L_STAY=_T";
  return lireLogements(await observations("DS_RP_LOGEMENT_PRINC", `GEO=COM-${code}&${f}`));
}

export interface Revenus { annee: number; niveauVieMedian: number | null; tauxPauvrete: number | null }

export function lireRevenus(obs: Obs[]): Revenus | null {
  const de = (m: string) => obs.filter((o) => o.dimensions.FILOSOFI_MEASURE === m && valeur(o) != null).sort((a, b) => b.dimensions.TIME_PERIOD.localeCompare(a.dimensions.TIME_PERIOD))[0];
  const med = de("MED_SL"), pauv = de("PR_MD60");
  if (!med && !pauv) return null;
  return {
    annee: Number((med ?? pauv)!.dimensions.TIME_PERIOD),
    niveauVieMedian: med ? valeur(med)! : null,
    tauxPauvrete: pauv ? valeur(pauv)! / 100 : null,
  };
}

export async function revenus(code: string) {
  return lireRevenus(await observations("DS_FILOSOFI_CC", `GEO=COM-${code}`));
}
