"use client";
// Encart de la fiche d'un bien : études de marché qui couvrent son secteur, ou lancement d'une étude de la commune.
import { useEffect, useState } from "react";
import Link from "next/link";
import { etudeCouvre, listerEtudes, type EtudeEnregistree } from "@/lib/depot/etudes";
import { dateFr } from "@/lib/format";

export default function EtudesDuSecteur({ codeInsee, lon, lat, commune }: { codeInsee: string; lon: number; lat: number; commune?: string }) {
  const [etudes, setEtudes] = useState<Omit<EtudeEnregistree, "donnees">[]>([]);
  useEffect(() => {
    listerEtudes().then((l) => setEtudes(l.filter((e) => etudeCouvre(e.perimetre, { codeInsee, lon, lat })))).catch(() => setEtudes([]));
  }, [codeInsee, lon, lat]);
  return (
    <div className="carte pile">
      <div className="entete"><h2>Étude de marché du secteur</h2><Link className="btn" href={`/marche/etude?communes=${codeInsee}`}>Étudier {commune ?? "la commune"}</Link></div>
      {etudes.length ? (
        <ul className="petit">
          {etudes.map((e) => <li key={e.id}><Link href={`/marche/etude?id=${e.id}`}>{e.titre}</Link> <span className="doux">· {dateFr(e.majLe)}{e.synthese ? " · synthèse rédigée" : ""}</span></li>)}
        </ul>
      ) : <p className="doux petit">Aucune étude enregistrée ne couvre ce bien : prix, démographie, loyers, parc et concurrence de la commune en un clic.</p>}
    </div>
  );
}
