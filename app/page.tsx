"use client";
// Tableau de bord : projets par type et par étape, derniers projets modifiés, accès rapides.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { calculerBilan } from "@/lib/bilan/calcul";
import { listerSuivis } from "@/lib/depot/projets";
import type { ProjetSuivi } from "@/lib/depot/conversion";
import { ETAPES_MDB, ETAPES_RP, LIBELLES_TYPES, libelleEtape, type TypeProjet } from "@/lib/pipeline";
import { classeMarge, dateFr, eur, pct } from "@/lib/format";
import { cibleVelocite, margeAnnualisee, velocitePortefeuille, VELOCITE_CIBLE_DEFAUT } from "@/lib/bilan/velocite";
import { preferencesCourantes } from "@/lib/depot/profil";
import Reprise from "@/components/projets/Reprise";
import { useSession } from "@/components/Session";

export default function TableauDeBord() {
  const { membre } = useSession();
  const [projets, setProjets] = useState<ProjetSuivi[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const charger = useCallback(() => { listerSuivis().then(setProjets).catch((e) => setErr(e.message)); }, []);
  useEffect(charger, [charger]);
  const [cible, setCible] = useState(VELOCITE_CIBLE_DEFAUT);
  useEffect(() => { preferencesCourantes().then((p) => p.velociteCible && setCible(p.velociteCible)); }, []);

  const actifs = (projets ?? []).filter((p) => !p.archive);
  // Vélocité de chaque projet : marge / CA × 12 / durée de portage
  const chiffres = new Map((projets ?? []).map((p) => {
    const r = calculerBilan(p.hypotheses);
    const d = p.hypotheses.financement.dureeMois;
    return [p.id, { r, d, vel: margeAnnualisee(r.margeSurCA, d) }] as const;
  }));
  const puceVel = (p: ProjetSuivi) => {
    const c = chiffres.get(p.id);
    return c?.vel == null ? "—" : <span className={`puce ${classeMarge(c.vel, cibleVelocite(p))}`} title={`${pct(c.r.margeSurCA)} de marge en ${c.d} mois`}>{pct(c.vel)}/an</span>;
  };
  const mdb = actifs.filter((p) => p.type === "MDB");
  const velMoyenne = velocitePortefeuille(mdb.map((p) => { const c = chiffres.get(p.id)!; return { margeSurCA: c.r.margeSurCA, ca: c.r.recettes.chiffreAffaires, dureeMois: c.d }; }));
  const classes = [...mdb].filter((p) => chiffres.get(p.id)?.vel != null).sort((a, b) => chiffres.get(b.id)!.vel! - chiffres.get(a.id)!.vel!);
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
          <div className="carte pile">
            <div className="entete">
              <h2>Vélocité du cash · projets MDB en cours</h2>
              <span className="doux petit">Marge / CA × 12 / durée de portage · cible {pct(cible, 0)}/an</span>
            </div>
            {velMoyenne == null ? (
              <p className="doux">Aucun projet MDB chiffré pour l'instant : la vélocité moyenne apparaîtra ici.</p>
            ) : (
              <>
                <div className="kpi"><span className={`v ${classeMarge(velMoyenne, cible)}`}>{pct(velMoyenne)}/an</span><span className="l">Vélocité moyenne, pondérée par le chiffre d'affaires de {mdb.length} projet{mdb.length > 1 ? "s" : ""}</span></div>
                <div className="defile">
                  <table className="t">
                    <thead><tr><th>Projet</th><th className="n">Vélocité</th><th className="n">Marge / CA</th><th className="n">Portage</th><th>Étape</th></tr></thead>
                    <tbody>
                      {classes.slice(0, 5).map((p) => {
                        const c = chiffres.get(p.id)!;
                        return (
                          <tr key={p.id}>
                            <td><Link href={`/bien?projet=${p.id}`}>{p.titre}</Link></td>
                            <td className="n">{puceVel(p)}</td>
                            <td className="n">{pct(c.r.margeSurCA)}</td>
                            <td className="n">{c.d} mois</td>
                            <td>{libelleEtape(p.type, p.etape)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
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
                      <td className="n">{p.type === "MDB" ? puceVel(p) : ""}</td>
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
