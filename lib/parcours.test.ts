import { describe, expect, it } from "vitest";
import { avecBandeau, ongletValide, ongletsDuParcours } from "./parcours";

describe("parcours MDB / résidence principale", () => {
  it("chaque parcours a ses onglets, « Comparer » est commun", () => {
    const mdb = ongletsDuParcours("MDB"), rp = ongletsDuParcours("RP");
    expect(mdb).toContain("bp");
    expect(mdb).not.toContain("rp");
    expect(rp).toContain("rp");
    for (const o of ["bp", "profil", "frais-financiers", "financement", "couts", "vente"] as const) expect(rp).not.toContain(o);
    expect(mdb).toContain("comparatif");
    expect(rp).toContain("comparatif");
  });
  it("changer de parcours garde l'onglet s'il existe", () => {
    expect(ongletValide("RP", "travaux")).toBe("travaux");
    expect(ongletValide("RP", "bp")).toBe("bien");
    expect(ongletValide("MDB", "rp")).toBe("bien");
  });
  it("bandeau sur les onglets de calcul du parcours", () => {
    expect(avecBandeau("RP", "rp")).toBe(true);
    expect(avecBandeau("RP", "recap")).toBe(false);
    expect(avecBandeau("MDB", "financement")).toBe(true);
    expect(avecBandeau("MDB", "rp")).toBe(false);
  });
});
