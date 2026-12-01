import { describe, expect, it } from "vitest";
import { niveauRP, verdictRP, vigilanceRP } from "./verdictRP";
import { calculerResidencePrincipale, optionsRPParDefaut } from "./residence";
import { hypothesesParDefaut } from "./defaut";

describe("verdict résidence principale", () => {
  it("niveaux", () => {
    expect(niveauRP({ gainNet: -1, margeSurRevente: -0.01 })).toBe("mauvais");
    expect(niveauRP({ gainNet: 5000, margeSurRevente: 0.05 })).toBe("moyen");
    expect(niveauRP({ gainNet: 30000, margeSurRevente: 0.12 })).toBe("bon");
    expect(verdictRP({ gainNet: 30000, margeSurRevente: 0.12 })).toMatch(/rentable/);
  });
  it("points de vigilance : détention courte, pas de travaux, apport faible", () => {
    const h = { ...hypothesesParDefaut(), prixAcquisition: 200000 };
    const rp = { ...optionsRPParDefaut(), dureeDetentionMois: 12, apport: 0 };
    const v = vigilanceRP(calculerResidencePrincipale(h, rp), rp, 0);
    expect(v.join(" ")).toMatch(/12 mois/);
    expect(v.join(" ")).toMatch(/Apport inférieur/);
    expect(v.join(" ")).toMatch(/Prix affiché/);
  });
});
