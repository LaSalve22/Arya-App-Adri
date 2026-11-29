// Import du classeur « bilan prévisionnel » (modèle bilan_previsionnel_v3.xlsx) en hypothèses de l'appli.
// Adresses des cellules : les mêmes que scripts/excel-fidelite/fill.py, qui sert à vérifier le moteur de bilan.
import type { Hypotheses, Lot, NatureLot, PosteTravaux, RegimeTVA } from "../bilan/types";
import { lireClasseur, type Classeur, type Feuille } from "./xlsx";

export interface BilanImporte {
  hypotheses: Hypotheses;
  /** Prix d'acquisition, repris comme prix affiché. */
  prix: number;
  surface: number | null;
  /** Ce qui a été lu, pour la fiche de vérification. */
  resume: string[];
  alertes: string[];
}

const FEUILLE_BP = /BP|bilan/i;
const FEUILLE_TRAVAUX = /travaux/i;

const num = (f: Feuille | undefined, a: string) => {
  const v = f?.[a];
  return typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && !isNaN(+v.replace(",", ".")) ? +v.replace(",", ".") : 0;
};
const oui = (f: Feuille | undefined, a: string) => /^oui$/i.test(String(f?.[a] ?? "").trim());

function natureDuLibelle(l: string): NatureLot | undefined {
  if (/garage|box/i.test(l)) return "Garage";
  if (/parking|stationnement/i.test(l)) return "Parking";
  if (/terrain|parcelle/i.test(l)) return "Terrain";
  if (/local|commerce|bureau/i.test(l)) return "Local";
  if (/maison|villa/i.test(l)) return "Maison";
  if (/appart|studio|\bT\d\b|duplex/i.test(l)) return "Appartement";
  return undefined;
}

export function trouverFeuilles(c: Classeur) {
  const noms = Object.keys(c);
  const bp = noms.find((n) => FEUILLE_BP.test(n) && !FEUILLE_TRAVAUX.test(n));
  const bt = noms.find((n) => FEUILLE_TRAVAUX.test(n));
  return { bp: bp ? c[bp] : undefined, bt: bt ? c[bt] : undefined };
}

/** Convertit un classeur lu en hypothèses, à partir des hypothèses par défaut de l'appli. */
export function bilanDepuisClasseur(c: Classeur, base: Hypotheses): BilanImporte {
  const { bp, bt } = trouverFeuilles(c);
  if (!bp) throw new Error("Feuille « BP en phase faisabilité » introuvable : ce classeur ne suit pas le modèle de bilan prévisionnel.");
  const h: Hypotheses = structuredClone(base);
  const alertes: string[] = [];
  const t = h.travaux;

  if (bt) {
    t.surfaceTotale = num(bt, "F4");
    t.surfaceCarrez = num(bt, "F5");
    const poste = (p: PosteTravaux, ligne: number, lignePct: number) => {
      p.montantTTC = num(bt, `E${ligne}`);
      p.tauxTVA = num(bt, `F${ligne}`) || p.tauxTVA;
      p.pctRenove = num(bt, `D${lignePct}`);
    };
    const go = t.grosOeuvre;
    [go.fondations, go.structure, go.facades].forEach((p, k) => poste(p, [7, 10, 13][k], [7, 10, 13][k]));
    const so = t.secondOeuvre;
    [so.huisseries, so.cloisons, so.sanitaires, so.chauffage, so.electricite, so.planchers].forEach((p, k) =>
      poste(p, [17, 20, 23, 26, 29, 32][k], [18, 21, 24, 27, 30, 33][k]),
    );
    t.honorairesTechniques.montantTTC = num(bt, "E37");
    t.raccordements.montantTTC = num(bt, "E40");
    t.voirie.montantTTC = num(bt, "E44");
    t.surelevation = num(bt, "E47");
    t.extension = num(bt, "E49");
  } else alertes.push("Feuille « Budget travaux » absente : travaux à saisir dans l'appli.");

  h.prixAcquisition = num(bp, "D6");
  h.indemniteEviction = num(bp, "D7");
  // Taux de notaire de l'Excel, s'il a été calculé
  const notaire = num(bp, "D8");
  if (h.prixAcquisition > 0 && notaire > 0) h.tauxNotaire = Math.round((notaire / h.prixAcquisition) * 10000) / 10000;
  h.apporteurAffaires = num(bp, "D9");
  h.ameublement = num(bp, "D15");
  h.honorairesGestion = num(bp, "D21");
  h.fraisComptabilite = num(bp, "D22");
  h.fraisJustice = num(bp, "D23");
  const ff = num(bp, "D26");
  h.financement = { ...h.financement, fraisFinanciersManuels: ff > 0 ? ff : h.financement.fraisFinanciersManuels };
  h.gfa = num(bp, "D27");
  h.assuranceDO = num(bp, "D28");
  h.honorairesVente = num(bp, "D31");

  const lots: Lot[] = [];
  for (let r = 34; r <= 38; r++) {
    const bas = num(bp, `B${r}`), haut = num(bp, `C${r}`);
    if (!bas && !haut) continue;
    const libelle = String(bp[`A${r}`] ?? `Lot ${lots.length + 1}`).replace(/^exemple\s*:\s*/i, "").trim() || `Lot ${lots.length + 1}`;
    const surface = Number(libelle.match(/(\d+(?:[.,]\d+)?)\s*m[²2]/i)?.[1].replace(",", ".")) || undefined;
    lots.push({ libelle, nature: natureDuLibelle(libelle), surface, prixDown: bas || haut, prixTop: haut || bas, tva: 0, prixManuel: true });
  }
  if (lots.length) h.lots = lots;
  else alertes.push("Aucun prix de vente dans les lots (lignes 34 à 38) : revente à estimer dans l'appli.");

  const regime: RegimeTVA = oui(bp, "B47") ? "marge" : oui(bp, "B46") ? "exoneration" : "total";
  h.regimeTVA = regime;
  if (!h.prixAcquisition) alertes.push("Prix d'acquisition vide (case D6).");

  const libRegime = { marge: "TVA sur marge", exoneration: "exonération de TVA", total: "TVA sur le prix total", auto: "automatique" }[regime];
  const travauxTTC = [...Object.values(t.grosOeuvre), ...Object.values(t.secondOeuvre)].reduce((s, p) => s + p.montantTTC, 0);
  return {
    hypotheses: h,
    prix: h.prixAcquisition,
    surface: t.surfaceCarrez || t.surfaceTotale || null,
    resume: [
      `Prix d'acquisition : ${h.prixAcquisition.toLocaleString("fr-FR")} €`,
      `Travaux gros et second œuvre : ${travauxTTC.toLocaleString("fr-FR")} € TTC`,
      `${lots.length} lot${lots.length > 1 ? "s" : ""} en revente`,
      `Régime : ${libRegime}`,
    ],
    alertes,
  };
}

export async function importerBilanExcel(octets: ArrayBuffer | Uint8Array, base: Hypotheses): Promise<BilanImporte> {
  return bilanDepuisClasseur(await lireClasseur(octets), base);
}
