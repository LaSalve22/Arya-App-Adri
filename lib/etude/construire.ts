// Construit une étude de marché (côté serveur) : collecte des sources par commune, filtre du quartier, agrégats.
import { ventesCommune, type Vente } from "../sources/dvf";
import { logements, populationHistorique, revenus, type Logements, type PopulationHistorique, type Revenus } from "../sources/insee";
import { parcDPE, type ParcDPE } from "../sources/dpeCommune";
import { loyersCommune, type LoyersCommune, type TypeLoyer } from "../sources/loyers";
import { entreprisesCommune, NAF_ETUDE, type Entreprise, type NafEtude } from "../sources/entreprises";
import { risques, type Risques } from "../sources/risques";
import { zonePLU, type InfosUrbanisme } from "../sources/urbanisme";
import { estEnOccitanie } from "../sources/occitanie";
import { analyserVentes, type AnalyseDVF } from "./dvf";
import { croissancePopulation, rendements, synthese, type Rendement, type Synthese } from "./indicateurs";
import { centre, dansPolygone, polygoneValide, type CommuneEtude, type Perimetre } from "./perimetre";

export type Bloc<T> = { ok: true; data: T } | { ok: false; erreur: string };
const bloc = async <T,>(f: () => Promise<T>): Promise<Bloc<T>> => {
  try { return { ok: true, data: await f() }; } catch (e) { return { ok: false, erreur: (e as Error).message }; }
};
const donnee = <T,>(b: Bloc<T>): T | null => (b.ok ? b.data : null);

export interface EtudeCommune {
  commune: CommuneEtude;
  dvf: AnalyseDVF | null;
  historique: Bloc<PopulationHistorique[]>;
  logements: Bloc<Logements | null>;
  revenus: Bloc<Revenus | null>;
  dpe: Bloc<ParcDPE>;
  loyers: Bloc<LoyersCommune | null>;
  entreprises: Bloc<Record<NafEtude, { total: number; liste: Entreprise[] }>>;
  rendements: Rendement[];
  croissance: ReturnType<typeof croissancePopulation>;
}

export interface Etude {
  perimetre: Perimetre;
  date: string;
  /** Ventes du secteur entier (toutes communes, filtrées par le quartier dessiné). */
  dvf: AnalyseDVF;
  /** Ventes géolocalisées du secteur, pour la carte (300 au plus). */
  points: Pick<Vente, "lon" | "lat" | "type" | "prixM2" | "prix" | "surface" | "date">[];
  communes: EtudeCommune[];
  /** Totaux du secteur (somme des communes couvertes). */
  totaux: { population: number; logements: number | null; vacants: number | null; secondaires: number | null; marchands: number | null };
  loyersMoyens: Partial<Record<TypeLoyer, number>>;
  rendements: Rendement[];
  risques: Bloc<Risques> | null;
  urbanisme: Bloc<InfosUrbanisme> | null;
  synthese: Synthese;
  erreursDVF: string[];
}

export async function construireEtude(p: Perimetre): Promise<Etude> {
  const communes = p.communes.filter((c) => estEnOccitanie(c.code)).slice(0, 8);
  if (!communes.length) throw new Error("Choisis au moins une commune d'Occitanie.");
  const poly = polygoneValide(p.polygone) ? p.polygone : null;
  const erreursDVF: string[] = [];

  const parCommune = await Promise.all(
    communes.map(async (c) => {
      const [ventes, historique, logts, rev, dpe, loyers, entreprises] = await Promise.all([
        ventesCommune(c.code).catch((e) => { erreursDVF.push(`${c.nom} : ${(e as Error).message}`); return [] as Vente[]; }),
        bloc(() => populationHistorique(c.code)),
        bloc(() => logements(c.code)),
        bloc(() => revenus(c.code)),
        bloc(() => parcDPE(c.code)),
        bloc(() => loyersCommune(c.code)),
        bloc(async () => {
          const r = await Promise.all((Object.keys(NAF_ETUDE) as NafEtude[]).map(async (n) => [n, await entreprisesCommune(c.code, n)] as const));
          return Object.fromEntries(r) as Record<NafEtude, { total: number; liste: Entreprise[] }>;
        }),
      ]);
      const filtrees = poly ? ventes.filter((v) => v.lon != null && v.lat != null && dansPolygone(v.lon, v.lat, poly)) : ventes;
      const hist = donnee(historique) ?? [];
      const pop = c.population ?? hist[hist.length - 1]?.population;
      const dvf = filtrees.length ? analyserVentes(filtrees) : null;
      const e: EtudeCommune = {
        commune: { ...c, population: pop },
        dvf,
        historique, logements: logts, revenus: rev, dpe, loyers, entreprises,
        rendements: dvf ? rendements({ dvf, loyers: donnee(loyers) }) : [],
        croissance: croissancePopulation(hist),
      };
      return { e, ventes: filtrees };
    }),
  );

  const toutes = parCommune.flatMap((x) => x.ventes);
  const dvf = analyserVentes(toutes);
  const etudes = parCommune.map((x) => x.e);
  const somme = (f: (e: EtudeCommune) => number | null | undefined) => {
    const v = etudes.map(f);
    return v.some((x) => x == null) ? null : v.reduce<number>((a, x) => a + (x as number), 0);
  };
  const population = etudes.reduce((a, e) => a + (e.commune.population ?? 0), 0);

  // Loyer moyen du secteur : moyenne des communes pondérée par la population
  const loyersMoyens: Etude["loyersMoyens"] = {};
  for (const t of ["appartement", "maison", "appartementT1T2", "appartementT3"] as TypeLoyer[]) {
    const l = etudes.map((e) => ({ m2: donnee(e.loyers)?.parType[t]?.m2, pop: e.commune.population ?? 1 })).filter((x) => x.m2 != null);
    if (l.length) loyersMoyens[t] = l.reduce((a, x) => a + x.m2! * x.pop, 0) / l.reduce((a, x) => a + x.pop, 0);
  }
  const loyersSecteur = {
    annee: 0,
    parType: Object.fromEntries(Object.entries(loyersMoyens).map(([k, m2]) => [k, { m2, bas: null, haut: null, maille: null, annonces: null }])),
  } as LoyersCommune;

  // Risques et PLU : au centre du quartier dessiné, sinon pas d'avis global (ils dépendent de l'adresse)
  const c = poly ? centre(poly) : null;
  const [ris, urb] = c ? await Promise.all([bloc(() => risques(c.lon, c.lat)), bloc(() => zonePLU(c.lon, c.lat))]) : [null, null];

  const marchands = somme((e) => donnee(e.entreprises)?.["68.10Z"].total);
  // Démographie agrégée pour la synthèse : historique de la 1re commune si une seule, sinon somme par année commune
  const historique = etudes.length === 1 ? donnee(etudes[0].historique) ?? [] : sommeHistoriques(etudes.map((e) => donnee(e.historique) ?? []));
  const logts = sommeLogements(etudes.map((e) => donnee(e.logements)));
  const revs = etudes.map((e) => donnee(e.revenus)).filter(Boolean) as Revenus[];
  const dpes = etudes.map((e) => donnee(e.dpe)).filter(Boolean) as ParcDPE[];

  return {
    perimetre: { ...p, communes: etudes.map((e) => e.commune) },
    date: new Date().toISOString(),
    dvf,
    points: toutes.filter((v) => v.lon != null && v.lat != null).slice(0, 300).map(({ lon, lat, type, prixM2, prix, surface, date }) => ({ lon, lat, type, prixM2, prix, surface, date })),
    communes: etudes,
    totaux: { population, logements: logts?.total ?? null, vacants: logts?.vacants ?? null, secondaires: logts?.secondaires ?? null, marchands },
    loyersMoyens,
    rendements: rendements({ dvf, loyers: loyersSecteur }),
    risques: ris,
    urbanisme: urb,
    synthese: synthese({
      dvf, population, historique, logements: logts,
      revenus: revs.length === 1 ? revs[0] : revs.length ? { annee: revs[0].annee, niveauVieMedian: null, tauxPauvrete: moyenne(revs.map((r) => r.tauxPauvrete)) } : null,
      dpe: dpes.length ? fusionDPE(dpes) : null,
      loyers: loyersSecteur,
      marchands,
    }),
    erreursDVF,
  };
}

const moyenne = (v: (number | null)[]) => {
  const l = v.filter((x): x is number => x != null);
  return l.length ? l.reduce((a, x) => a + x, 0) / l.length : null;
};

export function sommeHistoriques(h: PopulationHistorique[][]): PopulationHistorique[] {
  if (!h.length || h.some((x) => !x.length)) return [];
  const annees = h.map((x) => new Set(x.map((y) => y.annee))).reduce((a, s) => new Set([...a].filter((y) => s.has(y))));
  return [...annees].sort((a, b) => a - b).map((annee) => ({ annee, population: h.reduce((s, x) => s + x.find((y) => y.annee === annee)!.population, 0) }));
}

export function sommeLogements(l: (Logements | null)[]): Logements | null {
  // Une commune sans recensement rend la somme incomplète : pas de total plutôt qu'un total faux.
  const v = l.filter(Boolean) as Logements[];
  if (!v.length || v.length !== l.length) return null;
  if (v.length === 1) return v[0];
  const k = ["total", "principales", "secondaires", "vacants", "maisons", "appartements", "proprietaires", "locataires", "hlm"] as const;
  const r = { annee: Math.max(...v.map((x) => x.annee)) } as Logements;
  for (const c of k) r[c] = v.reduce((a, x) => a + x[c], 0);
  return r;
}

export function fusionDPE(d: ParcDPE[]): ParcDPE {
  if (d.length === 1) return d[0];
  const etiquettes: Record<string, number> = {};
  for (const x of d) for (const [e, n] of Object.entries(x.etiquettes)) etiquettes[e] = (etiquettes[e] ?? 0) + n;
  const total = d.reduce((a, x) => a + x.total, 0);
  const periodes = new Map<string, number>();
  for (const x of d) for (const p of x.periodes) periodes.set(p.periode, (periodes.get(p.periode) ?? 0) + p.nb);
  const t = Object.values(etiquettes).reduce((a, n) => a + n, 0);
  return {
    total, etiquettes,
    passoires: { tous: t ? ((etiquettes.F ?? 0) + (etiquettes.G ?? 0)) / t : 0, appartement: null, maison: null },
    types: [],
    periodes: [...periodes.entries()].map(([periode, nb]) => ({ periode, nb })),
  };
}
