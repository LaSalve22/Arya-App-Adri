import { describe, expect, it } from "vitest";
import type { Adresse } from "../sources/geo";
import { MESSAGE_COMMUNE, MESSAGE_INTROUVABLE, positionAnalyse } from "./position";
import { decoderEntites, extraireAnnonce, typeDuTitre } from "./extracteur";
import { requeteAdresse } from "../../components/recherche/ChampAdresse";

const adr = (p: Partial<Adresse>): Adresse => ({ label: "", lon: 3, lat: 43.18, codeInsee: "11262", codePostal: "11100", commune: "Narbonne", type: "housenumber", score: 0.9, ...p });
const numero = adr({ label: "50 Rue de l'Ancien Courrier 11100 Narbonne", lon: 3.0041, lat: 43.1846 });
const rue = adr({ label: "Rue de l'Ancien Courrier 11100 Narbonne", type: "street", lon: 3.004, lat: 43.184 });
const commune = adr({ label: "Narbonne", type: "municipality", lon: 3.0, lat: 43.17 });

describe("position d'analyse d'une annonce", () => {
  it("adresse choisie : ses coordonnées, exacte si numéro", () => {
    expect(positionAnalyse({ choisie: numero, texte: "", trouvees: [], annonce: { lon: 2.9, lat: 43.1 }, commune: null }))
      .toEqual({ ok: true, lon: 3.0041, lat: 43.1846, insee: "11262", label: numero.label, approx: false, source: "adresse" });
    expect(positionAnalyse({ choisie: rue, texte: "", trouvees: [], annonce: null, commune: null })).toMatchObject({ ok: true, approx: true, source: "rue" });
  });
  it("texte tapé sans choix : numéro, sinon rue, plutôt que le centre de la commune", () => {
    expect(positionAnalyse({ choisie: null, texte: "50 rue de l'ancien courrier", trouvees: [commune, rue, numero], annonce: null, commune: null })).toMatchObject({ source: "adresse", lon: 3.0041 });
    expect(positionAnalyse({ choisie: null, texte: "rue de l'ancien courrier", trouvees: [commune, rue], annonce: null, commune: null })).toMatchObject({ source: "rue", approx: true });
  });
  it("texte introuvable : erreur, jamais de repli silencieux", () => {
    expect(positionAnalyse({ choisie: null, texte: "12 allée inventée", trouvees: [commune], annonce: { lon: 3, lat: 43 }, commune })).toEqual({ ok: false, erreur: MESSAGE_INTROUVABLE });
    expect(positionAnalyse({ choisie: null, texte: "xyz", trouvees: [], annonce: null, commune })).toEqual({ ok: false, erreur: MESSAGE_INTROUVABLE });
  });
  it("champ vide : position de l'annonce, sinon centre de la commune", () => {
    expect(positionAnalyse({ choisie: null, texte: " ", trouvees: [], annonce: { lon: 3.01, lat: 43.19 }, commune })).toMatchObject({ ok: true, lon: 3.01, insee: "11262", approx: true, source: "annonce" });
    expect(positionAnalyse({ choisie: null, texte: "", trouvees: [], annonce: null, commune })).toMatchObject({ ok: true, lon: 3.0, source: "commune" });
    expect(positionAnalyse({ choisie: null, texte: "", trouvees: [], annonce: null, commune: null })).toEqual({ ok: false, erreur: MESSAGE_COMMUNE });
  });
  it("requête orientée vers la commune de l'annonce", () => {
    expect(requeteAdresse("50 rue de la Paix", "11100 NARBONNE")).toBe("50 rue de la Paix 11100 NARBONNE");
    expect(requeteAdresse("50 rue de la Paix narbonne", "11100 NARBONNE")).toBe("50 rue de la Paix narbonne");
    expect(requeteAdresse("50 rue de la Paix", "")).toBe("50 rue de la Paix");
  });
});

describe("import fnaim : entités et type du titre", () => {
  it("entités HTML nommées et numériques", () => {
    expect(decoderEntites("57 000 &euro; &#8364; &#x20AC; &eacute;t&eacute; 43 m&sup2; &amp;euro;")).toBe("57 000 € € € été 43 m² &euro;");
    expect(decoderEntites("&inconnue; & reste")).toBe("&inconnue; & reste");
  });
  it("le mot du titre l'emporte sur un @type générique", () => {
    const a = extraireAnnonce({
      v: 1, url: "https://www.fnaim.fr/annonce-immobiliere/123/achat-appartement-narbonne.htm",
      jsonld: [{ "@type": "SingleFamilyResidence", name: "Achat Appartement 2 pièce(s) 43 m² NARBONNE 11100 57 000 &euro; - fnaim.fr", offers: { price: "57000" } }],
    });
    expect(a.titre).toBe("Achat Appartement 2 pièce(s) 43 m² NARBONNE 11100 57 000 € - fnaim.fr");
    expect(a.type).toBe("Appartement");
    expect(typeDuTitre("Appartement dans une maison de maître")).toBe("Appartement");
    expect(typeDuTitre("Maison avec appartement indépendant")).toBe("Maison");
    expect(typeDuTitre("Bel espace lumineux")).toBeNull();
  });
});
