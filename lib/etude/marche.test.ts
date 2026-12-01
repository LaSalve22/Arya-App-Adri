// Indicateurs d'étude de marché sur un petit marché réel (Fontcouverte, 11148, DVF 2021-2025) et sur des jeux synthétiques.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parserDVF, type Vente } from "../sources/dvf";
import { analyserVentes, MIN_VENTES_ANNEE } from "./dvf";
import { coupures, segmenterPrix } from "./segments";
import { coefficientNet, loyerFragile, NET_PAR_DEFAUT, rendementSegment } from "./rendement";
import { confiance, couvertureDPE, liquidite, PLAFOND_MARCHE_ETROIT, synthese, type DonneesSecteur } from "./indicateurs";
import { fiabilite } from "./fiabilite";
import { lireChomage, lireDemographie } from "../sources/insee";
import { lireEntreprisesProches } from "../sources/entreprises";
import { distanceKm, poleDuBassin } from "../sources/geo";

const fontcouverte = [2021, 2022, 2023, 2024, 2025].flatMap((a) =>
  parserDVF(readFileSync(path.join(__dirname, "__fixtures__", `dvf-11148-${a}.csv`), "utf8")));
const dvfF = analyserVentes(fontcouverte);

let n = 0;
const vente = (p: Partial<Vente>): Vente => ({
  id: String(n++), date: "2024-06-01", prix: 150000, type: "Maison", surface: 100, pieces: 4, terrain: null,
  lon: 2.69, lat: 43.17, adresse: "", parcelle: "", prixM2: 1500, ...p,
});
const maisons = (prix: number[], annee = 2024) => prix.map((m2, i) => vente({ prixM2: m2, prix: m2 * 100, date: `${annee}-0${(i % 9) + 1}-15` }));

describe("segmentation du marché", () => {
  it("jeu bimodal : deux segments séparés par un seuil entre les groupes", () => {
    const s = segmenterPrix(maisons([600, 650, 700, 720, 800, 1800, 1850, 1900, 2000, 2100]));
    expect(s.forme).toBe("segmente");
    expect(s.aRenover!.nb).toBe(5);
    expect(s.habitable!.nb).toBe(5);
    expect(s.aRenover!.mediane).toBe(700);
    expect(s.habitable!.mediane).toBe(1900);
    expect(s.seuils[0]).toBeGreaterThan(800);
    expect(s.seuils[0]).toBeLessThan(1800);
    expect(s.ecart).toBeCloseTo(1900 / 700);
  });
  it("jeu homogène : un seul marché", () => {
    const s = segmenterPrix(maisons([1500, 1550, 1600, 1650, 1700, 1750, 1800, 1850, 1900, 1950]));
    expect(s.forme).toBe("homogene");
    expect(s.habitable).toBeNull();
    expect(s.ensemble!.mediane).toBe(1725);
  });
  it("petits effectifs : pas de segmentation", () => {
    expect(segmenterPrix(maisons([500, 600, 1800, 2000, 2100])).forme).toBe("insuffisant");
    expect(coupures([1, 2, 3, 10, 11], 2)).toBeNull(); // un groupe aurait moins de 3 valeurs
    expect(coupures([1, 2, 3, 10, 11, 12], 2)).toEqual([3]);
  });
  it("Fontcouverte : biens à rénover nettement sous les biens habitables", () => {
    const s = dvfF.segments.Maison;
    expect(s.forme).toBe("segmente");
    // Données réelles : ~470 €/m² (à rénover), ~950 (à rafraîchir), ~1 660 €/m² (habitable)
    expect(s.aRenover!.mediane).toBeGreaterThan(350);
    expect(s.aRenover!.mediane).toBeLessThan(900);
    expect(s.habitable!.mediane).toBeGreaterThan(1500);
    expect(s.habitable!.mediane).toBeLessThan(2100);
    expect(s.ecart!).toBeGreaterThan(1.8);
    expect(s.aRenover!.nb + (s.aRafraichir?.nb ?? 0) + s.habitable!.nb).toBe(dvfF.parType.Maison!.nb);
  });
});

describe("liquidité", () => {
  it("Fontcouverte : 5 à 6 ventes de maisons par an, terrains et garages à part", () => {
    expect(dvfF.ventesParAn.maisons).toBeGreaterThanOrEqual(5);
    expect(dvfF.ventesParAn.maisons).toBeLessThanOrEqual(6.5);
    expect(dvfF.ventesParAn.logements).toBeLessThan(10);
    const l = liquidite(dvfF, 330);
    expect(l.niveau).toBe("etroit");
    expect(l.libelle).toBe("Marché étroit, délai de revente à anticiper");
    expect(l.libelle).not.toMatch(/liquide/);
    expect(l.logementsAn).toBe(dvfF.ventesParAn.logements);
    expect(l.rotation).toBeCloseTo(dvfF.ventesParAn.logements / 330);
  });
  it("seuils : étroit sous 10 ventes, liquide à partir de 30 avec 2 % de rotation", () => {
    const parAn = (nb: number) => analyserVentes([2022, 2023, 2024].flatMap((a) => Array.from({ length: nb }, (_, i) => vente({ date: `${a}-${String((i % 12) + 1).padStart(2, "0")}-10`, prixM2: 1500 + i }))));
    expect(liquidite(parAn(8), 400).niveau).toBe("etroit");
    expect(liquidite(parAn(20), 400).niveau).toBe("moyen");
    expect(liquidite(parAn(40), 1000).niveau).toBe("liquide");
    expect(liquidite(parAn(40), 5000).niveau).toBe("moyen"); // rotation 0,8 % : pas liquide
  });
});

describe("rendement réaliste", () => {
  const loyer = { m2: 9.5, bas: 7.8, haut: 11.5, maille: "commune", annonces: 45 };
  it("brut sur le segment habitable, environ 6 % à Fontcouverte avec un loyer de 9,5 €/m²", () => {
    const r = rendementSegment("Maison", loyer, dvfF.segments.Maison);
    expect(r.prixHabitable).toBe(dvfF.segments.Maison.habitable!.mediane);
    expect(r.brutHabitable).toBeCloseTo((9.5 * 12) / r.prixHabitable!);
    expect(r.brutHabitable!).toBeGreaterThan(0.055);
    expect(r.brutHabitable!).toBeLessThan(0.075);
    expect(r.fourchetteHabitable![0]).toBeLessThan(r.brutHabitable!);
    expect(r.fourchetteHabitable![1]).toBeGreaterThan(r.brutHabitable!);
  });
  it("achat à rénover + travaux, net inférieur au brut", () => {
    const r = rendementSegment("Maison", loyer, dvfF.segments.Maison, 1000);
    expect(r.prixRenove).toBe(dvfF.segments.Maison.aRenover!.mediane + 1000);
    expect(r.brutRenove).toBeCloseTo((9.5 * 12) / r.prixRenove!);
    expect(rendementSegment("Maison", loyer, dvfF.segments.Maison, 1200).brutRenove!).toBeLessThan(r.brutRenove!);
    expect(r.netHabitable!).toBeCloseTo(r.brutHabitable! * coefficientNet(NET_PAR_DEFAUT));
    expect(r.netRenove!).toBeLessThan(r.brutRenove!);
    expect(coefficientNet()).toBeCloseTo(1 - 1 / 12 - 0.07 - 0.15);
  });
  it("marché homogène : pas de rendement « à rénover »", () => {
    const r = rendementSegment("Maison", loyer, segmenterPrix(maisons([1500, 1550, 1600, 1650, 1700, 1750, 1800, 1850, 1900, 1950])));
    expect(r.prixRenove).toBeNull();
    expect(r.brutHabitable).toBeCloseTo(114 / 1725);
  });
  it("alerte de maille : estimation hors commune ou peu d'annonces", () => {
    expect(loyerFragile(loyer)).toBe(false);
    expect(loyerFragile({ ...loyer, maille: "maille" })).toBe(true);
    expect(loyerFragile({ ...loyer, annonces: 12 })).toBe(true);
    expect(rendementSegment("Maison", { ...loyer, annonces: 12 }, dvfF.segments.Maison).mailleFragile).toBe(true);
  });
});

describe("série par année", () => {
  it("Fontcouverte : toutes les années 2021-2025 présentes, médiane glissante quand l'année est maigre", () => {
    const a = dvfF.parAnnee.Maison;
    expect(a.map((x) => x.annee)).toEqual(["2021", "2022", "2023", "2024", "2025"]);
    for (const x of a) {
      expect(x.nb).toBeGreaterThan(0);
      if (x.nb < MIN_VENTES_ANNEE) {
        expect(x.glissante).not.toBeNull();
        expect(x.nbGlissante).toBeGreaterThanOrEqual(x.nb);
      }
    }
  });
  it("pas d'évolution sur un an ni sur la période sans effectif suffisant", () => {
    const e = dvfF.evolution.Maison;
    expect(e.un_an).toBeNull();
    expect(e.raisonUnAn).toMatch(/échantillon insuffisant/);
    expect(e.depuis_debut).toBeNull();
    expect(e.raisonDepuis).toMatch(/échantillon insuffisant/);
  });
});

describe("score et confiance", () => {
  const base: DonneesSecteur = {
    dvf: dvfF, population: 575, historique: [{ annee: 2016, population: 560 }, { annee: 2022, population: 575 }],
    logements: { annee: 2022, total: 330, principales: 250, secondaires: 40, vacants: 40, maisons: 310, appartements: 15, proprietaires: 190, locataires: 55, hlm: 0 },
    revenus: null, dpe: null,
    loyers: { annee: 2025, parType: { maison: { m2: 9.5, bas: 7.8, haut: 11.5, maille: "commune", annonces: 45 } } },
    marchands: 0, marchandsBassin: { total: 6, portee: "rayon", rayon: 20 }, croissanceBassin: 0.0004,
  };
  it("Fontcouverte : score autour de 50, confiance faible", () => {
    const s = synthese(base);
    expect(s.score).toBeGreaterThanOrEqual(40);
    expect(s.score).toBeLessThanOrEqual(PLAFOND_MARCHE_ETROIT);
    expect(s.confiance!.niveau).toBe("faible");
    expect(s.signaux.some((x) => /Marché étroit/.test(x.texte))).toBe(true);
    expect(s.signaux.some((x) => /liquide/i.test(x.texte))).toBe(false);
    expect(confiance(dvfF).niveau).toBe("faible");
  });
  it("plafond de 55 sous 10 ventes de logements par an", () => {
    const s = synthese({ ...base, revenus: null, croissanceBassin: 0.02, historique: [{ annee: 2010, population: 400 }, { annee: 2022, population: 575 }],
      loyers: { annee: 2025, parType: { maison: { m2: 14, bas: null, haut: null, maille: "commune", annonces: 45 } } },
      logements: { ...base.logements!, vacants: 5, secondaires: 80 }, marchandsBassin: { total: 0, portee: "rayon", rayon: 20 } });
    expect(s.score).toBe(PLAFOND_MARCHE_ETROIT);
    expect(s.plafond).toBe(PLAFOND_MARCHE_ETROIT);
  });
  it("marché profond : confiance élevée, score au-dessus de 55 possible", () => {
    const grand = analyserVentes([2021, 2022, 2023, 2024].flatMap((a, k) => Array.from({ length: 60 }, (_, i) =>
      vente({ type: i % 2 ? "Maison" : "Appartement", date: `${a}-${String((i % 12) + 1).padStart(2, "0")}-10`, prixM2: 2000 + k * 120 + (i % 7) * 10 }))));
    const s = synthese({ ...base, dvf: grand, population: 20000, logements: { ...base.logements!, total: 2000, vacants: 80 }, marchandsBassin: { total: 5, portee: "rayon", rayon: 20 } });
    expect(confiance(grand).niveau).toBe("eleve");
    expect(s.plafond ?? null).toBeNull();
    expect(s.score).toBeGreaterThan(55);
  });
});

describe("DPE, bassin, concurrence, fiabilité", () => {
  const dpe = { total: 40, etiquettes: { D: 30, E: 8, F: 2 }, passoires: { tous: 0.05, appartement: null, maison: null }, types: [], periodes: [{ periode: "avant 1948", nb: 20 }, { periode: "1948-1974", nb: 5 }, { periode: "2001-2005", nb: 15 }] };
  it("couverture des DPE et passoires sous-représentées", () => {
    const c = couvertureDPE(dpe, 330)!;
    expect(c.couverture).toBeCloseTo(40 / 330);
    expect(c.exploitable).toBe(false);
    expect(c.alertes.join(" ")).toMatch(/ne couvrent que 12 %/);
    expect(c.alertes.join(" ")).toMatch(/sous-représentent les passoires/);
  });
  it("INSEE : âge et chômage", () => {
    const o = (dim: Record<string, string>, v: number) => ({ dimensions: dim, measures: { OBS_VALUE_NIVEAU: { value: v } } });
    const d = lireDemographie([
      o({ TIME_PERIOD: "2023", AGE: "_T", RP_MEASURE: "POP", SEX: "_T" }, 575), o({ TIME_PERIOD: "2023", AGE: "Y_GE65", RP_MEASURE: "POP", SEX: "_T" }, 143.53),
      o({ TIME_PERIOD: "2017", AGE: "_T", RP_MEASURE: "POP", SEX: "_T" }, 560),
    ])!;
    expect(d).toMatchObject({ annee: 2023, population: 575, precedent: { annee: 2017, population: 560 } });
    expect(d.part65).toBeCloseTo(0.2496, 3);
    expect(d.croissance).toBeCloseTo(Math.pow(575 / 560, 1 / 6) - 1);
    expect(lireChomage([o({ TIME_PERIOD: "2023", EMPSTA_ENQ: "2", AGE: "Y15T64" }, 44.09), o({ TIME_PERIOD: "2023", EMPSTA_ENQ: "1T2", AGE: "Y15T64" }, 250.4), o({ TIME_PERIOD: "2017", EMPSTA_ENQ: "2", AGE: "Y15T64" }, 36), o({ TIME_PERIOD: "2017", EMPSTA_ENQ: "1T2", AGE: "Y15T64" }, 246)]))
      .toEqual({ annee: 2023, taux: 44.09 / 250.4, actifs: 250 });
  });
  it("pôle du bassin, distance et concurrence la plus proche", () => {
    expect(poleDuBassin([{ code: "11148", population: 575 }, { code: "11203", population: 11800 }, { code: "11068", population: 1700 }], ["11148"])!.code).toBe("11203");
    expect(distanceKm({ lon: 2.6904, lat: 43.1693 }, { lon: 2.5531, lat: 43.1886 })).toBeCloseTo(11.4, 0);
    const l = lireEntreprisesProches([
      { siren: "1", nom_complet: "LOIN", matching_etablissements: [{ adresse: "A", libelle_commune: "NARBONNE", latitude: "43.18", longitude: "3.00" }] },
      { siren: "2", nom_complet: "PROCHE", matching_etablissements: [{ adresse: "B", libelle_commune: "CAPENDU", latitude: "43.1886", longitude: "2.5531" }] },
    ], "68.10Z", { lon: 2.6904, lat: 43.1693 });
    expect(l.map((x) => x.nom)).toEqual(["PROCHE", "LOIN"]);
    expect(l[0].commune).toBe("CAPENDU");
  });
  it("encadré « Fiabilité des données » de Fontcouverte", () => {
    const loyer = { m2: 9.5, bas: 7.8, haut: 11.5, maille: "EPCI", annonces: 12 };
    const d = fiabilite({ dvf: dvfF, liquidite: liquidite(dvfF, 330), rendements: [rendementSegment("Maison", loyer, dvfF.segments.Maison)], dpe: couvertureDPE(dpe, 330), concurrence: { portee: "rayon", rayon: 20 }, erreurs: ["Revenus : service injoignable"] });
    const t = d.map((x) => x.texte).join("\n");
    expect(t).toMatch(/Marché étroit/);
    expect(t).toMatch(/Maisons : \d+ ventes sur la période/);
    expect(t).toMatch(/médiane glissante/);
    expect(t).toMatch(/Loyer des maisons estimé hors de la commune/);
    expect(t).toMatch(/DPE : /);
    expect(t).toMatch(/Année de construction/);
    expect(t).toMatch(/rayon de 20 km/);
    expect(t).toMatch(/Source indisponible : Revenus/);
  });
});
