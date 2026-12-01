// Aides d'affichage d'une étude (page et PDF), sans dépendance serveur.
// Les études enregistrées avant la segmentation n'ont pas tous les champs : chaque aide les tolère.
import type { AnneeDVF } from "./dvf";
import type { Etude, ProfilTerritoire } from "./construire";
import { liquidite, rendements, type Liquidite } from "./indicateurs";
import { MIN_VENTES_ANNEE } from "./libelles";
import { TRAVAUX_PAR_DEFAUT, type RendementSegment } from "./rendement";

export interface ValeurAnnee { valeur: number | null; mode: "annee" | "glissante" | "insuffisant"; libelle: string }

/** Médiane d'une année si elle a assez de ventes, sinon médiane glissante sur 3 ans, sinon « échantillon insuffisant ». */
export function valeurAnnee(a: AnneeDVF): ValeurAnnee {
  if (a.nb >= MIN_VENTES_ANNEE) return { valeur: a.mediane, mode: "annee", libelle: "" };
  if (a.glissante != null && (a.nbGlissante ?? 0) >= MIN_VENTES_ANNEE)
    return { valeur: a.glissante, mode: "glissante", libelle: `≈ 3 ans (${a.nbGlissante} ventes)` };
  return { valeur: null, mode: "insuffisant", libelle: "échantillon insuffisant" };
}

/** Étude calculée avec la méthode actuelle (segments, liquidité, bassin). */
export const etudeAJour = (e: Etude) => !!e.dvf.segments && !!e.dvf.ventesParAn;

export function liquiditeEtude(e: Etude): Liquidite | null {
  if (!e.dvf.ventesParAn) return null;
  return e.liquidite ?? liquidite(e.dvf, e.totaux.logements);
}

/** Rendements recalculés avec le budget travaux choisi (le loyer du secteur est gardé dans l'étude). */
export function rendementsEtude(e: Etude, travauxM2 = TRAVAUX_PAR_DEFAUT): RendementSegment[] {
  if (!e.dvf.segments || !e.loyersSecteur) return [];
  return rendements({ dvf: e.dvf, loyers: e.loyersSecteur }, travauxM2);
}

export const LIBELLES_CONFIANCE = { faible: "Confiance faible", moyen: "Confiance moyenne", eleve: "Confiance élevée" } as const;
export const classeConfiance = (n: "faible" | "moyen" | "eleve") => (n === "eleve" ? "bon" : n === "moyen" ? "moyen" : "mauvais");
export const classeLiquidite = (n: Liquidite["niveau"]) => (n === "liquide" ? "bon" : n === "moyen" ? "moyen" : "mauvais");
export const LIBELLES_NIVEAU = { commune: "Commune étudiée", pole: "Pôle du bassin", epci: "Intercommunalité" } as const;

/** Phrase de lecture : profil des acheteurs à la revente. */
export function lectureBassin(t: ProfilTerritoire[]): string {
  const c = t.find((x) => x.niveau === "commune"), p = t.find((x) => x.niveau === "pole"), e = t.find((x) => x.niveau === "epci");
  const morceaux: string[] = [];
  if (c?.demographie?.part65 != null && c.demographie.part65 >= 0.3) morceaux.push("population âgée : acheteurs retraités, biens de plain-pied et faciles d'entretien");
  else if (c?.demographie?.part65 != null && c.demographie.part65 < 0.2) morceaux.push("population plutôt jeune : familles et primo-accédants");
  if (p?.demographie?.croissance != null && p.demographie.croissance < -0.005) morceaux.push(`pôle (${p.nom}) en recul démographique, la demande des actifs du pôle s'essouffle`);
  else if (p?.demographie?.croissance != null && p.demographie.croissance > 0.005) morceaux.push(`pôle (${p.nom}) en croissance : actifs du pôle cherchant plus d'espace`);
  if (e?.chomage && e.chomage.taux > 0.15) morceaux.push("chômage élevé dans le bassin : budgets d'acheteurs serrés");
  return morceaux.length ? `Lecture : ${morceaux.join(" ; ")}.` : "";
}
