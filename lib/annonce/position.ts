// Choix du point d'analyse d'une annonce importée : adresse choisie, adresse tapée, position de l'annonce, centre de la commune.
// Une adresse saisie mais introuvable n'est jamais ignorée en silence.
import type { Adresse } from "../sources/geo";

export type SourcePosition = "adresse" | "rue" | "annonce" | "commune";

export type Position =
  | { ok: true; lon: number; lat: number; insee: string; label: string | null; approx: boolean; source: SourcePosition }
  | { ok: false; erreur: string };

export interface EntreePosition {
  /** Proposition choisie dans la liste de suggestions. */
  choisie: Adresse | null;
  /** Texte du champ adresse. */
  texte: string;
  /** Résultats du géocodage du texte tapé sans choix dans la liste. */
  trouvees: Adresse[];
  /** Position fournie par l'annonce (souvent approchée). */
  annonce: { lon: number; lat: number } | null;
  /** Centre de la commune de l'annonce. */
  commune: Adresse | null;
}

/** Une adresse précise ou une rue : mieux que le centre de la commune. */
export const estLocalisante = (a: Adresse) => a.type === "housenumber" || a.type === "street" || a.type === "locality";

export const MESSAGE_INTROUVABLE = "Adresse introuvable : choisis une proposition dans la liste, ou vide le champ pour analyser au centre de la commune.";
export const MESSAGE_COMMUNE = "Commune introuvable en Occitanie : précise la ville, le code postal ou l'adresse.";

const depuis = (a: Adresse, source: SourcePosition): Position => ({
  ok: true, lon: a.lon, lat: a.lat, insee: a.codeInsee, label: a.label, approx: a.type !== "housenumber", source,
});

export function positionAnalyse(e: EntreePosition): Position {
  if (e.choisie) return depuis(e.choisie, e.choisie.type === "housenumber" ? "adresse" : estLocalisante(e.choisie) ? "rue" : "commune");
  if (e.texte.trim()) {
    const t = e.trouvees.find((a) => a.type === "housenumber") ?? e.trouvees.find(estLocalisante);
    return t ? depuis(t, t.type === "housenumber" ? "adresse" : "rue") : { ok: false, erreur: MESSAGE_INTROUVABLE };
  }
  if (!e.commune) return { ok: false, erreur: MESSAGE_COMMUNE };
  if (e.annonce) return { ok: true, ...e.annonce, insee: e.commune.codeInsee, label: null, approx: true, source: "annonce" };
  return { ok: true, lon: e.commune.lon, lat: e.commune.lat, insee: e.commune.codeInsee, label: null, approx: true, source: "commune" };
}
