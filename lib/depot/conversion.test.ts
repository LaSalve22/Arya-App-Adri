import { describe, expect, it } from "vitest";
import { depuisLigne, suivreProjet, versLigne, type LigneProjet } from "./conversion";
import { ETAPES_MDB, ETAPES_RP, libelleEtape } from "../pipeline";
import { hypothesesParDefaut } from "../bilan/defaut";
import type { Projet } from "../projets";

const projet = (id = "abc12345"): Projet => ({
  id, titre: "12 rue de la Loge, Montpellier", adresse: "12 rue de la Loge 34000 Montpellier", lon: 3.877, lat: 43.609, codeInsee: "34172",
  typeBien: "Appartement", surface: 65, prixAffiche: 210000, margeCible: 0.15, hypotheses: hypothesesParDefaut(),
  historique: [{ date: "2026-11-28T10:00:00Z", type: "offre", prix: 180000, margeSurCA: 0.12, beneficeNet: 20000 }],
  creeLe: "2026-11-28T09:00:00Z", majLe: "2026-11-28T10:00:00Z",
});

describe("conversion projet ↔ ligne Supabase", () => {
  it("un identifiant local laisse la base créer l'identifiant", () => {
    const l = versLigne(suivreProjet(projet()));
    expect(l.id).toBeUndefined();
    expect(l).toMatchObject({ type: "MDB", etape: "analyse", archive: false, code_insee: "34172", titre: "12 rue de la Loge, Montpellier" });
  });

  it("aller-retour sans perte", () => {
    const id = "6f1c1a2e-1b2c-4d3e-8f90-123456789abc";
    const p = { ...suivreProjet(projet(id), "RP", "visite"), motifArchive: null };
    const l = versLigne(p);
    expect(l.id).toBe(id);
    const ligne: LigneProjet = { ...l, id, bp_initial: null, cree_par: "a@b.fr", cree_le: p.creeLe, maj_le: "2026-11-29T08:00:00Z" } as LigneProjet;
    const r = depuisLigne(ligne);
    expect(r).toMatchObject({ id, type: "RP", etape: "visite", titre: p.titre, prixAffiche: 210000, creePar: "a@b.fr", majLe: "2026-11-29T08:00:00Z" });
    expect(r.historique).toEqual(p.historique);
    expect(r.hypotheses).toEqual(p.hypotheses);
    // Les champs du pipeline ne sont pas dupliqués dans les données
    expect((l.donnees as unknown as Record<string, unknown>).type).toBeUndefined();
  });

  it("un projet déjà suivi garde son type et son étape", () => {
    const p = suivreProjet({ ...projet(), type: "RP", etape: "habite" } as Projet);
    expect(p).toMatchObject({ type: "RP", etape: "habite" });
  });

  it("projet privé : envoyé et relu ; absent tant qu'il n'est pas choisi", () => {
    const id = "6f1c1a2e-1b2c-4d3e-8f90-123456789abc";
    expect("prive" in versLigne(suivreProjet(projet(id)))).toBe(false);
    const l = versLigne({ ...suivreProjet(projet(id)), prive: true });
    expect(l.prive).toBe(true);
    const r = depuisLigne({ ...l, id, bp_initial: null, cree_par: "a@b.fr", cree_le: "2026-11-29T08:00:00Z", maj_le: "2026-11-29T08:00:00Z" } as LigneProjet);
    expect(r.prive).toBe(true);
    expect((l.donnees as unknown as Record<string, unknown>).prive).toBeUndefined();
  });

  it("une RP ne reçoit pas l'étape « analyse », propre au MDB", () => {
    expect(suivreProjet(projet(), "RP", "analyse").etape).toBe("visite");
    expect(suivreProjet(projet(), "MDB", "analyse").etape).toBe("analyse");
  });
});

describe("pipeline", () => {
  it("MDB : 14 étapes avec la pré-commercialisation avant le compromis", () => {
    expect(ETAPES_MDB).toHaveLength(14);
    const cles = ETAPES_MDB.map((e) => e.cle);
    expect(cles.indexOf("precommercialisation")).toBe(cles.indexOf("compromis") - 1);
    expect(new Set(cles).size).toBe(cles.length);
  });
  it("RP : étape « Habité », libellés", () => {
    expect(ETAPES_RP.map((e) => e.cle)).toContain("habite");
    expect(libelleEtape("MDB", "sous_offre")).toBe("Sous offre");
  });
});
