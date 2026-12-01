// Rendement locatif réaliste d'un secteur : sur le segment habitable (pas la médiane de toutes les ventes),
// et pour un achat à rénover avec un budget travaux, en brut et en net estimé.
import type { Segmentation } from "./segments";
import type { Loyer } from "../sources/loyers";

export interface HypothesesNet {
  /** Part de l'année sans locataire (1/12 = un mois). */
  vacance: number;
  /** Gestion locative, en % des loyers. */
  gestion: number;
  /** Charges non récupérables, taxe foncière et entretien, en % des loyers. */
  charges: number;
}
export const NET_PAR_DEFAUT: HypothesesNet = { vacance: 1 / 12, gestion: 0.07, charges: 0.15 };
export const TRAVAUX_PAR_DEFAUT = 1000;
export const CHOIX_TRAVAUX = [800, 1000, 1200] as const;

export const coefficientNet = (h: HypothesesNet = NET_PAR_DEFAUT) => Math.max(0, 1 - h.vacance - h.gestion - h.charges);

export interface RendementSegment {
  type: "Maison" | "Appartement";
  loyerM2: number;
  loyerBas: number | null;
  loyerHaut: number | null;
  /** Habitable : prix au m² du segment habitable (ou du marché homogène). */
  prixHabitable: number | null;
  brutHabitable: number | null;
  netHabitable: number | null;
  fourchetteHabitable: [number, number] | null;
  /** À rénover : prix au m² du segment à rénover + travaux au m². Null si le marché n'est pas segmenté. */
  prixRenove: number | null;
  travauxM2: number;
  brutRenove: number | null;
  netRenove: number | null;
  /** Le loyer n'est pas estimé sur la commune elle-même ou repose sur peu d'annonces. */
  mailleFragile: boolean;
}

export const ANNONCES_MIN_LOYER = 30;

export function loyerFragile(l: Loyer): boolean {
  return (l.maille != null && !/commun/i.test(l.maille)) || (l.annonces != null && l.annonces < ANNONCES_MIN_LOYER);
}

export function rendementSegment(type: "Maison" | "Appartement", loyer: Loyer, seg: Segmentation, travauxM2 = TRAVAUX_PAR_DEFAUT, net: HypothesesNet = NET_PAR_DEFAUT): RendementSegment {
  const k = coefficientNet(net);
  const annuel = loyer.m2 * 12;
  const hab = seg.habitable?.mediane ?? seg.ensemble?.mediane ?? null;
  const bas = seg.aRenover?.mediane ?? null;
  const prixRenove = bas != null ? bas + travauxM2 : null;
  const brutHabitable = hab ? annuel / hab : null;
  const brutRenove = prixRenove ? annuel / prixRenove : null;
  return {
    type,
    loyerM2: loyer.m2,
    loyerBas: loyer.bas,
    loyerHaut: loyer.haut,
    prixHabitable: hab,
    brutHabitable,
    netHabitable: brutHabitable == null ? null : brutHabitable * k,
    fourchetteHabitable: hab && loyer.bas != null && loyer.haut != null ? [(loyer.bas * 12) / hab, (loyer.haut * 12) / hab] : null,
    prixRenove,
    travauxM2,
    brutRenove,
    netRenove: brutRenove == null ? null : brutRenove * k,
    mailleFragile: loyerFragile(loyer),
  };
}
