import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { importerBilanExcel } from "./bilanExcel";
import { lireClasseur } from "./xlsx";
import { calculerBilan } from "../bilan/calcul";
import { hypothesesParDefaut } from "../bilan/defaut";
import excel from "../bilan/__fixtures__/excel_results.json";

// Classeur synthétique : mêmes cases saisies que le modèle bilan_previsionnel_v3.xlsx (régime TVA sur marge).
const octets = readFileSync(join(__dirname, "__fixtures__/bilan_synthetique.xlsx"));

describe("lecture xlsx", () => {
  it("feuilles, nombres et textes (avec caractères spéciaux)", async () => {
    const c = await lireClasseur(octets);
    expect(Object.keys(c)).toEqual(["Budget travaux", "BP en phase faisabilité"]);
    expect(c["BP en phase faisabilité"].D6).toBe(300000);
    expect(c["BP en phase faisabilité"].A35).toBe("Maison & jardin <R+1> 95 m²");
    expect(c["BP en phase faisabilité"].B47).toBe("Oui");
  });
  it("un fichier qui n'est pas un classeur est refusé clairement", async () => {
    await expect(lireClasseur(new TextEncoder().encode("bonjour"))).rejects.toThrow(/classeur Excel/);
  });
});

describe("import du bilan prévisionnel Excel", () => {
  it("donne le même bilan que l'Excel (TVA sur marge)", async () => {
    const b = await importerBilanExcel(octets, hypothesesParDefaut());
    expect(b.hypotheses.regimeTVA).toBe("marge");
    const r = calculerBilan(b.hypotheses);
    const x = (excel as Record<string, Record<string, number | string>>).marge;
    expect(r.foncier.total.ttc).toBeCloseTo(x.D10 as number, 2);
    expect(r.technique.total.ttc).toBeCloseTo(x.D19 as number, 2);
    expect(r.recettes.chiffreAffaires).toBeCloseTo(x.D39 as number, 2);
    expect(r.tvaDue).toBeCloseTo(x.D49 as number, 2);
    expect(r.beneficeNet).toBeCloseTo(x.D55 as number, 2);
  });
  it("lots : libellé, nature et surface lus", async () => {
    const b = await importerBilanExcel(octets, hypothesesParDefaut());
    expect(b.hypotheses.lots.map((l) => [l.nature, l.surface])).toEqual([["Appartement", 70], ["Maison", 95], ["Garage", undefined]]);
    expect(b.alertes).toEqual([]);
  });
});
