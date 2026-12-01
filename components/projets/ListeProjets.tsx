"use client";
// Liste des projets suivis d'un type (MDB ou RP), avec leur étape dans le pipeline.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { calculerBilan } from "@/lib/bilan/calcul";
import { enregistrerSuivi, listerSuivis, supprimerSuivi, depotPartage } from "@/lib/depot/projets";
import type { ProjetSuivi } from "@/lib/depot/conversion";
import { ARCHIVES, LIBELLES_TYPES, etapesDe, libelleEtape, type TypeProjet } from "@/lib/pipeline";
import { classeMarge, dateFr, eur, pct } from "@/lib/format";
import { useSession } from "@/components/Session";
import { cibleVelocite } from "@/lib/bilan/velocite";

/** Le membre connecté a créé ce projet (seul lui peut le rendre privé ou le partager). */
export const estCreateur = (p: ProjetSuivi, email: string | null | undefined) =>
  !!email && !!p.creePar && p.creePar.toLowerCase() === email.toLowerCase();

export default function ListeProjets({ type }: { type: TypeProjet }) {
  const { session } = useSession();
  const moi = session?.user.email;
  const [projets, setProjets] = useState<ProjetSuivi[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [archives, setArchives] = useState(false);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const [tri, setTri] = useState<"recent" | "velocite">("recent");
  const etapes = etapesDe(type);

  const charger = useCallback(() => {
    listerSuivis(type).then(setProjets).catch((e) => setErr(e.message));
  }, [type]);
  useEffect(charger, [charger]);

  async function changerEtape(p: ProjetSuivi, valeur: string) {
    const archive = ARCHIVES.some((a) => a.cle === valeur);
    try {
      await enregistrerSuivi(
        { ...p, etape: archive ? p.etape : valeur, archive, motifArchive: archive ? valeur : null },
        { evenement: archive ? "archive" : "etape" },
      );
      charger();
    } catch (e) { setErr((e as Error).message); }
  }

  async function basculerPrive(p: ProjetSuivi) {
    try {
      await enregistrerSuivi({ ...p, prive: !p.prive }, { evenement: p.prive ? "partage" : "prive" });
      charger();
    } catch (e) {
      const m = (e as Error).message;
      setErr(/prive/i.test(m) && /column|schema/i.test(m) ? "La base n'a pas encore l'option « privé » : lance le script SQL des projets privés dans Supabase." : m);
    }
  }

  async function supprimer(id: string) {
    try { await supprimerSuivi(id); setASupprimer(null); charger(); } catch (e) { setErr((e as Error).message); }
  }

  const velDe = (p: ProjetSuivi) => {
    const d = p.hypotheses.financement.dureeMois;
    return d > 0 ? (calculerBilan(p.hypotheses).margeSurCA * 12) / d : -Infinity;
  };
  const filtres = (projets ?? []).filter((p) => p.archive === archives);
  const visibles = tri === "velocite" ? [...filtres].sort((a, b) => velDe(b) - velDe(a)) : filtres;
  return (
    <div className="pile">
      <div className="entete">
        <h1>Projets {type}</h1>
        <span className="doux petit">{LIBELLES_TYPES[type]}{depotPartage() ? " · partagés entre Adrien et Maëva" : " · enregistrés dans ce navigateur"}</span>
      </div>
      {projets && (
        <div className="ligne" style={{ gap: 6 }}>
          {etapes.map((e) => {
            const n = projets.filter((p) => !p.archive && p.etape === e.cle).length;
            return n ? <span key={e.cle} className="puce">{e.libelle} · {n}</span> : null;
          })}
          <label className="ligne petit" style={{ marginLeft: "auto" }}>Trier
            <select value={tri} onChange={(e) => setTri(e.target.value as "recent" | "velocite")}>
              <option value="recent">par date de mise à jour</option>
              <option value="velocite">par vélocité</option>
            </select>
          </label>
          <label className="ligne petit"><input type="checkbox" checked={archives} onChange={(e) => setArchives(e.target.checked)} /> Archives</label>
        </div>
      )}
      {err && <p className="erreur">{err}</p>}
      {!projets && !err && <p className="chargement">Chargement des projets…</p>}
      {projets && visibles.length === 0 && (
        <div className="carte">
          <p>{archives ? "Aucun projet archivé." : <>Aucun projet {type} pour l'instant. Analyse un bien depuis <Link href="/analyse">Analyse</Link>, choisis le parcours « {type === "RP" ? "Résidence principale" : "Marchand de biens"} » en haut de l'analyse, puis clique sur « Enregistrer en projet ».</>}</p>
        </div>
      )}
      {visibles.length > 0 && (
        <div className="carte defile">
          <table className="t">
            <thead>
              <tr><th>Projet</th><th className="n" title="Marge annualisée selon la durée de portage">Vélocité</th><th>Étape</th><th className="n">Prix affiché</th><th className="n">Prix négocié</th><th className="n">Marge / CA</th><th className="n">Bénéfice net</th><th>Mis à jour</th><th></th></tr>
            </thead>
            <tbody>
              {visibles.map((p) => {
                const r = calculerBilan(p.hypotheses);
                const d = p.hypotheses.financement.dureeMois;
                const vel = d > 0 ? (r.margeSurCA * 12) / d : null;
                return (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/bien?projet=${p.id}`}>{p.titre}</Link>
                      {p.prive && <span className="puce" style={{ marginLeft: 6 }} title="Visible par toi seul">🔒 Privé</span>}
                      <div className="doux petit">{p.typeBien}{p.surface ? ` · ${p.surface} m²` : ""}</div>
                      {depotPartage() && estCreateur(p, moi) && (
                        <button className="lien petit" onClick={() => basculerPrive(p)}>{p.prive ? "Partager avec l'associé" : "Rendre privé"}</button>
                      )}
                    </td>
                    <td className="n">{vel == null ? "—" : <><span className={`puce ${classeMarge(vel, cibleVelocite(p))}`}>{pct(vel)}/an</span><div className="doux petit">{d} mois</div></>}</td>
                    <td>
                      <select value={p.archive ? p.motifArchive ?? "abandonne" : p.etape} onChange={(e) => changerEtape(p, e.target.value)} aria-label={`Étape de ${p.titre}`}>
                        {etapes.map((e) => <option key={e.cle} value={e.cle}>{e.libelle}</option>)}
                        <optgroup label="Archiver">
                          {ARCHIVES.map((a) => <option key={a.cle} value={a.cle}>{a.libelle}</option>)}
                        </optgroup>
                      </select>
                      {p.archive && <div className="doux petit">archivé à l'étape « {libelleEtape(type, p.etape)} »</div>}
                    </td>
                    <td className="n">{eur(p.prixAffiche)}</td>
                    <td className="n">{eur(p.hypotheses.prixAcquisition)}</td>
                    <td className="n"><span className={`puce ${classeMarge(r.margeSurCA, p.margeCible)}`}>{pct(r.margeSurCA)}</span></td>
                    <td className="n">{eur(r.beneficeNet)}</td>
                    <td>{dateFr(p.majLe)}{p.creePar && <div className="doux petit">{p.creePar.split("@")[0]}</div>}</td>
                    <td>
                      {aSupprimer === p.id ? (
                        <span className="ligne">
                          <button className="lien" onClick={() => supprimer(p.id)}>Confirmer</button>
                          <button className="lien" onClick={() => setASupprimer(null)}>Annuler</button>
                        </span>
                      ) : <button className="lien" onClick={() => setASupprimer(p.id)}>Supprimer</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
