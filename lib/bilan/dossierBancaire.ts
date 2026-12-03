// Dossier de demande de prêt (résidence principale) : profil emprunteur, solvabilité selon les règles HCSF,
// simulations sur plusieurs durées, différé, points forts et points faibles à préparer avant le rendez-vous.
import { mensualite, TAUX_ENDETTEMENT_MAX, type OptionsRP, type ResultatRP } from "./residence";

export type Contrat = "cdi" | "cdi_essai" | "fonctionnaire" | "cdd" | "independant" | "interim" | "retraite" | "autre";
export const LIBELLES_CONTRATS: Record<Contrat, string> = {
  cdi: "CDI", cdi_essai: "CDI en période d'essai", fonctionnaire: "Fonctionnaire titulaire", cdd: "CDD", independant: "Indépendant, chef d'entreprise",
  interim: "Intérim", retraite: "Retraité", autre: "Autre",
};

export interface Emprunteur {
  nom: string;
  /** Date de naissance AAAA-MM-JJ. */
  naissance: string;
  lieuNaissance: string;
  telephone: string;
  email: string;
  profession: string;
  employeur: string;
  contrat: Contrat;
  /** Date d'embauche AAAA-MM. */
  embauche: string;
  /** Salaire net annuel avant impôt, hors primes. */
  revenusNetsAnnuels: number;
  primesAnnuelles: number;
  /** Autres revenus réguliers par mois (pension, revenus d'activité secondaire…), hors loyers. */
  autresRevenusMensuels: number;
}

export interface BienDetenu { libelle: string; loyerMensuel: number; mensualite: number; crd: number }
export interface CreditEnCours { libelle: string; mensualite: number; crd: number; consommation: boolean }

export interface ProfilFinancier {
  emprunteurs: Emprunteur[];
  situation: string;
  enfants: number;
  adresse: string;
  epargne: number;
  epargneMensuelle: number;
  patrimoineFinancier: number;
  logement: {
    statut: "locataire" | "proprietaire" | "heberge";
    loyer: number;
    mensualite: number;
    crd: number;
    /** Le logement actuel est gardé (et mis en location) après l'achat. */
    conserve: boolean;
    description: string;
  };
  biensLocatifs: BienDetenu[];
  credits: CreditEnCours[];
  banque: string;
  clientDepuis: string;
  /** Découverts, rejets, incidents de paiement sur les 3 derniers mois. */
  incidents: boolean;
}

export const emprunteurVide = (): Emprunteur => ({
  nom: "", naissance: "", lieuNaissance: "", telephone: "", email: "", profession: "", employeur: "", contrat: "cdi", embauche: "",
  revenusNetsAnnuels: 0, primesAnnuelles: 0, autresRevenusMensuels: 0,
});
export const profilFinancierVide = (): ProfilFinancier => ({
  emprunteurs: [emprunteurVide()], situation: "Célibataire", enfants: 0, adresse: "", epargne: 0, epargneMensuelle: 0, patrimoineFinancier: 0,
  logement: { statut: "locataire", loyer: 0, mensualite: 0, crd: 0, conserve: false, description: "" },
  biensLocatifs: [], credits: [], banque: "", clientDepuis: "", incidents: false,
});
export function completerProfilFinancier(p: Partial<ProfilFinancier> | null | undefined): ProfilFinancier {
  const d = profilFinancierVide();
  if (!p) return d;
  return {
    ...d, ...p,
    emprunteurs: (p.emprunteurs?.length ? p.emprunteurs : d.emprunteurs).map((e) => ({ ...emprunteurVide(), ...e })),
    logement: { ...d.logement, ...p.logement },
    biensLocatifs: p.biensLocatifs ?? [], credits: p.credits ?? [],
  };
}

export type Structure = "nom_propre" | "indivision" | "sci";
export const LIBELLES_STRUCTURES: Record<Structure, string> = { nom_propre: "Achat en nom propre", indivision: "Achat en indivision", sci: "Achat via une SCI" };
export type Garantie = "caution" | "hypotheque" | "ppd";
export const LIBELLES_GARANTIES: Record<Garantie, string> = { caution: "Caution (Crédit Logement ou mutuelle)", hypotheque: "Hypothèque", ppd: "Privilège de prêteur de deniers" };

export interface DemandePret {
  differeMois: number;
  differeType: "partiel" | "total";
  structure: Structure;
  garantie: Garantie;
  /** Atouts du bien et de son emplacement, un par ligne. */
  atouts: string;
  /** Description libre du bien (étage, exposition, extérieur…). */
  description: string;
  /** Ajustements ponctuels pour ce projet (vides = profil). */
  revenusMensuelsProjet: number | null;
  epargneProjet: number | null;
}
export const demandeParDefaut = (): DemandePret => ({
  differeMois: 0, differeType: "partiel", structure: "nom_propre", garantie: "caution", atouts: "", description: "", revenusMensuelsProjet: null, epargneProjet: null,
});

/** Durées présentées à la banque, comme dans la trame : 25, 20 et 15 ans. */
export const DUREES_SIMULEES = [300, 240, 180];
/** Part des loyers retenue par les banques (méthode HCSF). */
export const PART_LOYERS = 0.7;

export interface Simulation {
  dureeMois: number;
  /** Mensualité pendant le différé (intérêts et assurance si partiel, assurance seule si total). */
  mensualiteDiffere: number;
  /** Mensualité amortissable, assurance comprise. */
  mensualite: number;
  assurance: number;
  coutCredit: number;
  endettement: number;
  resteAVivre: number;
}

export interface Point { texte: string; parade?: string }

export interface DossierBancaire {
  revenusMensuels: number;
  loyersRetenus: number;
  revenusRetenus: number;
  chargesAvant: number;
  chargesApres: number;
  endettementAvant: number;
  endettementApres: number;
  mensualiteProjet: number;
  resteAVivre: number;
  resteAVivreRepere: number;
  sautDeCharge: number;
  epargne: number;
  epargneApresApport: number;
  moisDeMensualites: number;
  compensationBiens: { loyers70: number; mensualites: number; solde: number } | null;
  capital: number;
  simulations: Simulation[];
  demandee: Simulation;
  forts: Point[];
  faibles: Point[];
  manquants: string[];
}

/** Âge à une date, à partir d'une date AAAA-MM-JJ. */
export function age(naissance: string, le = new Date()): number | null {
  const d = new Date(naissance);
  if (!naissance || Number.isNaN(d.getTime())) return null;
  let a = le.getFullYear() - d.getFullYear();
  if (le.getMonth() < d.getMonth() || (le.getMonth() === d.getMonth() && le.getDate() < d.getDate())) a--;
  return a;
}
/** Ancienneté en années à partir d'une date AAAA-MM. */
export function anciennete(embauche: string, le = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})/.exec(embauche);
  if (!m) return null;
  return Math.max(0, (le.getFullYear() - Number(m[1])) + (le.getMonth() + 1 - Number(m[2])) / 12);
}

/** Simulation d'un prêt avec différé (inclus dans la durée) : intérêts payés (partiel) ou capitalisés (total). */
export function simuler(capital: number, taux: number, tauxAssurance: number, dureeMois: number, differeMois: number, differeType: "partiel" | "total", revenus: number, autresCharges: number): Simulation {
  const assurance = (capital * tauxAssurance) / 12;
  const diff = Math.max(0, Math.min(differeMois, dureeMois - 12));
  const capitalAmorti = differeType === "total" ? capital * Math.pow(1 + taux / 12, diff) : capital;
  const m = mensualite(capitalAmorti, taux, dureeMois - diff);
  const mensualiteDiffere = diff ? assurance + (differeType === "partiel" ? (capital * taux) / 12 : 0) : 0;
  const total = mensualiteDiffere * diff + (m + assurance) * (dureeMois - diff);
  const mens = m + assurance;
  return {
    dureeMois, mensualiteDiffere, mensualite: mens, assurance, coutCredit: total - capital,
    endettement: revenus ? (autresCharges + mens) / revenus : 1, resteAVivre: revenus - autresCharges - mens,
  };
}

export interface ContexteDossier {
  /** Prix au m² du bien et médiane DVF du secteur, si connus. */
  prixM2?: number | null;
  medianeM2?: number | null;
  /** Les travaux sont chiffrés poste par poste (devis détaillé). */
  travauxDetailles?: boolean;
  le?: Date;
}

export function dossierBancaire(profil: ProfilFinancier, rp: ResultatRP, options: OptionsRP, demande: DemandePret, ctx: ContexteDossier = {}): DossierBancaire {
  const le = ctx.le ?? new Date();
  const emp = profil.emprunteurs.filter((e) => e.nom || e.revenusNetsAnnuels);
  const revenusProfil = emp.reduce((s, e) => s + (e.revenusNetsAnnuels + e.primesAnnuelles) / 12 + e.autresRevenusMensuels, 0);
  const revenusMensuels = demande.revenusMensuelsProjet ?? revenusProfil;
  const loyersBruts = profil.biensLocatifs.reduce((s, b) => s + b.loyerMensuel, 0);
  const loyersRetenus = loyersBruts * PART_LOYERS;
  const revenusRetenus = revenusMensuels + loyersRetenus;
  const mensBiens = profil.biensLocatifs.reduce((s, b) => s + b.mensualite, 0);
  const mensCredits = profil.credits.reduce((s, c) => s + c.mensualite, 0);
  const lg = profil.logement;
  const rpActuelle = lg.statut === "proprietaire" ? lg.mensualite : 0;
  const chargesAvant = mensBiens + mensCredits + rpActuelle;
  const chargesConservees = mensBiens + mensCredits + (lg.statut === "proprietaire" && lg.conserve ? lg.mensualite : 0);

  const capital = rp.banque.montantEmprunte;
  const dureeDemandee = Math.round(options.dureePretAns * 12);
  const sim = (d: number) => simuler(capital, options.tauxPret, options.tauxAssurance, d, demande.differeMois, demande.differeType, revenusRetenus, chargesConservees);
  const durees = [...new Set([dureeDemandee, ...DUREES_SIMULEES])].sort((a, b) => b - a);
  const simulations = durees.map(sim);
  const demandee = simulations.find((s) => s.dureeMois === dureeDemandee)!;
  const mensualiteProjet = demandee.mensualite;
  const chargesApres = chargesConservees + mensualiteProjet;
  const endettementAvant = revenusRetenus ? chargesAvant / revenusRetenus : 0;
  const endettementApres = revenusRetenus ? chargesApres / revenusRetenus : 1;
  const resteAVivre = revenusRetenus - chargesApres;
  const nbAdultes = Math.max(1, emp.length);
  const resteAVivreRepere = 800 + (nbAdultes - 1) * 400 + profil.enfants * 300;
  const ancienneCharge = lg.statut === "locataire" ? lg.loyer : lg.statut === "proprietaire" && !lg.conserve ? lg.mensualite : 0;
  const sautDeCharge = mensualiteProjet - ancienneCharge;
  const epargne = demande.epargneProjet ?? profil.epargne;
  const epargneApresApport = epargne - options.apport;
  const moisDeMensualites = mensualiteProjet ? epargneApresApport / mensualiteProjet : 0;
  const compensationBiens = profil.biensLocatifs.length ? { loyers70: loyersRetenus, mensualites: mensBiens, solde: loyersRetenus - mensBiens } : null;

  // ----- Points forts (« armes ») et points faibles, avec la parade
  const forts: Point[] = [];
  const faibles: Point[] = [];
  const eur = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} €`;
  const pc = (n: number) => `${(n * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
  for (const e of emp) {
    const anc = anciennete(e.embauche, le);
    const qui = emp.length > 1 ? `${e.nom.split(" ")[0] || "Emprunteur"} : ` : "";
    if (e.contrat === "cdi" || e.contrat === "fonctionnaire") forts.push({ texte: `${qui}${LIBELLES_CONTRATS[e.contrat]}${e.profession ? ` (${e.profession})` : ""}${anc != null && anc >= 1 ? `, ${Math.floor(anc)} an${anc >= 2 ? "s" : ""} d'ancienneté` : ""} : revenus stables.` });
    else if (e.contrat === "cdi_essai") faibles.push({ texte: `${qui}CDI en période d'essai.`, parade: "Attendre la fin de la période d'essai ou fournir une attestation de l'employeur et l'historique de carrière dans le même métier." });
    else if (e.contrat === "independant") faibles.push({ texte: `${qui}revenus d'indépendant.`, parade: "Apporter les 3 derniers bilans et avis d'imposition, montrer la progression du chiffre d'affaires." });
    else if (e.contrat === "cdd" || e.contrat === "interim") faibles.push({ texte: `${qui}contrat ${LIBELLES_CONTRATS[e.contrat]}.`, parade: "Montrer la continuité des contrats sur 2 à 3 ans dans le même secteur ; un co-emprunteur en CDI rassure." });
    if (e.primesAnnuelles > 0) forts.push({ texte: `${qui ? `${qui}primes` : "Primes"} de ${eur(e.primesAnnuelles)} par an en plus du fixe.` });
  }
  if (revenusRetenus && endettementApres <= TAUX_ENDETTEMENT_MAX) {
    const marge = (TAUX_ENDETTEMENT_MAX - endettementApres) * revenusRetenus;
    forts.push({ texte: `Taux d'endettement après projet de ${pc(endettementApres)}, sous le plafond de 35 % (${eur(marge)} de marge par mois).` });
  } else if (revenusRetenus) {
    faibles.push({ texte: `Taux d'endettement après projet de ${pc(endettementApres)}, au-dessus de 35 %.`, parade: "Allonger la durée, augmenter l'apport, solder un petit crédit ou viser une dérogation HCSF (20 % des dossiers, surtout résidence principale) en mettant en avant le reste à vivre et l'épargne." });
  }
  if (resteAVivre >= resteAVivreRepere * 1.5) forts.push({ texte: `Reste à vivre confortable : ${eur(resteAVivre)} par mois après toutes les mensualités.` });
  else if (resteAVivre < resteAVivreRepere) faibles.push({ texte: `Reste à vivre de ${eur(resteAVivre)} par mois, sous le repère de ${eur(resteAVivreRepere)}.`, parade: "Montrer un train de vie maîtrisé (relevés sans découvert) et une épargne de précaution." });
  if (moisDeMensualites >= 6) forts.push({ texte: `Épargne de ${eur(epargneApresApport)} conservée après l'apport, soit ${Math.floor(moisDeMensualites)} mois de mensualités de sécurité.` });
  else if (mensualiteProjet) faibles.push({ texte: `Épargne résiduelle faible après l'apport (${eur(Math.max(0, epargneApresApport))}).`, parade: "Garder au moins 3 à 6 mois de mensualités de côté, quitte à réduire l'apport : la banque préfère un matelas." });
  if (profil.epargneMensuelle > 0) forts.push({ texte: `Capacité d'épargne régulière de ${eur(profil.epargneMensuelle)} par mois.` });
  if (profil.patrimoineFinancier > 0) forts.push({ texte: `Patrimoine financier de ${eur(profil.patrimoineFinancier)} (placements, PEA, assurance vie).` });
  if (sautDeCharge <= 0 && mensualiteProjet) forts.push({ texte: `Pas de saut de charge : la mensualité (${eur(mensualiteProjet)}) ne dépasse pas la charge de logement actuelle (${eur(ancienneCharge)}).` });
  else if (sautDeCharge > 0 && ancienneCharge > 0 && sautDeCharge < ancienneCharge * 0.3) forts.push({ texte: `Saut de charge limité : +${eur(sautDeCharge)} par mois par rapport à la charge de logement actuelle.` });
  if (compensationBiens) {
    if (compensationBiens.solde >= 0) forts.push({ texte: `Patrimoine locatif autofinancé : 70 % des loyers (${eur(compensationBiens.loyers70)}) couvrent les mensualités (${eur(compensationBiens.mensualites)}).` });
    else faibles.push({ texte: `Patrimoine locatif en effort de ${eur(-compensationBiens.solde)} par mois (à 70 % des loyers).`, parade: "Présenter les baux, quittances et la valeur des biens : le patrimoine net reste un argument." });
  }
  if (lg.statut === "proprietaire") forts.push({ texte: `Déjà propriétaire de sa résidence principale : historique de remboursement sans incident.` });
  if (!profil.incidents) forts.push({ texte: "Tenue de compte irréprochable : pas de découvert ni d'incident de paiement." });
  else faibles.push({ texte: "Incidents ou découverts récents sur les relevés.", parade: "Attendre 3 mois de relevés propres avant de déposer le dossier." });
  const conso = profil.credits.filter((c) => c.consommation);
  if (!conso.length) forts.push({ texte: "Aucun crédit à la consommation." });
  else faibles.push({ texte: `${conso.length} crédit${conso.length > 1 ? "s" : ""} à la consommation en cours (${eur(conso.reduce((s, c) => s + c.mensualite, 0))} par mois).`, parade: "Les solder avant le dépôt si possible : ils pèsent sur l'endettement et l'image du dossier." });
  const frais = rp.notaire + rp.financement.garantie + rp.financement.dossier;
  if (options.apport >= frais) forts.push({ texte: `Apport de ${eur(options.apport)} couvrant les frais de notaire, de garantie et de dossier.` });
  else faibles.push({ texte: `Apport (${eur(options.apport)}) inférieur aux frais (${eur(frais)}).`, parade: "Les banques attendent souvent les frais en apport ; sinon, compenser par l'épargne résiduelle et un profil solide." });
  if (ctx.prixM2 && ctx.medianeM2 && ctx.prixM2 < ctx.medianeM2 * 0.95) forts.push({ texte: `Achat à ${eur(ctx.prixM2)}/m², ${pc(1 - ctx.prixM2 / ctx.medianeM2)} sous la médiane des ventes du secteur (${eur(ctx.medianeM2)}/m²) : faible risque pour la banque.` });
  if (ctx.travauxDetailles && rp.travaux > 0) forts.push({ texte: "Travaux chiffrés poste par poste : budget maîtrisé et justifiable." });
  const ages = emp.map((e) => age(e.naissance, le)).filter((a): a is number => a != null);
  if (ages.length && Math.max(...ages) + options.dureePretAns > 70) faibles.push({ texte: "Fin du prêt après 70 ans.", parade: "Réduire la durée ou prévoir une assurance adaptée." });
  if (demande.differeMois > 0) forts.push({ texte: `Différé de ${demande.differeMois} mois demandé pour couvrir la période de travaux.` });

  const manquants: string[] = [];
  if (!emp.length) manquants.push("au moins un emprunteur (nom et revenus)");
  for (const e of emp) {
    if (!e.revenusNetsAnnuels) manquants.push(`revenus de ${e.nom || "l'emprunteur"}`);
    if (!e.naissance) manquants.push(`date de naissance de ${e.nom || "l'emprunteur"}`);
    if (!e.profession) manquants.push(`profession de ${e.nom || "l'emprunteur"}`);
  }
  if (!profil.epargne && demande.epargneProjet == null) manquants.push("épargne disponible");

  return {
    revenusMensuels, loyersRetenus, revenusRetenus, chargesAvant, chargesApres, endettementAvant, endettementApres, mensualiteProjet,
    resteAVivre, resteAVivreRepere, sautDeCharge, epargne, epargneApresApport, moisDeMensualites, compensationBiens, capital,
    simulations, demandee, forts, faibles, manquants,
  };
}

/** Leviers à négocier (fiche « Leviers et armes de négociation bancaire »). */
export const LEVIERS: { libelle: string; aide?: string }[] = [
  { libelle: "Taux d'intérêt" },
  { libelle: "Taux d'assurance", aide: "délégation d'assurance possible (loi Lemoine)" },
  { libelle: "Frais de dossier" },
  { libelle: "Type de garantie", aide: "caution ou hypothèque" },
  { libelle: "Indemnités de remboursement anticipé", aide: "à zéro en cas de revente ou de remboursement par fonds propres" },
  { libelle: "Double mensualité activable", aide: "conseillé" },
  { libelle: "Report de mensualités activable", aide: "déconseillé" },
  { libelle: "Modulation des échéances" },
  { libelle: "Différé total ou partiel", aide: "durée en plus ou incluse" },
  { libelle: "Transférabilité du prêt" },
  { libelle: "Lissage, prêts gigognes, prêt aidé (PTZ, Action Logement)" },
];

export const CONTREPARTIES = [
  "Domiciliation des revenus", "Assurance emprunteur maison", "Assurance habitation", "Assurance vie ou PEA", "Compte épargne", "Forfait téléphonique",
  "Assurance auto", "Système d'alarme", "Domiciliation des comptes pro",
];

export const RAPPELS = [
  "Rester un prospect le plus longtemps possible aux yeux de la banque.",
  "Capitaliser sur ses forces, pas sur ses faiblesses.",
  "Avoir plusieurs propositions pour faire jouer la concurrence.",
  "Plus le dossier est bon, plus on peut aller loin dans la négociation.",
];
