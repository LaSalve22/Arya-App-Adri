// Vélocité du cash : la marge rapportée au temps de portage.
// 15 % de marge en 6 mois = 30 % par an en simple, 32,25 % en composé (le cash est réinvesti deux fois).
import type { ResultatBilan } from "./types";
import type { PlanFinancement, ResultatFinancement } from "./financement";

export const VELOCITE_CIBLE_DEFAUT = 0.3;
/** Cible de vélocité d'une analyse (30 %/an si elle n'a pas été réglée). */
export const cibleVelocite = (e: { velociteCible?: number }) => e.velociteCible ?? VELOCITE_CIBLE_DEFAUT;

/** Marge annualisée simple d'un taux de marque sur une durée de portage (null sans durée). */
export const margeAnnualisee = (margeSurCA: number, dureeMois: number) =>
  dureeMois > 0 && Number.isFinite(margeSurCA) ? (margeSurCA * 12) / dureeMois : null;

/**
 * Vélocité moyenne d'un portefeuille : marges pondérées par le chiffre d'affaires et les mois de portage,
 * soit (Σ bénéfice brut / Σ CA) ramené à la durée moyenne pondérée. Null sans projet chiffré.
 */
export function velocitePortefeuille(projets: { margeSurCA: number; ca: number; dureeMois: number }[]): number | null {
  const l = projets.filter((p) => p.ca > 0 && p.dureeMois > 0 && Number.isFinite(p.margeSurCA));
  const ca = l.reduce((s, p) => s + p.ca, 0);
  if (!ca) return null;
  // Σ (bénéfice × 12 / durée) / Σ CA : chaque euro de CA compte pour la vitesse à laquelle il est gagné.
  return l.reduce((s, p) => s + (p.margeSurCA * p.ca * 12) / p.dureeMois, 0) / ca;
}

export interface Velocite {
  dureeMois: number;
  /** Taux de marque × 12 / durée. */
  margeAnnualisee: number;
  /** (1 + taux de marque)^(12 / durée) − 1. */
  margeComposee: number;
  /** Fonds propres et comptes courants ; sans sources saisies, tout le coût de revient. */
  cashEngage: number;
  /** Bénéfice net / cash engagé, sur l'opération puis par an. */
  rendementCash: number | null;
  rendementCashAnnualise: number | null;
  beneficeParMois: number;
}

export function velocite(
  r: Pick<ResultatBilan, "margeSurCA" | "beneficeNet">,
  fin: Pick<ResultatFinancement, "fondsPropres" | "dette">,
  plan: Pick<PlanFinancement, "besoins">,
  dureeMois: number,
): Velocite | null {
  if (!(dureeMois > 0) || !Number.isFinite(r.margeSurCA)) return null;
  const k = 12 / dureeMois;
  const cashEngage = fin.fondsPropres > 0 ? fin.fondsPropres : Math.max(0, plan.besoins.total - fin.dette);
  const rendementCash = cashEngage > 0 ? r.beneficeNet / cashEngage : null;
  return {
    dureeMois,
    margeAnnualisee: r.margeSurCA * k,
    margeComposee: r.margeSurCA <= -1 ? -1 : Math.pow(1 + r.margeSurCA, k) - 1,
    cashEngage,
    rendementCash,
    rendementCashAnnualise: rendementCash == null ? null : rendementCash * k,
    beneficeParMois: r.beneficeNet / dureeMois,
  };
}
