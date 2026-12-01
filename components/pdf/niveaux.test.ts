import { describe, expect, it } from "vitest";
import { couleurNiveau, couleurSigne, ORANGE, ROUGE, VERT } from "./niveaux";

describe("couleurs de niveau des PDF", () => {
  it("rouge, orange, vert selon la cible", () => {
    expect(couleurNiveau(0.16, 0.15)).toBe(VERT);
    expect(couleurNiveau(0.11, 0.15)).toBe(ORANGE);
    expect(couleurNiveau(0.05, 0.15)).toBe(ROUGE);
    expect(couleurNiveau(null, 0.15)).toBeUndefined();
  });
  it("évolutions", () => {
    expect(couleurSigne(0.08)).toBe(VERT);
    expect(couleurSigne(-0.04)).toBe(ROUGE);
    expect(couleurSigne(0.005)).toBeUndefined();
  });
});
