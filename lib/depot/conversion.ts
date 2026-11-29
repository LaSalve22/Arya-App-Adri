// Conversion entre un projet de l'appli et une ligne de la table Supabase « projets ».
import type { Projet } from "../projets";
import { etapesDe, type TypeProjet } from "../pipeline";

/** Projet tel que suivi dans le pipeline : l'analyse complète plus son type et son étape. */
export interface ProjetSuivi extends Projet {
  type: TypeProjet;
  etape: string;
  archive: boolean;
  motifArchive: string | null;
  creePar: string | null;
  /** Visible seulement par son créateur (base partagée). Absent : la base n'a pas encore la colonne, ou jamais choisi. */
  prive?: boolean;
}

export interface LigneProjet {
  id: string;
  type: TypeProjet;
  titre: string;
  adresse: string | null;
  lon: number | null;
  lat: number | null;
  code_insee: string | null;
  etape: string;
  archive: boolean;
  motif_archive: string | null;
  donnees: Projet;
  bp_initial: unknown;
  cree_par: string | null;
  prive?: boolean;
  cree_le: string;
  maj_le: string;
}

const estUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** Ligne à insérer ou mettre à jour. Un identifiant local (ancien format) laisse la base en créer un. */
export function versLigne(p: ProjetSuivi): Omit<LigneProjet, "id" | "cree_le" | "maj_le" | "cree_par" | "bp_initial"> & { id?: string } {
  const { type, etape, archive, motifArchive, creePar: _c, prive, ...donnees } = p;
  return {
    ...(estUuid(p.id) ? { id: p.id } : {}),
    // Envoyé seulement s'il est connu : la base sans la colonne « prive » continue de fonctionner.
    ...(prive !== undefined ? { prive } : {}),
    type,
    titre: p.titre,
    adresse: p.adresse ?? null,
    lon: Number.isFinite(p.lon) ? p.lon : null,
    lat: Number.isFinite(p.lat) ? p.lat : null,
    code_insee: p.codeInsee ?? null,
    etape,
    archive,
    motif_archive: motifArchive,
    donnees: donnees as Projet,
  };
}

export function depuisLigne(l: LigneProjet): ProjetSuivi {
  return {
    ...l.donnees,
    id: l.id,
    titre: l.titre,
    adresse: l.adresse ?? l.donnees.adresse,
    lon: l.lon ?? l.donnees.lon,
    lat: l.lat ?? l.donnees.lat,
    codeInsee: l.code_insee ?? l.donnees.codeInsee,
    type: l.type,
    etape: l.etape,
    archive: l.archive,
    motifArchive: l.motif_archive,
    creePar: l.cree_par,
    ...(l.prive !== undefined ? { prive: l.prive } : {}),
    creeLe: l.cree_le,
    majLe: l.maj_le,
  };
}

/** Un projet du navigateur (ancien format) devient un projet suivi. */
export function suivreProjet(p: Projet, type: TypeProjet = "MDB", etape = "analyse"): ProjetSuivi {
  const x = p as Partial<ProjetSuivi>;
  const t = x.type ?? type;
  // Une étape absente du pipeline du type (ex. « analyse » pour une RP) retombe sur la première étape adaptée.
  const voulue = x.etape ?? etape;
  const e = etapesDe(t).some((s) => s.cle === voulue) ? voulue : t === "RP" ? "visite" : "repere";
  return { ...p, type: t, etape: e, archive: x.archive ?? false, motifArchive: x.motifArchive ?? null, creePar: x.creePar ?? null };
}
