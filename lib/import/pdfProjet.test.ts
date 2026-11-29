import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { Document, Page, Text, renderToBuffer } from "@react-pdf/renderer";
import { encoderPourPdf, extraireDuPdf, type DonneesPdf } from "./pdfProjet";
import { hypothesesParDefaut } from "../bilan/defaut";

const donnees: DonneesPdf = {
  titre: "Immeuble rue de l'Aiguillerie", adresse: "Montpellier", lon: 3.88, lat: 43.61, codeInsee: "34172",
  typeBien: "Immeuble", surface: 180, prixAffiche: 450000, margeCible: 0.15, hypotheses: hypothesesParDefaut(), historique: [],
};

describe("données du projet dans le PDF", () => {
  it("aller-retour à travers un vrai PDF", async () => {
    const mots = await encoderPourPdf(donnees);
    const pdf = await renderToBuffer(h(Document, { title: "Test", keywords: mots }, h(Page, null, h(Text, null, "Bilan"))));
    const r = await extraireDuPdf(new Uint8Array(pdf));
    expect(r).toEqual(donnees);
  });
  it("un PDF sans données renvoie null", async () => {
    const pdf = await renderToBuffer(h(Document, { title: "Autre" }, h(Page, null, h(Text, null, "x"))));
    expect(await extraireDuPdf(new Uint8Array(pdf))).toBeNull();
  });
});
