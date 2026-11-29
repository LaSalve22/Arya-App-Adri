"use client";
// Tableau de bord : projets par type et par étape, derniers projets modifiés, accès rapides.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { calculerBilan } from "@/lib/bilan/calcul";
import { listerSuivis } from "@/lib/depot/projets";
import type { ProjetSuivi } from "@/lib/depot/conversion";
import { ETAPES_MDB, ETAPES_RP, LIBELLES_TYPES, libelleEtape, type TypeProjet } from "@/lib/pipeline";
import { dateFr, eur } from "@/lib/format";
import Reprise from "@/components/projets/Reprise";
import { useSession } from "@/components/Session";

export default function TableauDeBord() {
  const { membre } = useSession();
  const [projets, setProjets] = useState<ProjetSuivi[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const charger = useCallback(() => { listerSuivis().then(setProjets).catch((e) => setErr(e.message)); }, []);
  useEffect(charger, [charger]);

  const actifs = (projets ?? []).filter((p) => !p.archive);
  const bloc = (type: TypeProjet) => {
    const l = actifs.filter((p) => p.type === type);
    const etapes = type === "MDB" ? ETAPES_MDB : ETAPES_RP;
    const marge = l.reduce((s, p) => s + calculerBilan(p.hypotheses).beneficeBrut, 0);
    return (
      <div className="carte pile" key={type}>
        <div className="entete">
          <h2>Projets {type}</h2>
          <Link href={`/projets/${type.toLowerCase()}`} className="petit">Voir les {l.length} projet{l.length > 1 ? "s" : ""}</Link>
        </div>
        <p className="doux petit">{LIBELLES_TYPES[type]}{type === "MDB" && l.length ? ` · marge brute prévue ${eur(marge)}` : ""}</p>
        {l.length ? (
          <table className="t"><tbody>
            {etapes.map((e) => {
              const n = l.filter((p) => p.etape === e.cle).length;
              return n ? <tr key={e.cle}><td>{e.libelle}</td><td className="n">{n}</td></tr> : null;
            })}
          </tbody></table>
        ) : <p className="doux">Aucun projet {type} en cours.</p>}
      </div>
    );
  };

  return (
    <div className="pile">
      <div className="entete">
        <h1>{membre ? `Bonjour ${membre.nom}` : "Tableau de bord"}</h1>
        <div className="ligne">
          <Link className="btn principal" href="/analyse">Analyser un bien</Link>
          <Link className="btn" href="/importer">Importer une annonce</Link>
        </div>
      </div>
      <Reprise fini={charger} />
      {err && <p className="erreur">{err}</p>}
      {!projets && !err && <p className="chargement">Chargement des projets…</p>}
      {projets && (
        <>
          <div className="grille2">{bloc("MDB")}{bloc("RP")}</div>
          <div className="carte pile">
            <h2>Derniers projets modifiés</h2>
            {projets.length ? (
              <div className="defile">
                <table className="t"><tbody>
                  {projets.slice(0, 6).map((p) => (
                    <tr key={p.id}>
                      <td><Link href={`/bien?projet=${p.id}`}>{p.titre}</Link></td>
                      <td><span className="puce">{p.type}</span>{p.prive && <span className="puce" style={{ marginLeft: 4 }} title="Visible par toi seul">🔒</span>}</td>
                      <td>{p.archive ? "Archivé" : libelleEtape(p.type, p.etape)}</td>
                      <td className="n">{dateFr(p.majLe)}</td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            ) : <p className="doux">Aucun projet pour l'instant : analyse un bien puis enregistre-le en projet.</p>}
          </div>
        </>
      )}
    </div>
  );
}
