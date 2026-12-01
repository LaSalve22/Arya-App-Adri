// Deux parcours d'analyse bien séparés : marchand de biens (société) et résidence principale (nom propre).
// Chaque parcours a ses onglets, son bandeau, son récapitulatif et son PDF ; « Comparer » les met côte à côte.
import type { TypeProjet } from "./pipeline";

export type Parcours = TypeProjet;

export const LIBELLES_ONGLETS = {
  recherche: "Recherche",
  bien: "Nature du bien",
  marche: "Ventes DVF et DPE",
  similaires: "Biens similaires vendus",
  profil: "Profil MdB",
  rp: "Achat et financement",
  bp: "BP avec travaux",
  travaux: "Travaux",
  "frais-financiers": "Frais financiers",
  financement: "Mode de financement",
  couts: "Coûts techniques",
  vente: "Frais de vente",
  recap: "Récapitulatif",
  comparatif: "Comparer MDB / RP",
  dossier: "Dossier",
} as const;
export type Onglet = keyof typeof LIBELLES_ONGLETS;

const MDB: Onglet[] = ["recherche", "bien", "marche", "similaires", "profil", "bp", "travaux", "frais-financiers", "financement", "couts", "vente", "recap", "comparatif", "dossier"];
const RP: Onglet[] = ["recherche", "bien", "marche", "similaires", "rp", "travaux", "recap", "comparatif", "dossier"];

export const ongletsDuParcours = (p: Parcours): Onglet[] => (p === "RP" ? RP : MDB);

/** Onglets qui affichent le bandeau des chiffres clés du parcours. */
export const avecBandeau = (p: Parcours, o: Onglet) => !["recherche", "bp", "recap", "dossier"].includes(o) && ongletsDuParcours(p).includes(o);

/** Onglet à ouvrir après un changement de parcours : le même s'il existe, sinon « Nature du bien ». */
export const ongletValide = (p: Parcours, o: Onglet): Onglet => (ongletsDuParcours(p).includes(o) ? o : "bien");

export const LIBELLES_PARCOURS: Record<Parcours, string> = { MDB: "Marchand de biens", RP: "Résidence principale" };
