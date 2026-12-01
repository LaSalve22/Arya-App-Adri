import { describe, expect, it } from "vitest";
import type { Vente } from "../sources/dvf";
import { analyserVentes, evolution, taille } from "./dvf";
import { centre, dansPolygone, surfaceKm2, titrePerimetre } from "./perimetre";
import { croissancePopulation, rendements, synthese, type DonneesSecteur } from "./indicateurs";
import { fusionDPE, sommeHistoriques, sommeLogements } from "./construire";
import { lireLogements, lirePopulation, lireRevenus } from "../sources/insee";
import { loyerDansCsv, typeDeRessource } from "../sources/loyers";
import { lireEntreprises } from "../sources/entreprises";
import { partPassoires } from "../sources/dpeCommune";
import entreprises from "./__fixtures__/entreprises.json";

let n = 0;
const vente = (p: Partial<Vente>): Vente => ({
  id: String(n++), date: "2024-06-01", prix: 200000, type: "Appartement", surface: 50, pieces: 2, terrain: null,
  lon: 3.0, lat: 43.18, adresse: "", parcelle: "", prixM2: 4000, ...p,
});

describe("périmètre", () => {
  const carre: [number, number][] = [[3, 43], [3.01, 43], [3.01, 43.01], [3, 43.01]];
  it("point dans un polygone", () => {
    expect(dansPolygone(3.005, 43.005, carre)).toBe(true);
    expect(dansPolygone(3.02, 43.005, carre)).toBe(false);
  });
  it("centre, surface, titre", () => {
    expect(centre(carre).lon).toBeCloseTo(3.005, 9);
    expect(centre(carre).lat).toBeCloseTo(43.005, 9);
    expect(surfaceKm2(carre)).toBeCloseTo(0.81 * 1.11, 1);
    expect(titrePerimetre({ communes: [{ code: "11262", nom: "Narbonne" }], polygone: carre })).toBe("Quartier dessiné · Narbonne");
    expect(titrePerimetre({ communes: ["A", "B", "C", "D"].map((nom, i) => ({ code: String(i), nom })) })).toBe("A, B et 2 autres communes");
  });
});

describe("analyse DVF du secteur", () => {
  const ventes = [
    ...[2021, 2022, 2023, 2024].flatMap((a, k) => Array.from({ length: 12 }, (_, i) => vente({ date: `${a}-03-0${(i % 9) + 1}`, prixM2: 3000 + k * 100 + i, pieces: (i % 5) + 1 }))),
    ...Array.from({ length: 5 }, () => vente({ type: "Maison", prixM2: 2500, surface: 100, prix: 250000, pieces: 5 })),
    vente({ prixM2: 40 }), // aberrante, écartée
  ];
  const a = analyserVentes(ventes);
  it("valeurs aberrantes écartées, types et tailles", () => {
    expect(a.total).toBe(53);
    expect(a.parType.Appartement!.nb).toBe(48);
    expect(a.parType.Maison!.mediane).toBe(2500);
    expect(Object.keys(a.parTaille.Appartement)).toEqual(["T1-T2", "T3", "T4", "T5 et +"]);
    expect(a.typologies.reduce((s, t) => s + t.part, 0)).toBeCloseTo(1);
  });
  it("évolution : années assez fournies seulement", () => {
    expect(a.evolution.Appartement.anneeDebut).toBe("2021-22");
    expect(a.evolution.Appartement.depuis_debut).toBeCloseTo(0.1, 1);
    expect(a.evolution.Appartement.un_an).toBeCloseTo(0.033, 2);
    expect(a.evolution.Maison.depuis_debut).toBeNull(); // 5 ventes sur une seule année
    const e = evolution([...Array.from({ length: 20 }, () => vente({ date: "2023-05-01" })), ...Array.from({ length: 3 }, () => vente({ date: "2024-05-01", prixM2: 8000 }))], ["2023", "2024"]);
    expect(e.un_an).toBeNull();
    expect(e.raisonUnAn).toBe("échantillon insuffisant (n = 20 en 2023, 3 en 2024)");
  });
  it("tailles", () => {
    expect([taille(1), taille(2), taille(3), taille(4), taille(7), taille(null)]).toEqual(["T1-T2", "T1-T2", "T3", "T4", "T5 et +", null]);
  });
});

describe("indicateurs et synthèse", () => {
  const dvf = analyserVentes(Array.from({ length: 30 }, (_, i) => vente({ date: `${2021 + (i % 4)}-05-01`, prixM2: 2400 + (i % 4) * 150 })));
  it("rendement brut = loyer × 12 / prix au m²", () => {
    const r = rendements({ dvf, loyers: { annee: 2025, parType: { appartement: { m2: 14, bas: null, haut: null, maille: "commune", annonces: 300 } } } });
    expect(r[0].brutHabitable).toBeCloseTo((14 * 12) / dvf.parType.Appartement!.mediane);
  });
  it("croissance de la population", () => {
    const c = croissancePopulation([{ annee: 2011, population: 50000 }, { annee: 2016, population: 52000 }, { annee: 2022, population: 56000 }])!;
    expect(c.depuis).toBe(2016);
    expect(c.annuelle).toBeCloseTo(Math.pow(56000 / 52000, 1 / 6) - 1);
  });
  it("score : secteur dynamique favorable, secteur en déclin défavorable", () => {
    const base: DonneesSecteur = { dvf, population: 3000, historique: [], logements: null, revenus: null, dpe: null, loyers: null, marchands: null };
    // 160 ventes d'appartements en 4 ans : marché liquide
    const liquide = analyserVentes(Array.from({ length: 160 }, (_, i) => vente({ date: `${2021 + (i % 4)}-${String((i % 12) + 1).padStart(2, "0")}-01`, prixM2: 2400 + (i % 4) * 150 })));
    const bon = synthese({ ...base, dvf: liquide, population: 700, historique: [{ annee: 2015, population: 600 }, { annee: 2022, population: 700 }], marchands: 0,
      logements: { annee: 2022, total: 1000, principales: 900, secondaires: 50, vacants: 40, maisons: 500, appartements: 500, proprietaires: 500, locataires: 400, hlm: 50 } });
    expect(bon.note).toMatch(/favorable/i);
    expect(bon.signaux.every((s) => s.sens === "fort")).toBe(true);
    const mauvais = synthese({ ...base, dvf: analyserVentes(Array.from({ length: 30 }, (_, i) => vente({ date: `${2021 + (i % 4)}-05-01`, prixM2: 3000 - (i % 4) * 300 }))),
      historique: [{ annee: 2015, population: 3500 }, { annee: 2022, population: 3000 }], marchands: 5,
      logements: { annee: 2022, total: 1000, principales: 800, secondaires: 50, vacants: 150, maisons: 500, appartements: 500, proprietaires: 500, locataires: 300, hlm: 50 } });
    expect(mauvais.score).toBeLessThan(40);
    expect(mauvais.note).toBe("Défavorable");
  });
});

describe("sources : lecture des réponses", () => {
  it("INSEE : population, logements, revenus", () => {
    const obs = (dim: Record<string, string>, v?: number) => ({ dimensions: dim, measures: { OBS_VALUE_NIVEAU: v == null ? {} : { value: v } } });
    expect(lirePopulation([obs({ TIME_PERIOD: "2022", POPREF_MEASURE: "PMUN" }, 57587), obs({ TIME_PERIOD: "1968", POPREF_MEASURE: "PSDC" }, 38441)]))
      .toEqual([{ annee: 1968, population: 38441 }, { annee: 2022, population: 57587 }]);
    const l = lireLogements([
      obs({ RP_MEASURE: "DWELLINGS", TIME_PERIOD: "2022", OCS: "_T", TDW: "_T", TSH: "_T" }, 1000),
      obs({ RP_MEASURE: "DWELLINGS", TIME_PERIOD: "2022", OCS: "DW_VAC" }, 80),
      obs({ RP_MEASURE: "DWELLINGS", TIME_PERIOD: "2022", OCS: "DW_MAIN", TSH: "100" }, 500),
      obs({ RP_MEASURE: "DWELLINGS", TIME_PERIOD: "2022", TDW: "1" }, 600),
      obs({ RP_MEASURE: "DWELLINGS_ROOMS", TIME_PERIOD: "2022", OCS: "DW_MAIN" }, 9999),
      obs({ RP_MEASURE: "DWELLINGS", TIME_PERIOD: "2016" }, 900),
    ])!;
    expect(l).toMatchObject({ annee: 2022, total: 1000, vacants: 80, proprietaires: 500, maisons: 600, precedent: { annee: 2016, total: 900 } });
    expect(lireRevenus([obs({ TIME_PERIOD: "2023", FILOSOFI_MEASURE: "MED_SL" }, 22220), obs({ TIME_PERIOD: "2023", FILOSOFI_MEASURE: "PR_MD60" }, 25.9), obs({ TIME_PERIOD: "2023", FILOSOFI_MEASURE: "D1_SL" })]))
      .toEqual({ annee: 2023, niveauVieMedian: 22220, tauxPauvrete: 0.259 });
  });
  it("carte des loyers : CSV « ; » et décimales « , »", () => {
    const csv = '"id_zone";"INSEE_C";"LIBGEO";"EPCI";"DEP";"REG";"loypredm2";"lwr.IPm2";"upr.IPm2";"TYPPRED";"nbobs_com";"nbobs_mail";"R2_adj"\n'
      + '1;"11069";"Carcassonne";"200035715";"11";"76";"10,2";"8,1";"12,8";"commune";"640";"2000";"0,7"\n'
      + '2;"11262";"Narbonne";"241100593";"11";"76";"11,93";"9,5";"15,0";"commune";"1203";"4000";"0,7"\n';
    expect(loyerDansCsv(csv, "11262")).toEqual({ m2: 11.93, bas: 9.5, haut: 15, maille: "commune", annonces: 1203 });
    expect(loyerDansCsv(csv, "34172")).toBeNull();
    expect(["pred-app-mef-dhup.csv", "pred-app12-mef-dhup.csv", "pred-app3-mef-dhup.csv", "pred-mai-mef-dhup.csv", "notice.pdf"].map(typeDeRessource))
      .toEqual(["appartement", "appartementT1T2", "appartementT3", "maison", null]);
  });
  it("entreprises : établissement de la commune, sans les dirigeants", () => {
    const l = lireEntreprises(entreprises.results, "68.10Z", "11262");
    expect(l[0]).toEqual({ siren: "000000001", nom: "SOCIETE EXEMPLE 1", naf: "68.10Z", creation: "1995-07-01", adresse: "12 RUE EXEMPLE 11100 NARBONNE", effectif: "NN", categorie: "PME" });
    expect(JSON.stringify(l)).not.toContain("NE PAS GARDER");
    expect(l[1].adresse).toBe("5 PLACE EXEMPLE 34000 MONTPELLIER");
  });
  it("DPE et agrégats de plusieurs communes", () => {
    expect(partPassoires({ A: 10, F: 3, G: 2, C: 5 })).toBe(0.25);
    const d = fusionDPE([
      { total: 10, etiquettes: { C: 8, F: 2 }, passoires: { tous: 0.2, appartement: null, maison: null }, types: [], periodes: [{ periode: "avant 1948", nb: 4 }] },
      { total: 10, etiquettes: { C: 10 }, passoires: { tous: 0, appartement: null, maison: null }, types: [], periodes: [{ periode: "avant 1948", nb: 1 }] },
    ]);
    expect(d.passoires.tous).toBe(0.1);
    expect(d.periodes).toEqual([{ periode: "avant 1948", nb: 5 }]);
    expect(sommeHistoriques([[{ annee: 2016, population: 10 }, { annee: 2022, population: 12 }], [{ annee: 2022, population: 5 }]])).toEqual([{ annee: 2022, population: 17 }]);
    expect(sommeLogements([null, null])).toBeNull();
  });
});

describe("lien d'étude (synthèse de Claude)", () => {
  it("aller-retour avec accents, émojis et quartier", async () => {
    const { decoderLien, encoderLien, lienEtude } = await import("./lien");
    const c = { synthese: "## Forces\n- Marché liquide, prix +8 % 🚀\n- « Narbonne » : T2 à cibler", polygone: [[3, 43], [3.01, 43], [3.01, 43.01]] as [number, number][] };
    expect(decoderLien(encoderLien(c))).toEqual(c);
    expect(decoderLien("pas-du-json")).toBeNull();
    expect(lienEtude("https://x.app/", ["11262", "11069"])).toBe("https://x.app/marche/etude?communes=11262,11069");
    expect(lienEtude("https://x.app", ["11262"], { synthese: "ok" })).toMatch(/^https:\/\/x\.app\/marche\/etude\?communes=11262#e=[\w-]+$/);
  });
});
