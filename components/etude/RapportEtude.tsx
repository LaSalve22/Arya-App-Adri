"use client";
// Affichage d'une étude de marché : synthèse, prix et dynamique, typologies, démographie, loyers, parc, concurrence.
import dynamic from "next/dynamic";
import type { Etude, EtudeCommune } from "@/lib/etude/construire";
import { LIBELLES_LOYER, LIBELLES_TYPES_ETUDE, NAF_ETUDE, TAILLES, TYPES_ETUDE, type NafEtude, type TypeLoyer } from "@/lib/etude/libelles";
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

export default function RapportEtude({ etude, centre }: { etude: Etude; centre: { lon: number; lat: number } | null }) {
  const d = etude.dvf;
  const plusieurs = etude.communes.length > 1;
  const ventesAn = d.parAnnee.toutes.length ? d.total / d.parAnnee.toutes.length : 0;
  const evo = d.evolution.Appartement ?? d.evolution.Maison;

  return (
    <div className="pile">
      {/* ---------- Synthèse ---------- */}
      <div className="carte pile">
        <div className="entete">
          <h2>Synthèse du secteur</h2>
          <span className={`puce ${classeNote(etude.synthese.note)}`}>{etude.synthese.note} · {etude.synthese.score}/100</span>
        </div>
        <div className="grille3">
          <div className="kpi"><span className="v">{d.parType.Appartement ? m2(d.parType.Appartement.mediane) : "—"}</span><span className="l">Appartements, prix médian ({nb(d.parType.Appartement?.nb)} ventes)</span></div>
          <div className="kpi"><span className="v">{d.parType.Maison ? m2(d.parType.Maison.mediane) : "—"}</span><span className="l">Maisons, prix médian ({nb(d.parType.Maison?.nb)} ventes)</span></div>
          <div className="kpi"><span className="v">{signe(evo?.depuis_debut)}</span><span className="l">Évolution des prix {evo ? `${evo.anneeDebut} → ${evo.anneeFin}` : ""}</span></div>
          <div className="kpi"><span className="v">{nb(ventesAn)}</span><span className="l">Ventes par an (tous types)</span></div>
          <div className="kpi"><span className="v">{nb(etude.totaux.population)}</span><span className="l">Habitants</span></div>
          <div className="kpi"><span className="v">{etude.rendements.length ? etude.rendements.map((r) => pct(r.brut)).join(" / ") : "—"}</span><span className="l">Rendement locatif brut {etude.rendements.map((r) => r.type.toLowerCase() + "s").join(" / ")}</span></div>
        </div>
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
        <p className="doux petit">Synthèse automatique selon des règles simples (prix, volume de ventes, rendement, population, vacance, DPE, concurrence). La synthèse de Claude, plus bas, l'affine.</p>
      </div>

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
        <div className="grille2">
          <div>
            <h3>Prix médian au m² par année</h3>
            <Courbe format={(v) => `${nb(v)} €`} series={[
              { nom: "Appartements", points: d.parAnnee.Appartement.map((a) => ({ x: a.annee, y: a.nb >= 5 ? a.mediane : 0 })) },
              { nom: "Maisons", points: d.parAnnee.Maison.map((a) => ({ x: a.annee, y: a.nb >= 5 ? a.mediane : 0 })), pointille: true },
            ]} />
            <p className="doux petit">
              Appartements : {signe(d.evolution.Appartement?.un_an)} sur un an, {signe(d.evolution.Appartement?.depuis_debut)} depuis {d.evolution.Appartement?.anneeDebut ?? "—"}.
              {" "}Maisons : {signe(d.evolution.Maison?.un_an)} sur un an, {signe(d.evolution.Maison?.depuis_debut)} depuis {d.evolution.Maison?.anneeDebut ?? "—"}.
              {" "}L'année en cours peut être incomplète.
            </p>
          </div>
          <div>
            <h3>Nombre de ventes par an</h3>
            <Barres lignes={d.parAnnee.toutes.map((a) => ({ libelle: a.annee, valeur: a.nb }))} format={(v) => nb(v)} />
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
      </div>

      {/* ---------- Loyers et rendement ---------- */}
      <div className="carte pile">
        <h2>Loyers et rendement locatif</h2>
        <div className="defile">
          <table className="t">
            <thead><tr><th>Commune</th>{(Object.keys(LIBELLES_LOYER) as TypeLoyer[]).map((t) => <th key={t} className="n">{LIBELLES_LOYER[t]}</th>)}<th className="n">Rendement brut</th></tr></thead>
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
                    <td className="n">{c.rendements.length ? c.rendements.map((r) => `${r.type === "Appartement" ? "app." : "mais."} ${pct(r.brut)}`).join(" · ") : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="doux petit">Carte des loyers du ministère du Logement : loyers d'annonce charges comprises, par mois. Rendement brut = loyer × 12 / prix médian au m² (DVF).</p>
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
      <p className="doux petit">ADEME : DPE réalisés depuis juillet 2021 (ventes, locations, travaux). Ils reflètent les biens qui ont changé de main, pas tout le parc.</p>
    </div>
  );
}

function Concurrence({ etude }: { etude: Etude }) {
  const parNaf = (n: NafEtude) => etude.communes.reduce((a, c) => a + (c.entreprises.ok ? c.entreprises.data[n].total : 0), 0);
  const mdb = etude.communes.flatMap((c) => (c.entreprises.ok ? c.entreprises.data["68.10Z"].liste.map((e) => ({ ...e, commune: c.commune.nom })) : []));
  const indispo = etude.communes.some((c) => !c.entreprises.ok);
  return (
    <div className="carte pile">
      <h2>Concurrence : achat-revente et immobilier</h2>
      {indispo && <p className="alerte petit">Annuaire des entreprises indisponible pour une partie des communes.</p>}
      <div className="grille3">
        {(Object.keys(NAF_ETUDE) as NafEtude[]).map((n) => (
          <div key={n} className="kpi"><span className="v">{nb(parNaf(n))}</span><span className="l">{NAF_ETUDE[n]} ({n})</span></div>
        ))}
      </div>
      {mdb.length > 0 && (
        <div className="defile">
          <table className="t">
            <thead><tr><th>Marchand de biens</th><th>Adresse</th><th className="n">Création</th><th className="n">SIREN</th></tr></thead>
            <tbody>
              {mdb.slice(0, 50).map((e) => (
                <tr key={`${e.siren}-${e.commune}`}>
                  <td>{e.nom}{e.categorie ? <span className="doux petit"> · {e.categorie}</span> : null}</td>
                  <td className="petit">{e.adresse}</td>
                  <td className="n">{e.creation ? e.creation.slice(0, 4) : "—"}</td>
                  <td className="n"><a href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${e.siren}`} target="_blank" rel="noreferrer">{e.siren}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="doux petit">Sociétés actives avec un établissement déclaré en activité 68.10Z (achat-revente de biens immobiliers) dans la commune. Un marchand de biens enregistré sous un autre code n'apparaît pas.</p>
    </div>
  );
}
