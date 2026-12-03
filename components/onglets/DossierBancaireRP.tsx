"use client";
// Dossier de demande de prêt (résidence principale) : réglages de la demande, aperçu de la solvabilité,
// PDF à remettre à la banque et fiche interne de préparation du rendez-vous.
import Link from "next/link";
import { useEffect, useState } from "react";
import { eur, pct } from "@/lib/format";
import { completerOptionsRP } from "@/lib/bilan/residence";
import {
  demandeParDefaut, dossierBancaire, LIBELLES_GARANTIES, LIBELLES_STRUCTURES, profilFinancierVide,
  type DemandePret, type Garantie, type ProfilFinancier, type Structure,
} from "@/lib/bilan/dossierBancaire";
import { profilFinancierCourant } from "@/lib/depot/profil";
import type { FormatPDF } from "@/components/pdf/RapportPDF";
import { Champ, Num } from "./ui";
import type { PropsOnglet } from "./types";

const nomFichier = (s: string) => s.replace(/[^\wÀ-ÿ-]+/g, "-");

export default function DossierBancaireRP({ etat, setEtat, a, fiche, comps, libelle, format }: PropsOnglet & { format: FormatPDF }) {
  const [profil, setProfil] = useState<ProfilFinancier | null>(null);
  const [etatPdf, setEtatPdf] = useState<"" | "dossier" | "fiche" | "erreur">("");
  useEffect(() => { profilFinancierCourant().then(setProfil).catch(() => setProfil(profilFinancierVide())); }, []);
  const demande: DemandePret = { ...demandeParDefaut(), ...etat.demandePret };
  const setDemande = (p: Partial<DemandePret>) => setEtat({ ...etat, demandePret: { ...demande, ...p } });
  const rp = completerOptionsRP(etat.rp);
  const c = etat.caracteristiques;
  const d = profil && dossierBancaire(profil, a.rp, rp, demande, {
    prixM2: c.surface && a.rp.prixAcquisition ? a.rp.prixAcquisition / c.surface : null,
    medianeM2: comps?.stats.mediane ?? null,
    travauxDetailles: etat.travauxPlan.mode === "detail" && etat.travauxPlan.lignes.length > 0,
  });

  async function telecharger(quoi: "dossier" | "fiche") {
    if (!profil || !d) return;
    setEtatPdf(quoi);
    try {
      const { pdf } = await import("@react-pdf/renderer");
      let blob: Blob;
      if (quoi === "dossier") {
        const { default: DossierBancaire } = await import("@/components/pdf/DossierBancaire");
        blob = await pdf(<DossierBancaire etat={etat} a={a} fiche={fiche} comps={comps} libelle={libelle} profil={profil} demande={demande} d={d} format={format} />).toBlob();
      } else {
        const { default: FicheRdvBanque } = await import("@/components/pdf/FicheRdvBanque");
        blob = await pdf(<FicheRdvBanque libelle={libelle} d={d} taux={rp.tauxPret} dureeMois={d.demandee.dureeMois} />).toBlob();
      }
      const commune = nomFichier((fiche?.parcelle.ok && fiche.parcelle.data?.commune) || "bien");
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = `MADRIMMO_${quoi === "dossier" ? "DossierBancaire" : "FicheRDVBanque"}_${commune}_${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(lien); lien.click(); lien.remove();
      setEtatPdf("");
    } catch (e) { console.error(e); setEtatPdf("erreur"); }
  }

  if (!profil || !d) return <div className="carte"><p className="chargement">Chargement du profil emprunteur…</p></div>;
  const vide = d.revenusRetenus === 0;
  const classe = (x: number) => (x <= 0.33 ? "bon" : x <= 0.35 ? "moyen" : "mauvais");

  return (
    <div className="carte pile">
      <div className="entete">
        <h2>Dossier bancaire</h2>
        <div className="ligne">
          <button className="btn principal" onClick={() => telecharger("dossier")} disabled={!!etatPdf && etatPdf !== "erreur"}>{etatPdf === "dossier" ? "Génération…" : "Dossier bancaire (PDF)"}</button>
          <button className="btn" onClick={() => telecharger("fiche")} disabled={!!etatPdf && etatPdf !== "erreur"}>{etatPdf === "fiche" ? "Génération…" : "Fiche RDV banque (PDF)"}</button>
        </div>
      </div>
      <p className="doux petit">Le dossier suit la trame d'une demande de financement : emprunteurs, patrimoine et crédits, le bien, chiffres, simulations sur 25, 20 et 15 ans, solvabilité et demande. La fiche RDV est interne : tes arguments, tes points faibles avec leur parade et les leviers à négocier entre banques.</p>
      {etatPdf === "erreur" && <p className="erreur">La génération du PDF a échoué. Réessaie ; si ça persiste, envoie-moi une capture.</p>}
      {d.manquants.length > 0 && (
        <p className="alerte">À compléter dans <Link href="/profil">ton profil emprunteur</Link> : {d.manquants.join(", ")}. Le PDF reste téléchargeable.</p>
      )}

      {!vide && <>
      <div className="grille3">
        <div className="kpi"><span className={`v ${classe(d.endettementApres)}`}>{pct(d.endettementApres)}</span><span className="l">Endettement après projet (avant : {pct(d.endettementAvant)}) · plafond 35 %</span></div>
        <div className="kpi"><span className="v">{eur(d.resteAVivre)}</span><span className="l">Reste à vivre par mois (repère {eur(d.resteAVivreRepere)})</span></div>
        <div className="kpi"><span className="v">{eur(d.epargneApresApport)}</span><span className="l">Épargne après apport · {Math.max(0, Math.floor(d.moisDeMensualites))} mois de mensualités</span></div>
      </div>

      <div className="defile">
        <table className="t">
          <thead><tr><th>Durée</th>{demande.differeMois > 0 && <th className="n">Pendant le différé</th>}<th className="n">Mensualité</th><th className="n">Coût du crédit</th><th className="n">Endettement</th><th className="n">Reste à vivre</th></tr></thead>
          <tbody>
            {d.simulations.map((x) => (
              <tr key={x.dureeMois} className={x === d.demandee ? "total" : ""}>
                <td>{x.dureeMois / 12} ans{x === d.demandee ? " · demandé" : ""}</td>
                {demande.differeMois > 0 && <td className="n">{eur(x.mensualiteDiffere)}</td>}
                <td className="n">{eur(x.mensualite)}</td>
                <td className="n">{eur(x.coutCredit)}</td>
                <td className={`n ${classe(x.endettement)}`}>{pct(x.endettement)}</td>
                <td className="n">{eur(x.resteAVivre)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>}
      <p className="doux petit">Durée demandée, taux et apport se règlent dans l'onglet « Achat et financement ».</p>

      <h3>La demande</h3>
      <div className="grille3">
        <Champ label="Différé (période de travaux)">
          <span className="ligne" style={{ flexWrap: "nowrap" }}>
            <Num v={demande.differeMois} pas={1} largeur={60} suffixe="mois" set={(n) => setDemande({ differeMois: Math.max(0, Math.min(24, Math.round(n))) })} />
            <select value={demande.differeType} onChange={(e) => setDemande({ differeType: e.target.value as DemandePret["differeType"] })} aria-label="Type de différé">
              <option value="partiel">partiel (intérêts payés)</option><option value="total">total (rien à payer)</option>
            </select>
          </span>
        </Champ>
        <Champ label="Montage">
          <select value={demande.structure} onChange={(e) => setDemande({ structure: e.target.value as Structure })}>
            {(Object.keys(LIBELLES_STRUCTURES) as Structure[]).map((k) => <option key={k} value={k}>{LIBELLES_STRUCTURES[k]}</option>)}
          </select>
        </Champ>
        <Champ label="Garantie souhaitée">
          <select value={demande.garantie} onChange={(e) => setDemande({ garantie: e.target.value as Garantie })}>
            {(Object.keys(LIBELLES_GARANTIES) as Garantie[]).map((k) => <option key={k} value={k}>{LIBELLES_GARANTIES[k]}</option>)}
          </select>
        </Champ>
        <Champ label="Revenus mensuels pour ce projet" aide="vide = profil">
          <Num v={demande.revenusMensuelsProjet ?? undefined} pas={100} largeur={110} suffixe="€" set={(n) => setDemande({ revenusMensuelsProjet: n || null })} />
        </Champ>
        <Champ label="Épargne pour ce projet" aide="vide = profil">
          <Num v={demande.epargneProjet ?? undefined} pas={500} largeur={110} suffixe="€" set={(n) => setDemande({ epargneProjet: n || null })} />
        </Champ>
      </div>
      <div className="grille2">
        <label className="champ">Description du bien
          <textarea rows={3} value={demande.description} onChange={(e) => setDemande({ description: e.target.value })} placeholder="ex. T3 traversant au 2e étage sans ascenseur, balcon exposé sud, cave" />
        </label>
        <label className="champ">Atouts (un par ligne)
          <textarea rows={3} value={demande.atouts} onChange={(e) => setDemande({ atouts: e.target.value })} placeholder={"ex. à 5 min de la gare\nécoles et commerces à pied\nquartier recherché"} />
        </label>
      </div>

      {!vide && <div className="grille2">
        <div>
          <h3>Points forts</h3>
          {d.forts.length ? <ul className="petit">{d.forts.map((f) => <li key={f.texte}>{f.texte}</li>)}</ul> : <p className="doux petit">Complète ton profil emprunteur.</p>}
        </div>
        <div>
          <h3>Points faibles (fiche interne)</h3>
          {d.faibles.length ? <ul className="petit">{d.faibles.map((f) => <li key={f.texte}>{f.texte}{f.parade && <div className="doux">→ {f.parade}</div>}</li>)}</ul> : <p className="doux petit">Aucun relevé.</p>}
        </div>
      </div>}
    </div>
  );
}
