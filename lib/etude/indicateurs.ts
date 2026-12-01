// Indicateurs et synthèse automatique d'une étude de marché (règles simples, sans IA).
import type { AnalyseDVF } from "./dvf";
import type { Logements, PopulationHistorique, Revenus } from "../sources/insee";
import type { ParcDPE } from "../sources/dpeCommune";
import type { LoyersCommune } from "../sources/loyers";
import { rendementSegment, TRAVAUX_PAR_DEFAUT, type RendementSegment } from "./rendement";

export interface DonneesSecteur {
  dvf: AnalyseDVF;
  population: number | null;
  historique: PopulationHistorique[];
  logements: Logements | null;
  revenus: Revenus | null;
  dpe: ParcDPE | null;
  loyers: LoyersCommune | null;
  /** Marchands de biens déclarés dans la commune (ou les communes) étudiée(s). */
  marchands: number | null;
  /** Marchands de biens du bassin (rayon de 20 km ou EPCI). */
  marchandsBassin?: { total: number; portee: "rayon" | "epci"; rayon: number | null } | null;
  /** Évolution annuelle de la population de l'EPCI. */
  croissanceBassin?: number | null;
  travauxM2?: number;
}

/** Rendement réaliste par type : segment habitable, et achat à rénover + travaux (voir rendement.ts). */
export function rendements(d: Pick<DonneesSecteur, "dvf" | "loyers">, travauxM2 = TRAVAUX_PAR_DEFAUT): RendementSegment[] {
  const out: RendementSegment[] = [];
  const types = [["Maison", "maison"], ["Appartement", "appartement"]] as const;
  for (const [t, cle] of types) {
    const l = d.loyers?.parType[cle];
    const seg = d.dvf.segments?.[t];
    if (l && seg?.ensemble) out.push(rendementSegment(t, l, seg, travauxM2));
  }
  return out;
}

// ——— Liquidité ———

export const SEUIL_MARCHE_ETROIT = 10;
export const SEUIL_MARCHE_LIQUIDE = 30;
export const ROTATION_LIQUIDE = 0.02;

export interface Liquidite {
  /** Ventes de logements (maisons et appartements) par an : l'indicateur de profondeur du marché. */
  logementsAn: number;
  maisonsAn: number;
  appartementsAn: number;
  /** Terrains, garages et locaux : affichés à part, hors liquidité. */
  autresAn: number;
  /** Ventes de logements par an / parc de logements (INSEE). */
  rotation: number | null;
  niveau: "etroit" | "moyen" | "liquide";
  libelle: string;
}

export function liquidite(dvf: AnalyseDVF, parcLogements: number | null): Liquidite {
  const v = dvf.ventesParAn;
  const logementsAn = v?.logements ?? 0;
  const rotation = parcLogements ? logementsAn / parcLogements : null;
  const niveau = logementsAn < SEUIL_MARCHE_ETROIT ? "etroit"
    : logementsAn >= SEUIL_MARCHE_LIQUIDE && (rotation == null || rotation >= ROTATION_LIQUIDE) ? "liquide" : "moyen";
  const libelle = niveau === "etroit" ? "Marché étroit, délai de revente à anticiper"
    : niveau === "liquide" ? "Marché liquide" : "Marché d'activité moyenne, revente en quelques mois";
  return {
    logementsAn, maisonsAn: v?.maisons ?? 0, appartementsAn: v?.appartements ?? 0,
    autresAn: (v?.terrains ?? 0) + (v?.dependances ?? 0) + (v?.locaux ?? 0),
    rotation, niveau, libelle,
  };
}

// ——— Couverture des DPE ———

export const COUVERTURE_DPE_MIN = 0.2;

export interface CouvertureDPE {
  nb: number;
  parc: number | null;
  /** DPE / logements recensés. */
  couverture: number | null;
  /** Part des DPE d'avant 1975. */
  anciens: number;
  alertes: string[];
  /** Assez de DPE pour en tirer un signal (couverture ≥ 20 % et au moins 30 DPE). */
  exploitable: boolean;
}

export function couvertureDPE(dpe: ParcDPE | null, parc: number | null): CouvertureDPE | null {
  if (!dpe) return null;
  const couverture = parc ? dpe.total / parc : null;
  const anciensNb = dpe.periodes.filter((x) => x.periode === "avant 1948" || x.periode === "1948-1974").reduce((a, x) => a + x.nb, 0);
  const anciens = dpe.total ? anciensNb / dpe.total : 0;
  const alertes: string[] = [];
  if (couverture != null && couverture < COUVERTURE_DPE_MIN)
    alertes.push(`Les ${dpe.total} DPE ne couvrent que ${pc(couverture, 0)} des ${parc} logements : les étiquettes ne représentent pas tout le parc.`);
  if (dpe.total < 30) alertes.push(`Seulement ${dpe.total} DPE : répartition des étiquettes peu fiable.`);
  if (anciens > 0.4 && dpe.passoires.tous < 0.1)
    alertes.push("Parc ancien (plus de 40 % d'avant 1975) mais moins de 10 % de F/G : les DPE récents sous-représentent les passoires, la part réelle est probablement plus élevée.");
  return { nb: dpe.total, parc, couverture, anciens, alertes, exploitable: dpe.total >= 30 && (couverture == null || couverture >= COUVERTURE_DPE_MIN) };
}

// ——— Confiance ———

export interface Confiance { niveau: "faible" | "moyen" | "eleve"; libelle: string; raison: string }

export function confiance(dvf: AnalyseDVF): Confiance {
  const v = dvf.ventesParAn;
  const an = v?.logements ?? 0;
  const total = Math.round(an * (v?.duree ?? 0));
  const raison = `${an.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ventes de logements par an, ${total} sur la période`;
  if (an < SEUIL_MARCHE_ETROIT || total < 30) return { niveau: "faible", libelle: "Confiance faible", raison };
  if (an < 25) return { niveau: "moyen", libelle: "Confiance moyenne", raison };
  return { niveau: "eleve", libelle: "Confiance élevée", raison };
}

const pc = (v: number, d = 1) => `${(v * 100).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })} %`;

/** Évolution de la population entre les deux derniers points espacés d'au moins 5 ans, en % par an. */
export function croissancePopulation(h: PopulationHistorique[]): { annuelle: number; depuis: number; jusqua: number } | null {
  if (h.length < 2) return null;
  const fin = h[h.length - 1];
  const deb = [...h].reverse().find((x) => fin.annee - x.annee >= 5);
  if (!deb || !deb.population) return null;
  return { annuelle: Math.pow(fin.population / deb.population, 1 / (fin.annee - deb.annee)) - 1, depuis: deb.annee, jusqua: fin.annee };
}

export interface Signal { sens: "fort" | "faible"; texte: string; poids: number }
export interface Synthese {
  score: number;
  note: "Très favorable" | "Favorable" | "Mitigé" | "Défavorable";
  signaux: Signal[];
  confiance?: Confiance;
  /** Le score a été plafonné (marché étroit). */
  plafond?: number | null;
}

export const PLAFOND_MARCHE_ETROIT = 55;

const p = pc;
const nb = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: v < 10 ? 1 : 0 });
const nom = (t: "Maison" | "Appartement") => (t === "Appartement" ? "Appartements" : "Maisons");

/**
 * Score du secteur pour un marchand de biens (0 à 100) : 50 au départ, plus ou moins les poids des signaux.
 * La profondeur du marché et l'écart entre biens à rénover et biens habitables pèsent le plus ;
 * les petits échantillons sont pénalisés et un marché étroit est plafonné à 55.
 */
export function synthese(d: DonneesSecteur): Synthese {
  const s: Signal[] = [];
  const parc = d.logements?.total ?? null;
  const liq = liquidite(d.dvf, parc);
  const conf = confiance(d.dvf);

  // 1. Profondeur du marché (ventes de logements par an, en valeur absolue)
  const L = liq.logementsAn;
  const rot = liq.rotation != null ? `, rotation de ${p(liq.rotation)} du parc par an` : "";
  if (L < 5) s.push({ sens: "faible", poids: 20, texte: `Marché étroit, délai de revente à anticiper : ${nb(L)} ventes de logements par an${rot}.` });
  else if (L < SEUIL_MARCHE_ETROIT) s.push({ sens: "faible", poids: 12, texte: `Marché étroit, délai de revente à anticiper : ${nb(L)} ventes de logements par an${rot}.` });
  else if (liq.niveau === "liquide") s.push({ sens: "fort", poids: L >= 100 ? 20 : 12, texte: `Marché liquide : ${nb(L)} ventes de logements par an${rot}.` });
  else if (L >= 20) s.push({ sens: "fort", poids: 5, texte: `Marché d'activité moyenne : ${nb(L)} ventes de logements par an${rot}.` });

  // 2. Écart entre segment à rénover et segment habitable : la marge potentielle d'une rénovation
  const ecarts = (["Maison", "Appartement"] as const)
    .map((t) => ({ t, seg: d.dvf.segments?.[t] }))
    .filter((x) => x.seg?.forme === "segmente" && x.seg.ecart != null)
    .sort((a, b) => b.seg!.ecart! - a.seg!.ecart!);
  const e = ecarts[0];
  if (e) {
    const g = e.seg!;
    const txt = `${nom(e.t)} : à rénover vers ${nb(Math.round(g.aRenover!.mediane))} €/m² contre ${nb(Math.round(g.habitable!.mediane))} €/m² en état habitable (× ${g.ecart!.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}) : marge de rénovation possible.`;
    if (g.ecart! >= 1.8) s.push({ sens: "fort", poids: 15, texte: txt });
    else if (g.ecart! >= 1.5) s.push({ sens: "fort", poids: 8, texte: txt });
  }

  // 3. Rendement réaliste (segment habitable)
  for (const r of rendements(d, d.travauxM2)) {
    if (r.brutHabitable == null) continue;
    const fragile = r.mailleFragile ? " (loyer estimé hors commune, à confirmer)" : "";
    if (r.brutHabitable >= 0.07) s.push({ sens: "fort", poids: 8, texte: `${nom(r.type)} habitables : rendement brut de ${p(r.brutHabitable)}${fragile}, revente possible à des investisseurs.` });
    else if (r.brutHabitable >= 0.055) s.push({ sens: "fort", poids: 4, texte: `${nom(r.type)} habitables : rendement brut de ${p(r.brutHabitable)}${fragile}.` });
    else if (r.brutHabitable < 0.045) s.push({ sens: "faible", poids: 6, texte: `${nom(r.type)} : rendement brut faible (${p(r.brutHabitable)}), clientèle surtout de résidents.` });
  }

  // 4. Dynamique des prix : seulement sur des échantillons suffisants
  for (const t of ["Appartement", "Maison"] as const) {
    const evo = d.dvf.evolution?.[t];
    if (evo?.depuis_debut == null) continue;
    if (evo.depuis_debut > 0.05) s.push({ sens: "fort", poids: 8, texte: `${nom(t)} : prix en hausse de ${p(evo.depuis_debut)} entre ${evo.anneeDebut} et ${evo.anneeFin}.` });
    else if (evo.depuis_debut < -0.05) s.push({ sens: "faible", poids: 8, texte: `${nom(t)} : prix en baisse de ${p(-evo.depuis_debut)} entre ${evo.anneeDebut} et ${evo.anneeFin} : prudence sur la revente.` });
    break;
  }

  // 5. Démographie de la commune et du bassin
  const cr = croissancePopulation(d.historique);
  if (cr) {
    if (cr.annuelle > 0.005) s.push({ sens: "fort", poids: 6, texte: `Population en hausse de ${p(cr.annuelle, 2)} par an depuis ${cr.depuis}.` });
    else if (cr.annuelle < -0.002) s.push({ sens: "faible", poids: 6, texte: `Population en baisse depuis ${cr.depuis} (${p(cr.annuelle, 2)} par an).` });
  }
  if (d.croissanceBassin != null) {
    if (d.croissanceBassin > 0.005) s.push({ sens: "fort", poids: 4, texte: `Bassin (intercommunalité) en croissance : ${p(d.croissanceBassin, 2)} par an.` });
    else if (d.croissanceBassin < -0.002) s.push({ sens: "faible", poids: 4, texte: `Bassin (intercommunalité) en recul : ${p(d.croissanceBassin, 2)} par an.` });
  }

  // 6. Vacance, résidences secondaires, revenus
  const l = d.logements;
  if (l && l.total) {
    const vac = l.vacants / l.total;
    if (vac > 0.1) s.push({ sens: "faible", poids: 6, texte: `Vacance élevée (${p(vac)} des logements) : vérifier la demande réelle.` });
    else if (vac < 0.06) s.push({ sens: "fort", poids: 4, texte: `Vacance faible (${p(vac)}) : marché tendu.` });
    const sec = l.secondaires / l.total;
    if (sec > 0.15) s.push({ sens: "fort", poids: 3, texte: `${p(sec, 0)} de résidences secondaires : clientèle de vacanciers et d'investisseurs.` });
  }
  if (d.revenus?.tauxPauvrete != null && d.revenus.tauxPauvrete > 0.2)
    s.push({ sens: "faible", poids: 4, texte: `Taux de pauvreté de ${p(d.revenus.tauxPauvrete, 0)} : prix de revente plafonnés par le pouvoir d'achat local.` });

  // 7. Passoires : seulement si les DPE couvrent assez le parc
  const cdpe = couvertureDPE(d.dpe, parc);
  if (d.dpe && cdpe?.exploitable && d.dpe.passoires.tous >= 0.1)
    s.push({ sens: "fort", poids: 4, texte: `${p(d.dpe.passoires.tous, 0)} de DPE F ou G : gisement de biens à rénover, achetés décotés.` });

  // 8. Concurrence : sur le bassin si connue, sinon sur la commune
  const mb = d.marchandsBassin;
  if (mb) {
    const ou = mb.portee === "rayon" ? `dans un rayon de ${mb.rayon} km` : "dans l'intercommunalité";
    if (mb.total >= 15) s.push({ sens: "faible", poids: 6, texte: `Concurrence présente : ${mb.total} marchands de biens ${ou}.` });
    else if (mb.total <= 3) s.push({ sens: "fort", poids: 3, texte: `Peu de marchands de biens ${ou} (${mb.total}).` });
  } else if (d.marchands != null && d.population) {
    const dens = (d.marchands / d.population) * 10000;
    if (dens > 5) s.push({ sens: "faible", poids: 6, texte: `Concurrence marquée : ${d.marchands} marchands de biens déclarés (${dens.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pour 10 000 habitants).` });
  }

  // 9. Petit échantillon : les indicateurs reposent sur peu de ventes
  const totalLogements = Math.round(L * (d.dvf.ventesParAn?.duree ?? 0));
  if (totalLogements < 30) s.push({ sens: "faible", poids: 5, texte: `Petit échantillon : ${totalLogements} ventes de logements sur la période, les prix médians sont indicatifs.` });

  const brut = Math.round(50 + s.reduce((a, x) => a + (x.sens === "fort" ? x.poids : -x.poids), 0));
  const plafond = L < SEUIL_MARCHE_ETROIT ? PLAFOND_MARCHE_ETROIT : null;
  const score = Math.max(0, Math.min(plafond ?? 100, brut));
  const note = score >= 70 ? "Très favorable" : score >= 55 ? "Favorable" : score >= 40 ? "Mitigé" : "Défavorable";
  return { score, note, signaux: s.sort((a, b) => b.poids - a.poids), confiance: conf, plafond: plafond != null && brut > plafond ? plafond : null };
}
