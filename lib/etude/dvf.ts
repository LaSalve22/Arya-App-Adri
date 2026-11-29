// Analyse des ventes DVF d'un secteur : prix au m² par type et par taille, évolution, volumes, typologies.
import { statsPrixM2, type StatsPrix, type TypeBien, type Vente } from "../sources/dvf";
import { quantile } from "../stats";

import { LIBELLES_TYPES_ETUDE, TAILLES, TYPES_ETUDE, taille, type Taille } from "./libelles";
export { LIBELLES_TYPES_ETUDE, TAILLES, TYPES_ETUDE, taille, type Taille };

export interface StatsGroupe extends StatsPrix {
  prixMedian: number;
  surfaceMediane: number;
}

export interface AnneeDVF { annee: string; nb: number; mediane: number }

export interface AnalyseDVF {
  total: number;
  periode: { debut: string; fin: string } | null;
  parType: Partial<Record<TypeBien, StatsGroupe>>;
  /** Appartements et maisons par nombre de pièces. */
  parTaille: { Appartement: Partial<Record<Taille, StatsGroupe>>; Maison: Partial<Record<Taille, StatsGroupe>> };
  parAnnee: { Appartement: AnneeDVF[]; Maison: AnneeDVF[]; toutes: { annee: string; nb: number }[] };
  /** Variation du prix médian au m² : dernière année complète contre la précédente, et contre la première. */
  evolution: { Appartement: Evolution | null; Maison: Evolution | null };
  /** Part de chaque typologie dans les ventes de logements (T1-T2… pour appartements et maisons réunis). */
  typologies: { taille: Taille; nb: number; part: number }[];
  dernieres: Vente[];
}

export interface Evolution { un_an: number | null; depuis_debut: number | null; anneeDebut: string; anneeFin: string }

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

function parAnnee(v: Vente[]): AnneeDVF[] {
  const m = new Map<string, Vente[]>();
  for (const x of v) m.set(x.date.slice(0, 4), [...(m.get(x.date.slice(0, 4)) ?? []), x]);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([annee, l]) => ({ annee, nb: l.length, mediane: statsPrixM2(l).mediane }));
}

/**
 * Évolution sur les années assez fournies (au moins `min` ventes). La dernière année peut être incomplète :
 * on la garde si elle a assez de ventes, sinon on s'arrête à la précédente.
 */
export function evolution(annees: AnneeDVF[], min = 10): Evolution | null {
  const a = annees.filter((x) => x.nb >= min && x.mediane > 0);
  if (a.length < 2) return null;
  const fin = a[a.length - 1], prec = a[a.length - 2], deb = a[0];
  return {
    un_an: fin.mediane / prec.mediane - 1,
    depuis_debut: fin.mediane / deb.mediane - 1,
    anneeDebut: deb.annee,
    anneeFin: fin.annee,
  };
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
  const appart = parAnnee(ventes.filter((x) => x.type === "Appartement"));
  const maisons = parAnnee(ventes.filter((x) => x.type === "Maison"));
  const logements = ventes.filter((x) => (x.type === "Appartement" || x.type === "Maison") && taille(x.pieces));
  const dates = ventes.map((x) => x.date).sort();
  return {
    total: ventes.length,
    periode: dates.length ? { debut: dates[0], fin: dates[dates.length - 1] } : null,
    parType,
    parTaille: { Appartement: tailles("Appartement"), Maison: tailles("Maison") },
    parAnnee: { Appartement: appart, Maison: maisons, toutes: parAnnee(ventes).map(({ annee, nb }) => ({ annee, nb })) },
    evolution: { Appartement: evolution(appart), Maison: evolution(maisons) },
    typologies: TAILLES.map((k) => {
      const nb = logements.filter((x) => taille(x.pieces) === k).length;
      return { taille: k, nb, part: logements.length ? nb / logements.length : 0 };
    }),
    dernieres: ventes.slice(0, 30),
  };
}
