// Indicateurs et synthèse automatique d'une étude de marché (règles simples, sans IA).
import type { AnalyseDVF } from "./dvf";
import type { Logements, PopulationHistorique, Revenus } from "../sources/insee";
import type { ParcDPE } from "../sources/dpeCommune";
import type { LoyersCommune } from "../sources/loyers";

export interface DonneesSecteur {
  dvf: AnalyseDVF;
  population: number | null;
  historique: PopulationHistorique[];
  logements: Logements | null;
  revenus: Revenus | null;
  dpe: ParcDPE | null;
  loyers: LoyersCommune | null;
  marchands: number | null;
}

export interface Rendement { type: "Appartement" | "Maison"; loyerM2: number; prixM2: number; brut: number }

/** Rendement locatif brut : loyer au m² × 12 / prix d'achat au m² (médiane DVF). */
export function rendements(d: Pick<DonneesSecteur, "dvf" | "loyers">): Rendement[] {
  const out: Rendement[] = [];
  const app = d.loyers?.parType.appartement, mai = d.loyers?.parType.maison;
  const pa = d.dvf.parType.Appartement?.mediane, pm = d.dvf.parType.Maison?.mediane;
  if (app && pa) out.push({ type: "Appartement", loyerM2: app.m2, prixM2: pa, brut: (app.m2 * 12) / pa });
  if (mai && pm) out.push({ type: "Maison", loyerM2: mai.m2, prixM2: pm, brut: (mai.m2 * 12) / pm });
  return out;
}

/** Évolution de la population entre les deux derniers points espacés d'au moins 5 ans, en % par an. */
export function croissancePopulation(h: PopulationHistorique[]): { annuelle: number; depuis: number; jusqua: number } | null {
  if (h.length < 2) return null;
  const fin = h[h.length - 1];
  const deb = [...h].reverse().find((x) => fin.annee - x.annee >= 5);
  if (!deb || !deb.population) return null;
  return { annuelle: Math.pow(fin.population / deb.population, 1 / (fin.annee - deb.annee)) - 1, depuis: deb.annee, jusqua: fin.annee };
}

export interface Signal { sens: "fort" | "faible"; texte: string; poids: number }
export interface Synthese { score: number; note: "Très favorable" | "Favorable" | "Mitigé" | "Défavorable"; signaux: Signal[] }

const p = (v: number, d = 1) => `${(v * 100).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })} %`;

/** Score du secteur pour un marchand de biens (0 à 100) et ses forces et faiblesses. */
export function synthese(d: DonneesSecteur): Synthese {
  const s: Signal[] = [];
  const evo = d.dvf.evolution.Appartement ?? d.dvf.evolution.Maison;
  if (evo?.depuis_debut != null) {
    if (evo.depuis_debut > 0.05) s.push({ sens: "fort", poids: 15, texte: `Prix en hausse de ${p(evo.depuis_debut)} entre ${evo.anneeDebut} et ${evo.anneeFin} : la revente profite du marché.` });
    else if (evo.depuis_debut < -0.05) s.push({ sens: "faible", poids: 15, texte: `Prix en baisse de ${p(-evo.depuis_debut)} entre ${evo.anneeDebut} et ${evo.anneeFin} : prudence sur les prix de revente.` });
  }
  if (evo?.un_an != null && Math.abs(evo.un_an) > 0.03)
    s.push({ sens: evo.un_an > 0 ? "fort" : "faible", poids: 5, texte: `Sur un an : ${evo.un_an > 0 ? "+" : "−"}${p(Math.abs(evo.un_an))} (${evo.anneeFin}).` });

  const ventesAn = d.dvf.parAnnee.toutes.length ? d.dvf.total / d.dvf.parAnnee.toutes.length : 0;
  const pop = d.population ?? 0;
  const liquidite = pop ? (ventesAn / pop) * 1000 : null;
  if (liquidite != null) {
    if (liquidite >= 10) s.push({ sens: "fort", poids: 15, texte: `Marché liquide : ${Math.round(ventesAn)} ventes par an, soit ${liquidite.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pour 1 000 habitants.` });
    else if (liquidite < 5) s.push({ sens: "faible", poids: 15, texte: `Peu de ventes (${Math.round(ventesAn)} par an) : délais de revente plus longs, la vélocité en pâtit.` });
  }

  for (const r of rendements(d)) {
    if (r.brut >= 0.07) s.push({ sens: "fort", poids: 10, texte: `${r.type === "Appartement" ? "Appartements" : "Maisons"} : rendement locatif brut de ${p(r.brut)}, revente possible à des investisseurs.` });
    else if (r.brut < 0.045) s.push({ sens: "faible", poids: 5, texte: `${r.type === "Appartement" ? "Appartements" : "Maisons"} : rendement brut faible (${p(r.brut)}), clientèle surtout de résidents.` });
  }

  const cr = croissancePopulation(d.historique);
  if (cr) {
    if (cr.annuelle > 0.005) s.push({ sens: "fort", poids: 15, texte: `Population en hausse de ${p(cr.annuelle, 2)} par an depuis ${cr.depuis} : la demande de logements suit.` });
    else if (cr.annuelle < -0.002) s.push({ sens: "faible", poids: 15, texte: `Population en baisse depuis ${cr.depuis} (${p(cr.annuelle, 2)} par an).` });
  }

  const l = d.logements;
  if (l && l.total) {
    const vac = l.vacants / l.total;
    if (vac > 0.1) s.push({ sens: "faible", poids: 10, texte: `Vacance élevée (${p(vac)} des logements) : vérifier la demande réelle par quartier.` });
    else if (vac < 0.06) s.push({ sens: "fort", poids: 10, texte: `Vacance faible (${p(vac)}) : marché tendu.` });
    const sec = l.secondaires / l.total;
    if (sec > 0.15) s.push({ sens: "fort", poids: 5, texte: `${p(sec, 0)} de résidences secondaires : clientèle de vacanciers et d'investisseurs en location saisonnière.` });
  }

  if (d.revenus?.tauxPauvrete != null && d.revenus.tauxPauvrete > 0.2)
    s.push({ sens: "faible", poids: 5, texte: `Taux de pauvreté de ${p(d.revenus.tauxPauvrete, 0)} : prix de revente plafonnés par le pouvoir d'achat local, cibler les budgets maîtrisés.` });

  if (d.dpe && d.dpe.total >= 100) {
    if (d.dpe.passoires.tous >= 0.1) s.push({ sens: "fort", poids: 10, texte: `${p(d.dpe.passoires.tous, 0)} de DPE F ou G : gisement de biens à rénover, achetés décotés.` });
    const anciens = d.dpe.periodes.filter((x) => x.periode === "avant 1948" || x.periode === "1948-1974").reduce((a, x) => a + x.nb, 0);
    if (anciens / d.dpe.total > 0.4) s.push({ sens: "fort", poids: 5, texte: `${p(anciens / d.dpe.total, 0)} des logements diagnostiqués datent d'avant 1975 : rénovations et divisions possibles.` });
  }

  if (d.marchands != null && pop) {
    const dens = (d.marchands / pop) * 10000;
    if (dens > 5) s.push({ sens: "faible", poids: 10, texte: `Concurrence marquée : ${d.marchands} marchands de biens déclarés (${dens.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pour 10 000 habitants).` });
    else if (dens < 2) s.push({ sens: "fort", poids: 5, texte: `Peu de marchands de biens déclarés (${d.marchands}) : concurrence limitée sur les opportunités.` });
  }

  // Score : 50 au départ, plus ou moins les poids, borné à 0-100
  const score = Math.max(0, Math.min(100, Math.round(50 + s.reduce((a, x) => a + (x.sens === "fort" ? x.poids : -x.poids), 0) / 2)));
  const note = score >= 70 ? "Très favorable" : score >= 55 ? "Favorable" : score >= 40 ? "Mitigé" : "Défavorable";
  return { score, note, signaux: s.sort((a, b) => b.poids - a.poids) };
}
