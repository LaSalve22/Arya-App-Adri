import { describe, expect, it } from "vitest";
import { hypothesesParDefaut } from "./defaut";
import { calculerResidencePrincipale, mensualite, optionsRPParDefaut } from "./residence";
import { dossierBancaire, demandeParDefaut, emprunteurVide, profilFinancierVide, simuler, type ProfilFinancier } from "./dossierBancaire";

const le = new Date("2026-12-01");
const profil = (p: Partial<ProfilFinancier> = {}): ProfilFinancier => ({
  ...profilFinancierVide(),
  emprunteurs: [{ ...emprunteurVide(), nom: "Emprunteur Test", naissance: "1996-04-01", profession: "Commercial", contrat: "cdi", embauche: "2020-01", revenusNetsAnnuels: 30000 }],
  epargne: 20000,
  ...p,
});
const options = { ...optionsRPParDefaut(), apport: 10000, dureePretAns: 25, tauxPret: 0.035, tauxAssurance: 0.003 };
const rp = () => calculerResidencePrincipale({ ...hypothesesParDefaut(), prixAcquisition: 100000 }, options);

describe("simulation de prêt", () => {
  it("sans différé : mensualité classique plus assurance", () => {
    const s = simuler(100000, 0.035, 0.003, 300, 0, "partiel", 2500, 0);
    expect(s.mensualite).toBeCloseTo(mensualite(100000, 0.035, 300) + 25, 6);
    expect(s.endettement).toBeCloseTo(s.mensualite / 2500, 6);
  });
  it("différé partiel : intérêts seuls puis amortissement sur la durée restante, coût plus élevé", () => {
    const sans = simuler(100000, 0.035, 0.003, 300, 0, "partiel", 2500, 0);
    const avec = simuler(100000, 0.035, 0.003, 300, 12, "partiel", 2500, 0);
    expect(avec.mensualiteDiffere).toBeCloseTo(100000 * 0.035 / 12 + 25, 6);
    expect(avec.mensualite).toBeGreaterThan(sans.mensualite);
    expect(avec.coutCredit).toBeGreaterThan(sans.coutCredit);
    const total = simuler(100000, 0.035, 0.003, 300, 12, "total", 2500, 0);
    expect(total.mensualiteDiffere).toBeCloseTo(25, 6);
    expect(total.mensualite).toBeGreaterThan(avec.mensualite);
  });
});

describe("dossier bancaire", () => {
  it("endettement avant et après, reste à vivre, simulations 25/20/15 ans", () => {
    const d = dossierBancaire(profil({ logement: { statut: "proprietaire", loyer: 0, mensualite: 277, crd: 54000, conserve: true, description: "" } }), rp(), options, demandeParDefaut(), { le });
    expect(d.revenusMensuels).toBe(2500);
    expect(d.endettementAvant).toBeCloseTo(277 / 2500, 6);
    expect(d.endettementApres).toBeCloseTo((277 + d.mensualiteProjet) / 2500, 6);
    expect(d.resteAVivre).toBeCloseTo(2500 - 277 - d.mensualiteProjet, 6);
    expect(d.simulations.map((s) => s.dureeMois)).toEqual([300, 240, 180]);
    expect(d.simulations[2].mensualite).toBeGreaterThan(d.simulations[0].mensualite);
    expect(d.manquants).toEqual([]);
  });
  it("70 % des loyers des biens détenus s'ajoutent aux revenus, compensation affichée", () => {
    const d = dossierBancaire(profil({ biensLocatifs: [{ libelle: "T2", loyerMensuel: 1000, mensualite: 600, crd: 90000 }] }), rp(), options, demandeParDefaut(), { le });
    expect(d.loyersRetenus).toBe(700);
    expect(d.revenusRetenus).toBe(3200);
    expect(d.compensationBiens).toEqual({ loyers70: 700, mensualites: 600, solde: 100 });
    expect(d.forts.some((f) => /autofinancé/.test(f.texte))).toBe(true);
  });
  it("points forts et faibles aux bons seuils", () => {
    const ok = dossierBancaire(profil(), rp(), options, demandeParDefaut(), { le, prixM2: 1500, medianeM2: 2000, travauxDetailles: true });
    expect(ok.forts.map((f) => f.texte).join(" ")).toMatch(/CDI.*6 ans/);
    expect(ok.forts.some((f) => /sous la médiane/.test(f.texte))).toBe(true);
    expect(ok.forts.some((f) => /35 %/.test(f.texte))).toBe(true);
    const fragile = dossierBancaire(
      profil({ emprunteurs: [{ ...emprunteurVide(), nom: "X", contrat: "cdd", revenusNetsAnnuels: 12000 }], epargne: 10000, incidents: true, credits: [{ libelle: "Auto", mensualite: 200, crd: 5000, consommation: true }] }),
      rp(), options, demandeParDefaut(), { le },
    );
    const f = fragile.faibles.map((x) => x.texte).join(" ");
    expect(f).toMatch(/au-dessus de 35 %/);
    expect(f).toMatch(/CDD/);
    expect(f).toMatch(/Incidents/);
    expect(f).toMatch(/consommation/);
    expect(f).toMatch(/Épargne résiduelle faible/);
    expect(fragile.faibles.every((x) => x.parade)).toBe(true);
    expect(fragile.manquants).toEqual(expect.arrayContaining(["date de naissance de X"]));
  });
  it("ajustement des revenus pour le projet", () => {
    const d = dossierBancaire(profil(), rp(), options, { ...demandeParDefaut(), revenusMensuelsProjet: 4000 }, { le });
    expect(d.revenusMensuels).toBe(4000);
  });
});
