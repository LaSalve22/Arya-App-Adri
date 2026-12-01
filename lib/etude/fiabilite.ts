// « Fiabilité des données » d'une étude : ce qui repose sur peu de ventes, sur une estimation hors commune,
// sur des DPE peu représentatifs, ou sur une source indisponible. Pur, utilisable côté navigateur et PDF.
import type { AnalyseDVF } from "./dvf";
import { MIN_VENTES_ANNEE } from "./libelles";
import type { CouvertureDPE, Liquidite } from "./indicateurs";
import type { RendementSegment } from "./rendement";

export interface Drapeau { gravite: "alerte" | "info"; texte: string }

export interface EntreesFiabilite {
  dvf: AnalyseDVF;
  liquidite: Liquidite | null;
  rendements: RendementSegment[];
  dpe: CouvertureDPE | null;
  /** Portée de la recherche de concurrence ; null si elle a échoué. */
  concurrence: { portee: "rayon" | "epci"; rayon: number | null } | null;
  /** Sources indisponibles au moment de l'étude (ex. « Carte des loyers : service injoignable »). */
  erreurs: string[];
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomType = (t: "Maison" | "Appartement") => (t === "Maison" ? "Maisons" : "Appartements");

export function fiabilite(e: EntreesFiabilite): Drapeau[] {
  const d: Drapeau[] = [];
  const { dvf } = e;

  if (e.liquidite && e.liquidite.niveau === "etroit")
    d.push({ gravite: "alerte", texte: `Marché étroit (${e.liquidite.logementsAn.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ventes de logements par an) : chaque médiane repose sur peu de ventes.` });

  for (const t of ["Maison", "Appartement"] as const) {
    const n = dvf.parType[t]?.nb ?? 0;
    if (!n) continue;
    if (n < 30) d.push({ gravite: "alerte", texte: `${nomType(t)} : ${n} ventes sur la période, prix médian indicatif.` });
    const seg = dvf.segments?.[t];
    if (seg?.forme === "segmente") {
      const petits = [["à rénover", seg.aRenover], ["à rafraîchir", seg.aRafraichir], ["habitable", seg.habitable]]
        .filter(([, s]) => s && (s as { nb: number }).nb < 5).map(([l, s]) => `${l} (${(s as { nb: number }).nb})`);
      if (petits.length) d.push({ gravite: "alerte", texte: `${nomType(t)} : segments de moins de 5 ventes : ${petits.join(", ")}.` });
    } else if (seg?.forme === "insuffisant" && n >= 3)
      d.push({ gravite: "info", texte: `${nomType(t)} : trop peu de ventes pour séparer biens à rénover et biens habitables.` });
    const faibles = (dvf.parAnnee[t] ?? []).filter((a) => a.nb < MIN_VENTES_ANNEE).map((a) => `${a.annee} (${a.nb})`);
    if (faibles.length) d.push({ gravite: "info", texte: `${nomType(t)} : moins de ${MIN_VENTES_ANNEE} ventes en ${faibles.join(", ")}, médiane glissante sur 3 ans à la place.` });
    const evo = dvf.evolution?.[t];
    if (evo?.raisonDepuis && n >= 5) d.push({ gravite: "info", texte: `${nomType(t)} : évolution des prix non calculée, ${evo.raisonDepuis}.` });
  }

  for (const t of ["Maison", "Appartement"] as const) {
    if ((dvf.parType[t]?.nb ?? 0) >= 5 && !e.rendements.some((r) => r.type === t))
      d.push({ gravite: "alerte", texte: `Loyer des ${nomType(t).toLowerCase()} indisponible : pas de rendement calculé pour ce type.` });
  }
  for (const r of e.rendements) {
    if (r.mailleFragile) d.push({ gravite: "alerte", texte: `Loyer des ${nomType(r.type).toLowerCase()} estimé hors de la commune ou sur peu d'annonces : rendement indicatif.` });
  }

  for (const a of e.dpe?.alertes ?? []) d.push({ gravite: "alerte", texte: `DPE : ${a}` });

  d.push({ gravite: "info", texte: "Année de construction des biens vendus non publiée dans DVF : la segmentation à rénover / habitable repose sur les prix au m² seuls." });

  if (e.concurrence?.portee === "rayon") d.push({ gravite: "info", texte: `Concurrence comptée dans un rayon de ${e.concurrence.rayon} km autour du centre de la commune.` });
  else if (e.concurrence?.portee === "epci") d.push({ gravite: "info", texte: "Concurrence comptée sur l'intercommunalité (recherche par rayon indisponible)." });
  else d.push({ gravite: "alerte", texte: "Concurrence du bassin indisponible : seuls les marchands de biens de la commune sont comptés." });

  const fin = dvf.periode?.fin;
  if (fin && +fin.slice(5, 7) < 12)
    d.push({ gravite: "info", texte: `Année ${fin.slice(0, 4)} incomplète : ventes publiées jusqu'en ${MOIS[+fin.slice(5, 7) - 1]}, volumes ramenés à l'année.` });

  for (const x of e.erreurs) d.push({ gravite: "alerte", texte: `Source indisponible : ${x}.` });
  return d;
}
