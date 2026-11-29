import { describe, expect, it } from "vitest";
import { margeAnnualisee, velocite, velocitePortefeuille } from "./velocite";

const besoins = (total: number) => ({ besoins: { foncier: total, technique: 0, honorairesEtFrais: 0, total } });

describe("vélocité du cash", () => {
  it("15 % en 6 mois : 30 % par an en simple, 32,25 % en composé", () => {
    const v = velocite({ margeSurCA: 0.15, beneficeNet: 30000 }, { fondsPropres: 0, dette: 0 }, besoins(200000), 6)!;
    expect(v.margeAnnualisee).toBeCloseTo(0.3, 10);
    expect(v.margeComposee).toBeCloseTo(0.3225, 10);
    expect(v.beneficeParMois).toBe(5000);
  });

  it("sans sources de financement, le cash engagé est tout le coût de revient", () => {
    const v = velocite({ margeSurCA: 0.15, beneficeNet: 30000 }, { fondsPropres: 0, dette: 0 }, besoins(200000), 12)!;
    expect(v.cashEngage).toBe(200000);
    expect(v.rendementCash).toBeCloseTo(0.15);
    expect(v.rendementCashAnnualise).toBeCloseTo(0.15);
  });

  it("avec un prêt, seuls les fonds propres comptent : l'effet de levier apparaît", () => {
    const v = velocite({ margeSurCA: 0.15, beneficeNet: 30000 }, { fondsPropres: 50000, dette: 150000 }, besoins(200000), 6)!;
    expect(v.cashEngage).toBe(50000);
    expect(v.rendementCash).toBeCloseTo(0.6);
    expect(v.rendementCashAnnualise).toBeCloseTo(1.2);
  });

  it("dette sans fonds propres saisis : le reste à payer est le cash engagé", () => {
    const v = velocite({ margeSurCA: 0.1, beneficeNet: 10000 }, { fondsPropres: 0, dette: 160000 }, besoins(200000), 12)!;
    expect(v.cashEngage).toBe(40000);
  });

  it("durée nulle : pas de vélocité ; tout financé par la dette : pas de rendement du cash", () => {
    expect(velocite({ margeSurCA: 0.15, beneficeNet: 1 }, { fondsPropres: 0, dette: 0 }, besoins(1), 0)).toBeNull();
    const v = velocite({ margeSurCA: 0.15, beneficeNet: 1 }, { fondsPropres: 0, dette: 300000 }, besoins(200000), 6)!;
    expect(v.rendementCash).toBeNull();
  });

  it("portefeuille : moyenne pondérée par le CA ; projets sans CA ou sans durée ignorés", () => {
    // 15 % en 6 mois (30 %/an) sur 300 k€ et 15 % en 12 mois (15 %/an) sur 100 k€ → 26,25 %/an
    const v = velocitePortefeuille([
      { margeSurCA: 0.15, ca: 300000, dureeMois: 6 },
      { margeSurCA: 0.15, ca: 100000, dureeMois: 12 },
      { margeSurCA: 0.5, ca: 0, dureeMois: 6 },
      { margeSurCA: 0.5, ca: 100000, dureeMois: 0 },
    ]);
    expect(v).toBeCloseTo(0.2625, 10);
    expect(velocitePortefeuille([])).toBeNull();
    expect(margeAnnualisee(0.15, 6)).toBeCloseTo(0.3);
    expect(margeAnnualisee(0.15, 0)).toBeNull();
  });

  it("perte : la marge composée ne descend pas sous −100 %", () => {
    expect(velocite({ margeSurCA: -1.5, beneficeNet: -1 }, { fondsPropres: 1, dette: 0 }, besoins(1), 6)!.margeComposee).toBe(-1);
  });
});
