"use client";
// Récapitulatif du parcours résidence principale : verdict, chiffres clés, vigilance et PDF dédié.
import { useEffect, useState } from "react";
import { eur, pct } from "@/lib/format";
import { niveauRP, verdictRP, vigilanceRP } from "@/lib/bilan/verdictRP";
import { completerOptionsRP } from "@/lib/bilan/residence";
import { lireProfil, lireSociete, preferencesCourantes, signatureDuDossier } from "@/lib/depot/profil";
import { encoderPourPdf } from "@/lib/import/pdfProjet";
import type { FormatPDF } from "@/components/pdf/RapportPDF";
import type { PropsOnglet } from "./types";
import DossierBancaireRP from "./DossierBancaireRP";

export default function RecapRP(props: PropsOnglet) {
  const { etat, a, fiche, comps, libelle } = props;
  const q = a.rp;
  const rp = completerOptionsRP(etat.rp);
  const n = niveauRP(q);
  const vigilance = vigilanceRP(q, rp, etat.prixAffiche);
  const [format, setFormat] = useState<FormatPDF>(() => (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches ? "paysage" : "portrait"));
  const [etatPdf, setEtatPdf] = useState<"" | "encours" | "erreur">("");
  useEffect(() => { preferencesCourantes().then((p) => p.formatPdf && setFormat(p.formatPdf)); }, []);

  async function telecharger() {
    setEtatPdf("encours");
    try {
      const [{ pdf }, { default: RapportRP }] = await Promise.all([import("@react-pdf/renderer"), import("@/components/pdf/RapportRP")]);
      const [profil, societe] = await Promise.all([lireProfil().catch(() => null), lireSociete().catch(() => null)]);
      const motsCles = await encoderPourPdf({
        titre: libelle, adresse: libelle, lon: fiche?.lon ?? 0, lat: fiche?.lat ?? 0, codeInsee: fiche?.codeInsee ?? null,
        typeBien: etat.caracteristiques.type, surface: etat.caracteristiques.surface, prixAffiche: etat.prixAffiche, margeCible: etat.margeCible,
        hypotheses: etat.hypotheses, historique: etat.historique, rp: etat.rp, profil: etat.profil, caracteristiques: etat.caracteristiques,
        coutsTechniques: etat.coutsTechniques, travauxPlan: etat.travauxPlan, coutsPct: etat.coutsPct, velociteCible: etat.velociteCible,
      }).catch(() => undefined);
      const blob = await pdf(<RapportRP etat={etat} a={a} fiche={fiche} comps={comps} libelle={libelle} vigilance={vigilance} format={format} motsCles={motsCles} signature={signatureDuDossier(profil, societe)} />).toBlob();
      const commune = (fiche?.parcelle.ok && fiche.parcelle.data?.commune) || "bien";
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = `MADRIMMO_RP_${commune.replace(/[^\wÀ-ÿ-]+/g, "-")}_${new Date().toISOString().slice(0, 10)}_${format}.pdf`;
      document.body.appendChild(lien); lien.click(); lien.remove();
      setEtatPdf("");
    } catch (e) { console.error(e); setEtatPdf("erreur"); }
  }

  return (
    <div className="pile">
      <div className={`verdict ${n}`}>
        <strong>{verdictRP(q)}</strong> : gain net de {eur(q.gainNet)} à la revente après {q.dureeMois} mois, soit {pct(q.margeSurRevente)} du prix de revente
        {q.gainParMois != null ? ` (${eur(q.gainParMois)} par mois)` : ""}. Plus-value exonérée en résidence principale.
      </div>
      <div className="carte pile">
        <div className="entete">
          <h2>Synthèse résidence principale</h2>
          <div className="ligne">
            <div className="segments" role="radiogroup" aria-label="Format du PDF">
              <button type="button" role="radio" aria-checked={format === "portrait"} className={format === "portrait" ? "actif" : ""} onClick={() => setFormat("portrait")}>Smartphone · portrait A4</button>
              <button type="button" role="radio" aria-checked={format === "paysage"} className={format === "paysage" ? "actif" : ""} onClick={() => setFormat("paysage")}>PC · paysage 16/9</button>
            </div>
            <button className="btn principal" onClick={telecharger} disabled={etatPdf === "encours"}>{etatPdf === "encours" ? "Génération…" : "Télécharger le PDF"}</button>
          </div>
        </div>
        {etatPdf === "erreur" && <p className="erreur">La génération du PDF a échoué. Réessaie ; si ça persiste, envoie-moi une capture.</p>}
        <div className="grille3">
          <div className="kpi"><span className="v">{eur(q.prixAcquisition)}</span><span className="l">Prix d'achat {etat.prixAffiche ? `(affiché ${eur(etat.prixAffiche)})` : ""}</span></div>
          <div className="kpi"><span className="v">{eur(q.banque.coutProjet)}</span><span className="l">Coût du projet (prix, notaire {eur(q.notaire)}, travaux {eur(q.travaux)}, frais)</span></div>
          <div className="kpi"><span className="v">{eur(q.banque.mensualiteTotale)}</span><span className="l">Mensualité assurance comprise · {rp.dureePretAns} ans à {pct(rp.tauxPret, 2)}</span></div>
          <div className="kpi"><span className="v">{eur(q.banque.revenuMinimum)}</span><span className="l">Revenus nets mensuels requis (35 % d'endettement)</span></div>
          <div className="kpi"><span className="v">{eur(q.revente)}</span><span className="l">Revente estimée</span></div>
          <div className="kpi"><span className={`v ${n}`}>{eur(q.gainNet)}</span><span className="l">Gain net, sans impôt sur la plus-value</span></div>
        </div>
      </div>
      <div className="grille2">
        <div className="carte pile">
          <h2>Financement</h2>
          <table className="t"><tbody>
            <tr><td>Apport personnel</td><td className="n">{eur(q.banque.apport)}</td></tr>
            <tr><td>Prêt immobilier</td><td className="n">{eur(q.banque.montantEmprunte)}</td></tr>
            <tr><td>Intérêts payés pendant la détention</td><td className="n">{eur(q.financement.interets)}</td></tr>
            <tr><td>Assurance, garantie, dossier, IRA</td><td className="n">{eur(q.financement.assurance + q.financement.garantie + q.financement.dossier + q.financement.ira)}</td></tr>
            <tr><td>Trésorerie mobilisée (apport et mensualités)</td><td className="n">{eur(q.cashMobilise)}</td></tr>
          </tbody></table>
        </div>
        <div className="carte pile">
          <h2>Revente</h2>
          <table className="t"><tbody>
            <tr><td>Prix de revente</td><td className="n">{eur(q.revente)}</td></tr>
            <tr><td>Capital restant dû après {q.dureeMois} mois</td><td className="n">− {eur(q.banque.capitalRestantRevente)}</td></tr>
            <tr><td>Frais de vente, IRA</td><td className="n">− {eur(q.fraisVente + q.financement.ira)}</td></tr>
            <tr className="total"><td>Net encaissé à la revente</td><td className="n">{eur(q.netAuRemboursement)}</td></tr>
            <tr><td>Charges pendant la détention</td><td className="n">{eur(q.charges)}</td></tr>
            <tr><td>Rendement de l'apport</td><td className="n">{q.rendementApport == null ? "—" : pct(q.rendementApport)}</td></tr>
          </tbody></table>
        </div>
      </div>
      <div className="carte pile">
        <h2>Points de vigilance</h2>
        {vigilance.length ? <ul>{vigilance.map((v) => <li key={v}>{v}</li>)}</ul> : <p className="doux">Rien à signaler.</p>}
      </div>
      <DossierBancaireRP {...props} format={format} />
    </div>
  );
}
