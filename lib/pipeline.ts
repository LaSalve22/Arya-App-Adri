// Étapes du pipeline des projets, de la prise de contact à la revente.
export type TypeProjet = "MDB" | "RP";

export interface Etape {
  cle: string;
  libelle: string;
  phase: string;
}

export const ETAPES_MDB: Etape[] = [
  { cle: "repere", libelle: "Repéré", phase: "Prospection" },
  { cle: "contact", libelle: "Contact pris", phase: "Prospection" },
  { cle: "visite", libelle: "Visité", phase: "Prospection" },
  { cle: "analyse", libelle: "Analysé", phase: "Prospection" },
  { cle: "sous_offre", libelle: "Sous offre", phase: "Acquisition" },
  { cle: "offre_acceptee", libelle: "Offre acceptée", phase: "Acquisition" },
  { cle: "precommercialisation", libelle: "Pré-commercialisation", phase: "Acquisition" },
  { cle: "compromis", libelle: "Compromis signé", phase: "Acquisition" },
  { cle: "acquis", libelle: "Acquis", phase: "Acquisition" },
  { cle: "travaux", libelle: "Travaux en cours", phase: "Opération" },
  { cle: "commercialisation", libelle: "En commercialisation", phase: "Opération" },
  { cle: "compromis_vente", libelle: "Sous compromis de vente", phase: "Sortie" },
  { cle: "vendu", libelle: "Vendu", phase: "Sortie" },
  { cle: "cloture", libelle: "Clôturé", phase: "Sortie" },
];

export const ETAPES_RP: Etape[] = [
  { cle: "repere", libelle: "Repéré", phase: "Recherche" },
  { cle: "visite", libelle: "Visité", phase: "Recherche" },
  { cle: "sous_offre", libelle: "Sous offre", phase: "Achat" },
  { cle: "offre_acceptee", libelle: "Offre acceptée", phase: "Achat" },
  { cle: "compromis", libelle: "Compromis signé", phase: "Achat" },
  { cle: "acquis", libelle: "Acquis", phase: "Achat" },
  { cle: "travaux", libelle: "Travaux en cours", phase: "Vie du bien" },
  { cle: "habite", libelle: "Habité", phase: "Vie du bien" },
  { cle: "en_vente", libelle: "En vente", phase: "Revente" },
  { cle: "vendu", libelle: "Vendu", phase: "Revente" },
];

/** Motifs d'archivage (le projet sort du pipeline actif). */
export const ARCHIVES = [
  { cle: "offre_refusee", libelle: "Offre refusée" },
  { cle: "abandonne", libelle: "Abandonné" },
] as const;

export const etapesDe = (t: TypeProjet) => (t === "MDB" ? ETAPES_MDB : ETAPES_RP);
export const libelleEtape = (t: TypeProjet, cle: string) => etapesDe(t).find((e) => e.cle === cle)?.libelle ?? cle;
export const LIBELLES_TYPES: Record<TypeProjet, string> = { MDB: "Marchand de biens", RP: "Résidence principale" };
