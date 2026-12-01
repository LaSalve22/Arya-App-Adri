"use client";
// Parcours résidence principale : prix d'achat, revente, apport, prêt immobilier, durée de détention, charges.
import ComparatifRP from "@/components/ComparatifRP";
import { ChampRevente } from "@/components/Bilan";
import { Num } from "./ui";
import type { PropsOnglet } from "./types";

export default function AchatRP({ etat, setEtat }: PropsOnglet) {
  const h = etat.hypotheses;
  return (
    <div className="pile">
      <div className="carte pile">
        <div className="entete"><h2>Achat et revente</h2><span className="doux petit">Achat en nom propre pour y habiter, puis revente</span></div>
        <div className="grille3">
          <label className="champ">Prix d'achat (€)<Num v={h.prixAcquisition} set={(n) => setEtat({ ...etat, hypotheses: { ...h, prixAcquisition: n } })} /></label>
          <ChampRevente h={h} setH={(x) => setEtat({ ...etat, hypotheses: x })} />
        </div>
        <p className="doux petit">Travaux : onglet « Travaux ». Prix de revente : ventes DVF du secteur (onglet « Ventes DVF et DPE ») ou saisis-le ici.</p>
      </div>
      <ComparatifRP h={h} rp={etat.rp} setRp={(rp) => setEtat({ ...etat, rp })} mode="params" />
    </div>
  );
}
