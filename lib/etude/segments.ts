// Segmentation du marché d'un type de bien : « à rénover », « à rafraîchir » et « habitable / rénové ».
// Dans les petites communes, les prix au m² forment des groupes nets : une médiane unique tombe entre eux et ne
// correspond à aucun bien réel. On découpe les ventes en 2 ou 3 groupes par les seuils qui minimisent la variance
// à l'intérieur des groupes (seuils naturels de Jenks en une dimension, sur le logarithme du prix au m²).
import { quantile } from "../stats";
import type { Vente } from "../sources/dvf";

export interface Segment {
  nb: number;
  mediane: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
  prixMedian: number;
  surfaceMediane: number;
}

export interface Segmentation {
  /** « segmente » : 2 ou 3 groupes nets ; « homogene » : un seul marché ; « insuffisant » : trop peu de ventes. */
  forme: "segmente" | "homogene" | "insuffisant";
  /** Prix au m² qui séparent les groupes, du plus bas au plus haut. */
  seuils: number[];
  aRenover: Segment | null;
  /** Groupe intermédiaire (biens corrects à rafraîchir), présent seulement avec 3 groupes. */
  aRafraichir: Segment | null;
  habitable: Segment | null;
  /** Tout le marché du type. */
  ensemble: Segment | null;
  /** Médiane habitable / médiane à rénover : marge potentielle d'une rénovation complète. */
  ecart: number | null;
}

export const SEGMENTATION_MIN_VENTES = 8;
const RAPPORT_P75_P25 = 1.6;
const MIN_PAR_GROUPE = 3;

const trie = (v: number[]) => [...v].sort((a, b) => a - b);

export function segment(ventes: Vente[]): Segment | null {
  if (!ventes.length) return null;
  const m2 = trie(ventes.map((x) => x.prixM2));
  return {
    nb: ventes.length,
    mediane: quantile(m2, 0.5),
    p25: quantile(m2, 0.25),
    p75: quantile(m2, 0.75),
    min: m2[0],
    max: m2[m2.length - 1],
    prixMedian: quantile(trie(ventes.map((x) => x.prix)), 0.5),
    surfaceMediane: quantile(trie(ventes.map((x) => x.surface)), 0.5),
  };
}

/**
 * Seuils naturels de Jenks : découpe `valeurs` (triées ou non) en `k` groupes contigus d'au moins `minParGroupe`
 * valeurs, en minimisant la somme des écarts quadratiques. Renvoie les indices de début des groupes 2 à k.
 */
export function coupures(valeurs: number[], k: number, minParGroupe = MIN_PAR_GROUPE): number[] | null {
  const v = trie(valeurs);
  const n = v.length;
  if (k < 2 || n < k * minParGroupe) return null;
  const s = [0], c = [0];
  for (const x of v) { s.push(s[s.length - 1] + x); c.push(c[c.length - 1] + x * x); }
  const sse = (a: number, b: number) => { const t = s[b] - s[a]; return c[b] - c[a] - (t * t) / (b - a); };
  // cout[j][i] : meilleur coût pour les i premières valeurs en j groupes
  const cout: number[][] = Array.from({ length: k + 1 }, () => Array(n + 1).fill(Infinity));
  const choix: number[][] = Array.from({ length: k + 1 }, () => Array(n + 1).fill(0));
  for (let i = minParGroupe; i <= n; i++) cout[1][i] = sse(0, i);
  for (let j = 2; j <= k; j++) {
    for (let i = j * minParGroupe; i <= n; i++) {
      for (let p = (j - 1) * minParGroupe; p <= i - minParGroupe; p++) {
        const e = cout[j - 1][p] + sse(p, i);
        if (e < cout[j][i]) { cout[j][i] = e; choix[j][i] = p; }
      }
    }
  }
  const res: number[] = [];
  for (let j = k, i = n; j > 1; j--) { i = choix[j][i]; res.unshift(i); }
  return res;
}

function decouper(tries: Vente[], debuts: number[]): Vente[][] {
  const bornes = [0, ...debuts, tries.length];
  return bornes.slice(0, -1).map((a, k) => tries.slice(a, bornes[k + 1]));
}

const seuil = (tries: Vente[], i: number) => Math.round(Math.sqrt(tries[i - 1].prixM2 * tries[i].prixM2));

export function segmenterPrix(ventes: Vente[]): Segmentation {
  const ensemble = segment(ventes);
  const base: Segmentation = { forme: "insuffisant", seuils: [], aRenover: null, aRafraichir: null, habitable: null, ensemble, ecart: null };
  if (ventes.length < SEGMENTATION_MIN_VENTES || !ensemble) return base;
  const homogene: Segmentation = { ...base, forme: "homogene" };
  if (ensemble.p25 <= 0 || ensemble.p75 / ensemble.p25 < RAPPORT_P75_P25) return homogene;
  const tries = [...ventes].sort((a, b) => a.prixM2 - b.prixM2);
  const logs = tries.map((x) => Math.log(x.prixM2));

  // Trois groupes si l'échantillon le permet et que les groupes sont nettement séparés
  const c3 = ventes.length >= 12 ? coupures(logs, 3) : null;
  if (c3) {
    const [a, b, h] = decouper(tries, c3).map((g) => segment(g)!);
    if (b.mediane / a.mediane >= 1.4 && h.mediane / b.mediane >= 1.25) {
      return { forme: "segmente", seuils: c3.map((i) => seuil(tries, i)), aRenover: a, aRafraichir: b, habitable: h, ensemble, ecart: h.mediane / a.mediane };
    }
  }
  const c2 = coupures(logs, 2);
  if (!c2) return homogene;
  const [a, h] = decouper(tries, c2).map((g) => segment(g)!);
  if (h.mediane / a.mediane < 1.5) return homogene;
  return { forme: "segmente", seuils: [seuil(tries, c2[0])], aRenover: a, aRafraichir: null, habitable: h, ensemble, ecart: h.mediane / a.mediane };
}

/** Segment de référence pour la revente d'un bien rénové : le segment habitable, ou tout le marché s'il est homogène. */
export const segmentRevente = (s: Segmentation): Segment | null => s.habitable ?? s.ensemble;
/** Segment de référence pour l'achat d'un bien à rénover. */
export const segmentAchat = (s: Segmentation): Segment | null => s.aRenover ?? s.ensemble;
