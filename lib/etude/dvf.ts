// Analyse des ventes DVF d'un secteur : prix au m² par type et par taille, évolution, volumes, typologies.
import { statsPrixM2, type StatsPrix, type TypeBien, type Vente } from "../sources/dvf";
import { quantile } from "../stats";
import { segmenterPrix, type Segmentation } from "./segments";

import { LIBELLES_TYPES_ETUDE, MIN_VENTES_ANNEE, MIN_VENTES_EVOLUTION, TAILLES, TYPES_ETUDE, taille, type Taille } from "./libelles";
export { LIBELLES_TYPES_ETUDE, MIN_VENTES_ANNEE, MIN_VENTES_EVOLUTION, TAILLES, TYPES_ETUDE, taille, type Taille };

export interface StatsGroupe extends StatsPrix {
  prixMedian: number;
  surfaceMediane: number;
}

export interface AnneeDVF {
  annee: string;
  nb: number;
  /** Médiane de l'année (0 si aucune vente). Fiable seulement si nb ≥ MIN_VENTES_ANNEE. */
  mediane: number;
  /** Médiane glissante sur 3 ans (N−1, N, N+1), utilisée quand l'année seule a trop peu de ventes. */
  glissante: number | null;
  nbGlissante: number;
}

/** Ventes par an (moyenne sur la période, dernière année au prorata des mois publiés). */
export interface VentesParAn {
  maisons: number; appartements: number; logements: number; terrains: number; dependances: number; locaux: number;
  /** Nombre d'années couvertes (ex. 4,9). */
  duree: number;
}

export interface AnalyseDVF {
  total: number;
  periode: { debut: string; fin: string } | null;
  parType: Partial<Record<TypeBien, StatsGroupe>>;
  /** Appartements et maisons par nombre de pièces. */
  parTaille: { Appartement: Partial<Record<Taille, StatsGroupe>>; Maison: Partial<Record<Taille, StatsGroupe>> };
  parAnnee: { Appartement: AnneeDVF[]; Maison: AnneeDVF[]; toutes: { annee: string; nb: number }[] };
  /** Variation du prix médian au m², seulement sur des échantillons suffisants (sinon la raison est donnée). */
  evolution: { Appartement: Evolution; Maison: Evolution };
  /** Liquidité : ventes par an et par type ; les terrains et garages ne comptent pas dans les logements. */
  ventesParAn: VentesParAn;
  /** Marché segmenté (à rénover / à rafraîchir / habitable) par type de logement. */
  segments: { Maison: Segmentation; Appartement: Segmentation };
  /** Part de chaque typologie dans les ventes de logements (T1-T2… pour appartements et maisons réunis). */
  typologies: { taille: Taille; nb: number; part: number }[];
  dernieres: Vente[];
}

export interface Evolution {
  /** Dernière année contre la précédente, si les deux ont au moins MIN_VENTES_EVOLUTION ventes. */
  un_an: number | null;
  /** Deux premières années contre les deux dernières (ventes regroupées), si chaque période en a assez. */
  depuis_debut: number | null;
  anneeDebut: string;
  anneeFin: string;
  /** Raison de l'absence d'évolution, ex. « échantillon insuffisant (n = 4 en 2025) ». */
  raisonUnAn: string | null;
  raisonDepuis: string | null;
}

/** Retire les valeurs aberrantes (moins de 30 % ou plus de 300 % de la médiane du type), comme statsCommune. */
export function nettoyer(ventes: Vente[]): Vente[] {
  return TYPES_ETUDE.flatMap((t) => {
    const v = ventes.filter((x) => x.type === t);
    const med = statsPrixM2(v).mediane;
    return med ? v.filter((x) => x.prixM2 > med * 0.3 && x.prixM2 < med * 3) : v;
  });
}

function groupe(v: Vente[]): StatsGroupe {
  const s = statsPrixM2(v);
  return {
    ...s,
    prixMedian: quantile(v.map((x) => x.prix).sort((a, b) => a - b), 0.5),
    surfaceMediane: quantile(v.map((x) => x.surface).sort((a, b) => a - b), 0.5),
  };
}

const anneeDe = (x: Vente) => x.date.slice(0, 4);

/** Ventes par année, toutes les années de `annees` présentes (même sans vente), avec médiane glissante sur 3 ans. */
export function parAnnee(v: Vente[], annees: string[]): AnneeDVF[] {
  const de = (a: string) => v.filter((x) => anneeDe(x) === a);
  return annees.map((annee) => {
    const l = de(annee);
    const voisins = [String(+annee - 1), annee, String(+annee + 1)].flatMap(de);
    return { annee, nb: l.length, mediane: statsPrixM2(l).mediane, glissante: voisins.length ? statsPrixM2(voisins).mediane : null, nbGlissante: voisins.length };
  });
}

/** Années de la période étudiée, de la première à la dernière vente (tous types). */
export function anneesCouvertes(v: Vente[]): string[] {
  const a = v.map(anneeDe).sort();
  if (!a.length) return [];
  const r: string[] = [];
  for (let y = +a[0]; y <= +a[a.length - 1]; y++) r.push(String(y));
  return r;
}

/**
 * Évolution du prix médian au m², jamais sur un petit échantillon :
 * sur un an, les deux dernières années doivent avoir chacune MIN_VENTES_EVOLUTION ventes ;
 * sur la période, on compare les deux premières années aux deux dernières (ventes regroupées).
 */
export function evolution(v: Vente[], annees: string[], min = MIN_VENTES_EVOLUTION): Evolution {
  const de = (l: string[]) => v.filter((x) => l.includes(anneeDe(x)));
  const n = annees.length;
  const res: Evolution = { un_an: null, depuis_debut: null, anneeDebut: annees[0] ?? "", anneeFin: annees[n - 1] ?? "", raisonUnAn: null, raisonDepuis: null };
  if (n >= 2) {
    const fin = de([annees[n - 1]]), prec = de([annees[n - 2]]);
    if (fin.length >= min && prec.length >= min) res.un_an = statsPrixM2(fin).mediane / statsPrixM2(prec).mediane - 1;
    else res.raisonUnAn = `échantillon insuffisant (n = ${prec.length} en ${annees[n - 2]}, ${fin.length} en ${annees[n - 1]})`;
  } else res.raisonUnAn = "une seule année de ventes";
  if (n >= 4) {
    const debut = de(annees.slice(0, 2)), finale = de(annees.slice(-2));
    res.anneeDebut = `${annees[0]}-${annees[1].slice(2)}`;
    res.anneeFin = `${annees[n - 2]}-${annees[n - 1].slice(2)}`;
    if (debut.length >= min && finale.length >= min) res.depuis_debut = statsPrixM2(finale).mediane / statsPrixM2(debut).mediane - 1;
    else res.raisonDepuis = `échantillon insuffisant (n = ${debut.length} en ${res.anneeDebut}, ${finale.length} en ${res.anneeFin})`;
  } else res.raisonDepuis = "moins de 4 années de ventes";
  return res;
}

/** Durée couverte en années : années pleines, plus la dernière au prorata du mois de la dernière vente. */
export function dureeCouverte(v: Vente[]): number {
  if (!v.length) return 0;
  const dates = v.map((x) => x.date).sort();
  const a0 = +dates[0].slice(0, 4), fin = dates[dates.length - 1];
  return Math.max(1, +fin.slice(0, 4) - a0 + +fin.slice(5, 7) / 12);
}

export function ventesParAn(v: Vente[], duree = dureeCouverte(v)): VentesParAn {
  const n = (t: TypeBien) => (duree ? v.filter((x) => x.type === t).length / duree : 0);
  const maisons = n("Maison"), appartements = n("Appartement");
  return { maisons, appartements, logements: maisons + appartements, terrains: n("Terrain"), dependances: n("Dependance"), locaux: n("Local"), duree };
}

export function analyserVentes(brutes: Vente[]): AnalyseDVF {
  const ventes = nettoyer(brutes).sort((a, b) => b.date.localeCompare(a.date));
  const parType: AnalyseDVF["parType"] = {};
  for (const t of TYPES_ETUDE) {
    const v = ventes.filter((x) => x.type === t);
    if (v.length) parType[t] = groupe(v);
  }
  const tailles = (t: "Appartement" | "Maison") => {
    const r: Partial<Record<Taille, StatsGroupe>> = {};
    for (const k of TAILLES) {
      const v = ventes.filter((x) => x.type === t && taille(x.pieces) === k);
      if (v.length) r[k] = groupe(v);
    }
    return r;
  };
  const annees = anneesCouvertes(ventes);
  const vApp = ventes.filter((x) => x.type === "Appartement"), vMai = ventes.filter((x) => x.type === "Maison");
  const appart = parAnnee(vApp, annees);
  const maisons = parAnnee(vMai, annees);
  const logements = ventes.filter((x) => (x.type === "Appartement" || x.type === "Maison") && taille(x.pieces));
  const dates = ventes.map((x) => x.date).sort();
  return {
    total: ventes.length,
    periode: dates.length ? { debut: dates[0], fin: dates[dates.length - 1] } : null,
    parType,
    parTaille: { Appartement: tailles("Appartement"), Maison: tailles("Maison") },
    parAnnee: { Appartement: appart, Maison: maisons, toutes: parAnnee(ventes, annees).map(({ annee, nb }) => ({ annee, nb })) },
    evolution: { Appartement: evolution(vApp, annees), Maison: evolution(vMai, annees) },
    ventesParAn: ventesParAn(ventes),
    segments: { Maison: segmenterPrix(vMai), Appartement: segmenterPrix(vApp) },
    typologies: TAILLES.map((k) => {
      const nb = logements.filter((x) => taille(x.pieces) === k).length;
      return { taille: k, nb, part: logements.length ? nb / logements.length : 0 };
    }),
    dernieres: ventes.slice(0, 30),
  };
}
