// Libellés partagés entre le serveur (sources) et l'interface (sans dépendance serveur).
export const NAF_ETUDE = {
  "68.10Z": "Marchands de biens (achat-revente)",
  "41.10A": "Promotion immobilière de logements",
  "68.31Z": "Agences immobilières",
} as const;
export type NafEtude = keyof typeof NAF_ETUDE;

export type TypeLoyer = "appartement" | "appartementT1T2" | "appartementT3" | "maison";
export const LIBELLES_LOYER: Record<TypeLoyer, string> = {
  appartement: "Appartements", appartementT1T2: "Appartements T1-T2", appartementT3: "Appartements T3 et +", maison: "Maisons",
};

/** Types de biens DVF (même liste que lib/sources/dvf, sans dépendance serveur). */
export type TypeBienEtude = "Maison" | "Appartement" | "Terrain" | "Local" | "Dependance";
export const TYPES_ETUDE: TypeBienEtude[] = ["Appartement", "Maison", "Terrain", "Local", "Dependance"];
export const LIBELLES_TYPES_ETUDE: Record<TypeBienEtude, string> = {
  Appartement: "Appartements", Maison: "Maisons", Terrain: "Terrains", Local: "Locaux d'activité", Dependance: "Garages et parkings",
};
export const TAILLES = ["T1-T2", "T3", "T4", "T5 et +"] as const;
export type Taille = (typeof TAILLES)[number];
export const taille = (pieces: number | null): Taille | null =>
  pieces == null || pieces <= 0 ? null : pieces <= 2 ? "T1-T2" : pieces === 3 ? "T3" : pieces === 4 ? "T4" : "T5 et +";

/** Seuils de fiabilité : médiane d'une année, et évolution comparant deux périodes. */
export const MIN_VENTES_ANNEE = 5;
export const MIN_VENTES_EVOLUTION = 10;
