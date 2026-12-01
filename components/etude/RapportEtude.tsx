"use client";
// Affichage d'une étude de marché : synthèse, prix et dynamique, typologies, démographie, loyers, parc, concurrence.
import dynamic from "next/dynamic";
import type { Etude, EtudeCommune } from "@/lib/etude/construire";
import type { AnneeDVF } from "@/lib/etude/dvf";
import type { Segmentation } from "@/lib/etude/segments";
import { LIBELLES_LOYER, LIBELLES_TYPES_ETUDE, NAF_ETUDE, TAILLES, TYPES_ETUDE, type NafEtude, type TypeLoyer } from "@/lib/etude/libelles";
import { classeConfiance, classeLiquidite, etudeAJour, LIBELLES_NIVEAU, lectureBassin, liquiditeEtude, rendementsEtude, valeurAnnee } from "@/lib/etude/affichage";
import { CHOIX_TRAVAUX, coefficientNet, NET_PAR_DEFAUT, TRAVAUX_PAR_DEFAUT } from "@/lib/etude/rendement";
import { dateFr, eur, m2, pct } from "@/lib/format";
import { Barres, Courbe } from "./Graphiques";

/** Couleurs officielles des étiquettes DPE. */
const COULEURS_DPE: Record<string, string> = { A: "#009c6d", B: "#52b153", C: "#78bd76", D: "#e0d30f", E: "#f0b40f", F: "#eb8235", G: "#d7221f" };

const CarteSecteur = dynamic(() => import("./CarteSecteur"), { ssr: false, loading: () => <div className="carte-map chargement">Chargement de la carte…</div> });

const nb = (v: number | null | undefined, d = 0) => (v == null ? "—" : v.toLocaleString("fr-FR", { maximumFractionDigits: d }));
const signe = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${pct(v)}`);
const classeNote = (n: string) => (/très|^favorable/i.test(n) ? "bon" : n === "Mitigé" ? "moyen" : "mauvais");

function Indispo({ bloc }: { bloc: { ok: boolean; erreur?: string } }) {
  return bloc.ok ? null : <span className="doux petit" title={bloc.erreur}>indisponible</span>;
}

export default function RapportEtude({ etude, centre, travaux = TRAVAUX_PAR_DEFAUT, setTravaux }: {
  etude: Etude; centre: { lon: number; lat: number } | null; travaux?: number; setTravaux?: (v: number) => void;
}) {
  const d = etude.dvf;
  const plusieurs = etude.communes.length > 1;
  const aJour = etudeAJour(etude);
  const liq = liquiditeEtude(etude);
  const rend = rendementsEtude(etude, travaux);
  const conf = etude.synthese.confiance;
  const segM = d.segments?.Maison;
  const ventesAn = liq ? liq.logementsAn : d.parAnnee.toutes.length ? d.total / d.parAnnee.toutes.length : 0;

  return (
    <div className="pile">
      {!aJour && <p className="alerte petit">Étude calculée avec l'ancienne méthode (médiane unique, liquidité tous types) : clique sur « Actualiser » pour la recalculer.</p>}
      {/* ---------- Synthèse ---------- */}
      <div className="carte pile">
        <div className="entete">
          <h2>Synthèse du secteur</h2>
          <span className="ligne" style={{ gap: 6 }}>
            <span className={`puce ${classeNote(etude.synthese.note)}`}>{etude.synthese.note} · {etude.synthese.score}/100</span>
            {conf && <span className={`puce ${classeConfiance(conf.niveau)}`} title={conf.raison}>{conf.libelle}</span>}
          </span>
        </div>
        <div className="grille3">
          {segM?.forme === "segmente" ? (
            <>
              <div className="kpi"><span className="v">{m2(segM.aRenover!.mediane)}</span><span className="l">Maisons à rénover ({nb(segM.aRenover!.nb)} ventes)</span></div>
              <div className="kpi"><span className="v">{m2(segM.habitable!.mediane)}</span><span className="l">Maisons habitables ({nb(segM.habitable!.nb)} ventes)</span></div>
            </>
          ) : (
            <>
              <div className="kpi"><span className="v">{d.parType.Appartement ? m2(d.parType.Appartement.mediane) : "—"}</span><span className="l">Appartements, prix médian ({nb(d.parType.Appartement?.nb)} ventes)</span></div>
              <div className="kpi"><span className="v">{d.parType.Maison ? m2(d.parType.Maison.mediane) : "—"}</span><span className="l">Maisons, prix médian ({nb(d.parType.Maison?.nb)} ventes)</span></div>
            </>
          )}
          <div className="kpi">
            <span className="v">{nb(ventesAn, 1)}</span>
            <span className="l">{liq ? <>Ventes de logements par an · <span className={`puce ${classeLiquidite(liq.niveau)}`}>{liq.niveau === "etroit" ? "marché étroit" : liq.niveau === "liquide" ? "marché liquide" : "activité moyenne"}</span></> : "Ventes par an (tous types)"}</span>
          </div>
          <div className="kpi"><span className="v">{nb(etude.totaux.population)}</span><span className="l">Habitants</span></div>
          <div className="kpi"><span className="v">{rend.length ? rend.map((r) => pct(r.brutHabitable)).join(" / ") : "—"}</span><span className="l">Rendement brut, biens habitables {rend.map((r) => r.type.toLowerCase() + "s").join(" / ")}</span></div>
          <div className="kpi"><span className="v">{liq?.rotation != null ? pct(liq.rotation) : "—"}</span><span className="l">Rotation du parc par an</span></div>
        </div>
        {liq && <p className={liq.niveau === "etroit" ? "alerte petit" : "petit"}><strong>{liq.libelle}.</strong>{liq.niveau === "etroit" ? " Prévoir un délai de revente plus long dans la durée de portage." : ""}</p>}
        <div className="grille2">
          <div>
            <h3>Forces</h3>
            <ul className="petit">{etude.synthese.signaux.filter((s) => s.sens === "fort").map((s) => <li key={s.texte}>{s.texte}</li>)}</ul>
          </div>
          <div>
            <h3>Points de vigilance</h3>
            <ul className="petit">{etude.synthese.signaux.filter((s) => s.sens === "faible").map((s) => <li key={s.texte}>{s.texte}</li>)}</ul>
          </div>
        </div>
        <p className="doux petit">
          Score automatique : profondeur du marché, écart entre biens à rénover et habitables, rendement réaliste, dynamique des prix (si l'échantillon suffit), démographie, vacance, concurrence du bassin.
          {etude.synthese.plafond ? ` Plafonné à ${etude.synthese.plafond} : moins de 10 ventes de logements par an.` : ""}
          {conf ? ` ${conf.libelle} : ${conf.raison}.` : ""}
        </p>
      </div>

      {/* ---------- Fiabilité ---------- */}
      {etude.fiabilite && etude.fiabilite.length > 0 && (
        <div className="carte pile">
          <h2>Fiabilité des données</h2>
          <ul className="petit">
            {etude.fiabilite.map((f) => <li key={f.texte} className={f.gravite === "alerte" ? undefined : "doux"}>{f.gravite === "alerte" ? "⚠ " : ""}{f.texte}</li>)}
          </ul>
        </div>
      )}

      {/* ---------- Prix et dynamique ---------- */}
      <div className="carte pile">
        <h2>Prix et dynamique</h2>
        {etude.erreursDVF.length > 0 && <p className="alerte petit">DVF incomplet : {etude.erreursDVF.join(" ; ")}</p>}
        <p className="doux petit">{nb(d.total)} ventes DVF {d.periode ? `du ${dateFr(d.periode.debut)} au ${dateFr(d.periode.fin)}` : ""}, valeurs aberrantes écartées.</p>
        <div className="defile">
          <table className="t">
            <thead><tr><th>Type</th><th className="n">Ventes</th><th className="n">Prix médian au m²</th><th className="n">Fourchette (25 %–75 %)</th><th className="n">Prix médian</th><th className="n">Surface médiane</th></tr></thead>
            <tbody>
              {TYPES_ETUDE.filter((t) => d.parType[t]).map((t) => {
                const s = d.parType[t]!;
                const unite = t === "Dependance";
                return (
                  <tr key={t}>
                    <td>{LIBELLES_TYPES_ETUDE[t]}</td><td className="n">{nb(s.nb)}</td>
                    <td className="n">{unite ? "—" : m2(s.mediane)}</td><td className="n">{unite ? "—" : `${m2(s.p25)} – ${m2(s.p75)}`}</td>
                    <td className="n">{eur(s.prixMedian)}</td><td className="n">{unite ? "—" : `${nb(s.surfaceMediane)} m²`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {d.segments && (["Maison", "Appartement"] as const).map((t) => <Segments key={t} type={t} s={d.segments[t]} />)}
        <div className="grille2">
          <div>
            <h3>Prix médian au m² par année</h3>
            <Courbe format={(v) => `${nb(v)} €`} series={[
              { nom: "Appartements", points: d.parAnnee.Appartement.map((a) => ({ x: a.annee, y: valeurAnnee(a).valeur ?? 0 })) },
              { nom: "Maisons", points: d.parAnnee.Maison.map((a) => ({ x: a.annee, y: valeurAnnee(a).valeur ?? 0 })), pointille: true },
            ]} />
            <TableAnnees app={d.parAnnee.Appartement} mai={d.parAnnee.Maison} />
            <p className="doux petit">
              {(["Appartement", "Maison"] as const).filter((t) => d.parType[t]).map((t) => {
                const e = d.evolution?.[t];
                const lib = t === "Maison" ? "Maisons" : "Appartements";
                if (!e) return null;
                return <span key={t}>{lib} : {e.un_an != null ? `${signe(e.un_an)} sur un an` : `sur un an, ${e.raisonUnAn ?? "—"}`} ; {e.depuis_debut != null ? `${signe(e.depuis_debut)} entre ${e.anneeDebut} et ${e.anneeFin}` : `sur la période, ${e.raisonDepuis ?? "—"}`}. </span>;
              })}
              Une année de moins de 5 ventes est remplacée par la médiane glissante sur 3 ans.
            </p>
          </div>
          <div>
            <h3>Nombre de ventes par an (tous types)</h3>
            <Barres lignes={d.parAnnee.toutes.map((a) => ({ libelle: a.annee, valeur: a.nb }))} format={(v) => nb(v)} />
            {liq && (
              <table className="t" style={{ marginTop: 8 }}>
                <thead><tr><th>Liquidité</th><th className="n">Par an</th></tr></thead>
                <tbody>
                  <tr><td>Maisons</td><td className="n">{nb(liq.maisonsAn, 1)}</td></tr>
                  <tr><td>Appartements</td><td className="n">{nb(liq.appartementsAn, 1)}</td></tr>
                  <tr><td><strong>Logements</strong></td><td className="n"><strong>{nb(liq.logementsAn, 1)}</strong></td></tr>
                  <tr><td className="doux">Terrains, garages, locaux (hors liquidité)</td><td className="n doux">{nb(liq.autresAn, 1)}</td></tr>
                  <tr><td>Rotation (logements vendus / parc)</td><td className="n">{liq.rotation != null ? pct(liq.rotation) : "—"}</td></tr>
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* ---------- Typologies ---------- */}
      <div className="carte pile">
        <h2>Typologies</h2>
        <div className="grille2">
          <div>
            <h3>Ce qui se vend (appartements et maisons)</h3>
            <Barres lignes={d.typologies.map((t) => ({ libelle: t.taille, valeur: t.part, note: `(${nb(t.nb)})` }))} format={(v) => pct(v, 0)} />
          </div>
          <div className="defile">
            <table className="t">
              <thead><tr><th>Taille</th><th className="n">Appart. €/m²</th><th className="n">Appart. prix</th><th className="n">Maison €/m²</th><th className="n">Maison prix</th></tr></thead>
              <tbody>
                {TAILLES.map((k) => {
                  const a = d.parTaille.Appartement[k], m = d.parTaille.Maison[k];
                  return (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="n">{a ? m2(a.mediane) : "—"}</td><td className="n">{a ? eur(a.prixMedian) : "—"}</td>
                      <td className="n">{m ? m2(m.mediane) : "—"}</td><td className="n">{m ? eur(m.prixMedian) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {plusieurs && <Comparatif communes={etude.communes} />}

      {/* ---------- Démographie ---------- */}
      <div className="carte pile">
        <h2>Démographie, revenus et logements</h2>
        <div className="defile">
          <table className="t">
            <thead><tr><th>Commune</th><th className="n">Habitants</th><th className="n">Évolution / an</th><th className="n">Niveau de vie médian</th><th className="n">Taux de pauvreté</th><th className="n">Logements</th><th className="n">Vacants</th><th className="n">Résid. secondaires</th><th className="n">Propriétaires</th><th className="n">Maisons</th></tr></thead>
            <tbody>
              {etude.communes.map((c) => {
                const l = c.logements.ok ? c.logements.data : null;
                const r = c.revenus.ok ? c.revenus.data : null;
                return (
                  <tr key={c.commune.code}>
                    <td>{c.commune.nom}</td>
                    <td className="n">{nb(c.commune.population)}</td>
                    <td className="n">{c.croissance ? `${signe(c.croissance.annuelle)} depuis ${c.croissance.depuis}` : <Indispo bloc={c.historique} />}</td>
                    <td className="n">{r?.niveauVieMedian ? `${eur(r.niveauVieMedian)}/an` : <Indispo bloc={c.revenus} />}</td>
                    <td className="n">{r?.tauxPauvrete != null ? pct(r.tauxPauvrete, 0) : "—"}</td>
                    <td className="n">{l ? nb(l.total) : <Indispo bloc={c.logements} />}</td>
                    <td className="n">{l?.total ? pct(l.vacants / l.total) : "—"}</td>
                    <td className="n">{l?.total ? pct(l.secondaires / l.total) : "—"}</td>
                    <td className="n">{l?.principales ? pct(l.proprietaires / l.principales, 0) : "—"}</td>
                    <td className="n">{l?.total ? pct(l.maisons / l.total, 0) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {etude.communes.length === 1 && etude.communes[0].historique.ok && (
          <Courbe format={(v) => nb(v)} series={[{ nom: "Habitants", points: etude.communes[0].historique.data.map((p) => ({ x: String(p.annee), y: p.population })) }]} />
        )}
        <p className="doux petit">INSEE : recensements (population, logements) et Filosofi (revenus). Propriétaires en % des résidences principales.</p>
        <Bassin etude={etude} />
      </div>

      {/* ---------- Loyers et rendement ---------- */}
      <div className="carte pile">
        <h2>Loyers et rendement locatif</h2>
        <div className="defile">
          <table className="t">
            <thead><tr><th>Commune</th>{(Object.keys(LIBELLES_LOYER) as TypeLoyer[]).map((t) => <th key={t} className="n">{LIBELLES_LOYER[t]}</th>)}<th className="n">Brut habitable</th></tr></thead>
            <tbody>
              {etude.communes.map((c) => {
                const l = c.loyers.ok ? c.loyers.data : null;
                return (
                  <tr key={c.commune.code}>
                    <td>{c.commune.nom}{l ? <span className="doux petit"> ({l.annee})</span> : null}</td>
                    {(Object.keys(LIBELLES_LOYER) as TypeLoyer[]).map((t) => {
                      const x = l?.parType[t];
                      return <td key={t} className="n" title={x?.maille ? `Estimation : ${x.maille}` : undefined}>{x ? `${nb(x.m2, 1)} €/m²` : c.loyers.ok ? "—" : <Indispo bloc={c.loyers} />}</td>;
                    })}
                    <td className="n">{c.rendements.length ? c.rendements.map((r) => `${r.type === "Appartement" ? "app." : "mais."} ${pct(r.brutHabitable)}`).join(" · ") : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rend.length > 0 && (
          <>
            <div className="entete">
              <h3>Rendement réaliste du secteur</h3>
              {setTravaux && (
                <label className="ligne petit">Travaux de rénovation
                  <select value={travaux} onChange={(e) => setTravaux(Number(e.target.value))}>
                    {CHOIX_TRAVAUX.map((v) => <option key={v} value={v}>{nb(v)} €/m²</option>)}
                  </select>
                </label>
              )}
            </div>
            <div className="defile">
              <table className="t">
                <thead><tr><th>Type</th><th className="n">Loyer (fourchette)</th><th className="n">Prix habitable</th><th className="n">Brut habitable</th><th className="n">Net estimé</th><th className="n">À rénover + {nb(travaux)} € de travaux</th><th className="n">Brut</th><th className="n">Net estimé</th></tr></thead>
                <tbody>
                  {rend.map((r) => (
                    <tr key={r.type}>
                      <td>{r.type === "Maison" ? "Maisons" : "Appartements"}{r.mailleFragile && <span className="puce moyen" style={{ marginLeft: 6 }} title="Loyer estimé hors de la commune ou sur moins de 30 annonces">maille fragile</span>}</td>
                      <td className="n">{nb(r.loyerM2, 1)} €/m²{r.loyerBas != null && r.loyerHaut != null ? <div className="doux petit">{nb(r.loyerBas, 1)} – {nb(r.loyerHaut, 1)}</div> : null}</td>
                      <td className="n">{m2(r.prixHabitable)}</td>
                      <td className="n"><strong>{pct(r.brutHabitable)}</strong>{r.fourchetteHabitable ? <div className="doux petit">{pct(r.fourchetteHabitable[0])} – {pct(r.fourchetteHabitable[1])}</div> : null}</td>
                      <td className="n">{pct(r.netHabitable)}</td>
                      <td className="n">{r.prixRenove != null ? m2(r.prixRenove) : <span className="doux petit">marché non segmenté</span>}</td>
                      <td className="n">{r.brutRenove != null ? <strong>{pct(r.brutRenove)}</strong> : "—"}</td>
                      <td className="n">{pct(r.netRenove)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="doux petit">
          Carte des loyers du ministère du Logement : loyers d'annonce charges comprises, par mois. Rendement brut = loyer × 12 / prix au m² du segment habitable (pas la médiane de toutes les ventes).
          {" "}Net estimé = brut × {nb(coefficientNet(NET_PAR_DEFAUT) * 100)} % (vacance d'un mois par an, gestion {pct(NET_PAR_DEFAUT.gestion, 0)}, charges non récupérables et taxe foncière {pct(NET_PAR_DEFAUT.charges, 0)} des loyers).
        </p>
      </div>

      {/* ---------- Parc et DPE ---------- */}
      <Parc etude={etude} />

      {/* ---------- Concurrence ---------- */}
      <Concurrence etude={etude} />

      {/* ---------- Risques et PLU (quartier dessiné) ---------- */}
      {etude.risques && (
        <div className="carte pile">
          <h2>Risques et urbanisme au centre du quartier</h2>
          {etude.risques.ok ? (
            <p className="petit">{etude.risques.data.risques.length ? etude.risques.data.risques.join(" · ") : "Aucun risque recensé."}{etude.risques.data.argiles ? ` · Argiles : ${etude.risques.data.argiles}` : ""}</p>
          ) : <p className="doux petit">Risques indisponibles.</p>}
          {etude.urbanisme?.ok && etude.urbanisme.data.zone && <p className="petit">PLU : zone {etude.urbanisme.data.zone.libelle}{etude.urbanisme.data.zone.libelleLong ? ` · ${etude.urbanisme.data.zone.libelleLong}` : ""}</p>}
        </div>
      )}

      {centre && (
        <div className="carte pile">
          <h2>Ventes du secteur</h2>
          <CarteSecteur centre={centre} polygone={etude.perimetre.polygone ?? []} dessin={false} ajouter={() => {}} points={etude.points} />
        </div>
      )}

      <p className="doux petit">
        Étude du {dateFr(etude.date)}. Sources publiques : DVF (Etalab), INSEE (recensement, Filosofi), carte des loyers (ministère du Logement),
        ADEME (DPE), annuaire des entreprises (INSEE / INPI), Géorisques et Géoportail de l'urbanisme.
      </p>
    </div>
  );
}

function Comparatif({ communes }: { communes: EtudeCommune[] }) {
  return (
    <div className="carte pile">
      <h2>Comparatif des communes</h2>
      <div className="defile">
        <table className="t">
          <thead><tr><th>Commune</th><th className="n">Appart. €/m²</th><th className="n">Évol.</th><th className="n">Maison €/m²</th><th className="n">Évol.</th><th className="n">Ventes / an</th><th className="n">Habitants</th><th className="n">Marchands de biens</th></tr></thead>
          <tbody>
            {communes.map((c) => {
              const d = c.dvf;
              const ventesAn = d && d.parAnnee.toutes.length ? d.total / d.parAnnee.toutes.length : null;
              return (
                <tr key={c.commune.code}>
                  <td>{c.commune.nom}</td>
                  <td className="n">{d?.parType.Appartement ? m2(d.parType.Appartement.mediane) : "—"}</td>
                  <td className="n">{signe(d?.evolution.Appartement?.depuis_debut)}</td>
                  <td className="n">{d?.parType.Maison ? m2(d.parType.Maison.mediane) : "—"}</td>
                  <td className="n">{signe(d?.evolution.Maison?.depuis_debut)}</td>
                  <td className="n">{nb(ventesAn)}</td>
                  <td className="n">{nb(c.commune.population)}</td>
                  <td className="n">{c.entreprises.ok ? nb(c.entreprises.data["68.10Z"].total) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Parc({ etude }: { etude: Etude }) {
  const dpes = etude.communes.map((c) => (c.dpe.ok ? c.dpe.data : null)).filter(Boolean);
  if (!dpes.length) return null;
  const etiq: Record<string, number> = {};
  const periodes = new Map<string, number>();
  for (const x of dpes) {
    for (const [e, n] of Object.entries(x!.etiquettes)) etiq[e] = (etiq[e] ?? 0) + n;
    for (const p of x!.periodes) periodes.set(p.periode, (periodes.get(p.periode) ?? 0) + p.nb);
  }
  const total = Object.values(etiq).reduce((a, n) => a + n, 0);
  return (
    <div className="carte pile">
      <h2>Parc de logements et DPE</h2>
      <div className="grille2">
        <div>
          <h3>Étiquettes DPE ({nb(total)} diagnostics)</h3>
          <Barres lignes={["A", "B", "C", "D", "E", "F", "G"].map((e) => ({ libelle: e, valeur: (etiq[e] ?? 0) / (total || 1), note: `(${nb(etiq[e] ?? 0)})`, couleur: COULEURS_DPE[e] }))} format={(v) => pct(v, 1)} />
          <p className="petit">Passoires F et G : <strong>{pct(((etiq.F ?? 0) + (etiq.G ?? 0)) / (total || 1))}</strong> des logements diagnostiqués.</p>
        </div>
        <div>
          <h3>Époque de construction</h3>
          <Barres lignes={[...periodes.entries()].map(([p, n]) => ({ libelle: p, valeur: n }))} format={(v) => nb(v)} />
        </div>
      </div>
      {etude.couvertureDPE && (
        <p className="petit">
          {nb(etude.couvertureDPE.nb)} DPE pour {etude.couvertureDPE.parc != null ? `${nb(etude.couvertureDPE.parc)} logements` : "un parc inconnu"}
          {etude.couvertureDPE.couverture != null ? <> : couverture de <strong>{pct(etude.couvertureDPE.couverture, 0)}</strong> du parc.</> : "."}
        </p>
      )}
      {etude.couvertureDPE?.alertes.map((a) => <p key={a} className="alerte petit">{a}</p>)}
      <p className="doux petit">ADEME : DPE réalisés depuis juillet 2021 (ventes, locations, travaux). Ils reflètent les biens qui ont changé de main, pas tout le parc.</p>
    </div>
  );
}

function Concurrence({ etude }: { etude: Etude }) {
  const parNaf = (n: NafEtude) => etude.communes.reduce((a, c) => a + (c.entreprises.ok ? c.entreprises.data[n].total : 0), 0);
  const indispo = etude.communes.some((c) => !c.entreprises.ok);
  const b = etude.concurrence?.ok ? etude.concurrence.data : null;
  const ou = b ? (b.portee === "rayon" ? `dans un rayon de ${b.rayon} km` : "dans l'intercommunalité") : "";
  const mdbCommune = parNaf("68.10Z");
  const liste = b
    ? b.parNaf["68.10Z"].liste
    : etude.communes.flatMap((c) => (c.entreprises.ok ? c.entreprises.data["68.10Z"].liste.map((e) => ({ ...e, commune: c.commune.nom })) : []));
  return (
    <div className="carte pile">
      <h2>Concurrence : achat-revente et immobilier</h2>
      {indispo && <p className="alerte petit">Annuaire des entreprises indisponible pour une partie des communes.</p>}
      <div className="defile">
        <table className="t">
          <thead><tr><th>Activité</th><th className="n">{plusieursCommunes(etude) ? "Communes étudiées" : "Commune"}</th>{b && <th className="n">Bassin ({b.portee === "rayon" ? `${b.rayon} km` : "EPCI"})</th>}</tr></thead>
          <tbody>
            {(Object.keys(NAF_ETUDE) as NafEtude[]).map((n) => (
              <tr key={n}><td>{NAF_ETUDE[n]} <span className="doux petit">({n})</span></td><td className="n">{nb(parNaf(n))}</td>{b && <td className="n"><strong>{nb(b.parNaf[n].total)}</strong></td>}</tr>
            ))}
          </tbody>
        </table>
      </div>
      {b && mdbCommune < 3 && (
        <p className="petit">
          {mdbCommune === 0 ? "0 marchand de biens dans la commune" : `Seulement ${mdbCommune} marchand${mdbCommune > 1 ? "s" : ""} de biens dans la commune`} ne signifie pas une absence de concurrence :
          {" "}les {nb(b.parNaf["68.10Z"].total)} opérateurs installés {ou} interviennent aussi ici, de même que les agences du bassin.
        </p>
      )}
      {!b && etude.concurrence && <p className="alerte petit">Concurrence du bassin indisponible : seuls les marchands de biens de la commune sont comptés.</p>}
      {liste.length > 0 && (
        <div className="defile">
          <table className="t">
            <thead><tr><th>Marchand de biens{b ? " (les plus proches)" : ""}</th><th>Adresse</th>{b && <th className="n">Distance</th>}<th className="n">Création</th><th className="n">SIREN</th></tr></thead>
            <tbody>
              {liste.slice(0, b ? 15 : 50).map((e) => (
                <tr key={`${e.siren}-${e.commune}`}>
                  <td>{e.nom}{e.categorie ? <span className="doux petit"> · {e.categorie}</span> : null}</td>
                  <td className="petit">{e.adresse}</td>
                  {b && <td className="n">{e.distance != null ? `${nb(e.distance, 1)} km` : "—"}</td>}
                  <td className="n">{e.creation ? e.creation.slice(0, 4) : "—"}</td>
                  <td className="n"><a href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${e.siren}`} target="_blank" rel="noreferrer">{e.siren}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="doux petit">Sociétés actives avec un établissement déclaré en activité 68.10Z (achat-revente), 41.10A (promotion) ou 68.31Z (agences). Un marchand de biens enregistré sous un autre code n'apparaît pas.</p>
    </div>
  );
}

const plusieursCommunes = (e: Etude) => e.communes.length > 1;

const LIBELLES_SEGMENTS = [["aRenover", "À rénover"], ["aRafraichir", "À rafraîchir"], ["habitable", "Habitable / rénové"]] as const;

function Segments({ type, s }: { type: "Maison" | "Appartement"; s: Segmentation }) {
  if (!s.ensemble || s.forme === "insuffisant") return null;
  const nom = type === "Maison" ? "Maisons" : "Appartements";
  if (s.forme === "homogene") return <p className="petit">{nom} : marché homogène ({nb(s.ensemble.nb)} ventes, {m2(s.ensemble.p25)} – {m2(s.ensemble.p75)}), pas de segment à rénover distinct.</p>;
  return (
    <div>
      <h3>{nom} : segments du marché</h3>
      <div className="defile">
        <table className="t">
          <thead><tr><th>Segment</th><th className="n">Ventes</th><th className="n">Prix médian au m²</th><th className="n">Fourchette (25 %–75 %)</th><th className="n">Prix médian</th><th className="n">Surface médiane</th></tr></thead>
          <tbody>
            {LIBELLES_SEGMENTS.filter(([k]) => s[k]).map(([k, l]) => {
              const g = s[k]!;
              return (
                <tr key={k}>
                  <td>{l}{g.nb < 5 ? <span className="doux petit"> · petit effectif</span> : null}</td><td className="n">{nb(g.nb)}</td>
                  <td className="n"><strong>{m2(g.mediane)}</strong></td><td className="n">{m2(g.p25)} – {m2(g.p75)}</td>
                  <td className="n">{eur(g.prixMedian)}</td><td className="n">{nb(g.surfaceMediane)} m²</td>
                </tr>
              );
            })}
            <tr className="doux"><td>Tout le marché</td><td className="n">{nb(s.ensemble.nb)}</td><td className="n">{m2(s.ensemble.mediane)}</td><td className="n">{m2(s.ensemble.p25)} – {m2(s.ensemble.p75)}</td><td className="n">{eur(s.ensemble.prixMedian)}</td><td className="n">{nb(s.ensemble.surfaceMediane)} m²</td></tr>
          </tbody>
        </table>
      </div>
      <p className="doux petit">
        Seuils naturels des prix au m² : {s.seuils.map((x) => m2(x)).join(" et ")}. Écart habitable / à rénover : × {nb(s.ecart, 1)}.
        {" "}La médiane de tout le marché tombe entre les groupes et ne correspond à aucun bien réel : raisonner par segment.
      </p>
    </div>
  );
}

function TableAnnees({ app, mai }: { app: AnneeDVF[]; mai: AnneeDVF[] }) {
  const types = [["Appartements", app], ["Maisons", mai]].filter(([, l]) => (l as AnneeDVF[]).some((a) => a.nb > 0)) as [string, AnneeDVF[]][];
  if (!types.length) return null;
  const cellule = (a: AnneeDVF | undefined) => {
    if (!a) return "—";
    const v = valeurAnnee(a);
    return v.mode === "annee" ? m2(v.valeur) : v.mode === "glissante" ? <span title="Médiane des ventes de N−1, N et N+1">{m2(v.valeur)} <span className="doux petit">≈ 3 ans</span></span> : <span className="doux petit">échantillon insuffisant</span>;
  };
  return (
    <div className="defile">
      <table className="t">
        <thead><tr><th>Année</th>{types.map(([n]) => <th key={n} className="n">{n} (ventes)</th>)}</tr></thead>
        <tbody>
          {types[0][1].map((a, i) => (
            <tr key={a.annee}>
              <td>{a.annee}</td>
              {types.map(([n, l]) => <td key={n} className="n">{cellule(l[i])} <span className="doux petit">({l[i]?.nb ?? 0})</span></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bassin({ etude }: { etude: Etude }) {
  const b = etude.bassin;
  if (!b) return null;
  if (!b.ok) return <p className="doux petit">Bassin de vie indisponible ({b.erreur}).</p>;
  const t = b.data.territoires;
  if (!t.length) return null;
  const evol = (x: (typeof t)[number]) => x.demographie?.croissance != null && x.demographie.precedent ? `${signe(x.demographie.croissance)} (${x.demographie.precedent.annee}-${x.demographie.annee})` : "—";
  return (
    <div>
      <h3>Bassin de vie{b.data.epci ? ` : ${b.data.epci.nom}` : ""}</h3>
      <div className="defile">
        <table className="t">
          <thead><tr><th>Territoire</th><th className="n">Habitants</th><th className="n">Évolution / an</th><th className="n">65 ans et +</th><th className="n">Chômage 15-64 ans</th><th className="n">Locataires</th></tr></thead>
          <tbody>
            {t.map((x) => (
              <tr key={x.code}>
                <td>{x.nom}<div className="doux petit">{LIBELLES_NIVEAU[x.niveau]}</div></td>
                <td className="n">{nb(x.demographie?.population)}</td>
                <td className="n">{evol(x)}</td>
                <td className="n">{x.demographie?.part65 != null ? pct(x.demographie.part65, 0) : "—"}</td>
                <td className="n">{x.chomage ? pct(x.chomage.taux) : "—"}</td>
                <td className="n">{x.partLocataires != null ? pct(x.partLocataires, 0) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="doux petit">{lectureBassin(t)} Recensement INSEE (population par âge, activité). Chômage au sens du recensement : chômeurs / actifs de 15 à 64 ans. Locataires en % des résidences principales.</p>
    </div>
  );
}

