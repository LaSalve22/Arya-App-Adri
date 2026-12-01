// Verdict et points de vigilance d'un achat en résidence principale (partagés par l'onglet Récapitulatif RP et son PDF).
import type { OptionsRP, ResultatRP } from "./residence";

export const CIBLE_MARGE_RP = 0.1;

/** Niveau du projet : perte = rouge ; gain mais moins de 10 % de la revente = orange ; au-delà = vert. */
export function niveauRP(q: Pick<ResultatRP, "gainNet" | "margeSurRevente">): "bon" | "moyen" | "mauvais" {
  if (q.gainNet <= 0) return "mauvais";
  return q.margeSurRevente >= CIBLE_MARGE_RP ? "bon" : "moyen";
}

export function verdictRP(q: Pick<ResultatRP, "gainNet" | "margeSurRevente">): string {
  const n = niveauRP(q);
  return n === "bon" ? "Achat rentable en résidence principale" : n === "moyen" ? "Gain possible, mais faible" : "Achat non rentable à la revente en l'état";
}

export function vigilanceRP(q: ResultatRP, rp: OptionsRP, prixAffiche: number): string[] {
  const v: string[] = [...q.banque.alertes];
  if (!prixAffiche) v.push("Prix affiché non renseigné.");
  if (!q.travaux) v.push("Aucun budget travaux saisi : le gain est surestimé si le bien demande des travaux.");
  if (q.dureeMois < 24) v.push(`Revente après ${q.dureeMois} mois : l'administration peut contester le caractère de résidence principale d'une détention courte (occupation effective à prouver).`);
  if (q.financement.ira > 0) v.push(`Indemnités de remboursement anticipé : ${Math.round(q.financement.ira).toLocaleString("fr-FR")} €, à négocier à 0 avec la banque.`);
  if (q.banque.coutProjet > 0 && rp.apport < q.banque.coutProjet * 0.1) v.push("Apport inférieur à 10 % du coût du projet : les banques demandent souvent au moins les frais de notaire.");
  if (q.gainNet <= 0) v.push("Le prix de revente ne couvre pas le coût total (prix, notaire, travaux, intérêts, charges, frais de vente).");
  return v;
}
