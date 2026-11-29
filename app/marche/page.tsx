"use client";
// Études de marché enregistrées et création d'une nouvelle étude.
import { useEffect, useState } from "react";
import Link from "next/link";
import { listerEtudes, type EtudeEnregistree } from "@/lib/depot/etudes";
import { polygoneValide } from "@/lib/etude/perimetre";
import { depotPartage } from "@/lib/depot/projets";
import { dateFr } from "@/lib/format";

export default function PageMarche() {
  const [etudes, setEtudes] = useState<Omit<EtudeEnregistree, "donnees">[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { listerEtudes().then(setEtudes).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="pile">
      <div className="entete">
        <div>
          <h1>Études de marché</h1>
          <p className="doux petit">Prix et dynamique DVF, démographie, loyers, parc de logements et concurrence d'un secteur{depotPartage() ? " · partagées entre Adrien et Maëva" : " · enregistrées dans ce navigateur"}.</p>
        </div>
        <Link className="btn principal" href="/marche/etude">Nouvelle étude</Link>
      </div>
      {err && <p className="erreur">{err}</p>}
      {!etudes && !err && <p className="chargement">Chargement des études…</p>}
      {etudes && !etudes.length && (
        <div className="carte"><p>Aucune étude pour l'instant. Choisis une ou plusieurs communes, ou dessine un quartier, pour lancer la première.</p></div>
      )}
      {etudes && etudes.length > 0 && (
        <div className="carte defile">
          <table className="t">
            <thead><tr><th>Secteur</th><th>Communes</th><th>Synthèse</th><th>Mise à jour</th></tr></thead>
            <tbody>
              {etudes.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/marche/etude?id=${e.id}`}>{e.titre}</Link>{e.prive && <span className="puce" style={{ marginLeft: 6 }}>🔒 Privée</span>}</td>
                  <td className="petit">{e.perimetre.communes.map((c) => c.nom).join(", ")}{polygoneValide(e.perimetre.polygone) ? " · quartier" : ""}</td>
                  <td className="petit">{e.synthese ? "Rédigée" : "—"}</td>
                  <td>{dateFr(e.majLe)}{e.creePar && <div className="doux petit">{e.creePar.split("@")[0]}</div>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
