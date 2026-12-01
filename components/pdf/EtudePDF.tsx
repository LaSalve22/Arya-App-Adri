// PDF de l'étude de marché, à la charte MADRIMMO (page de garde, en-tête, pied) : portrait A4 ou paysage 16/9.
import { Document, Page, Rect, Svg, Text, View } from "@react-pdf/renderer";
import type { Etude } from "@/lib/etude/construire";
import { titrePerimetre } from "@/lib/etude/perimetre";
import { LIBELLES_TYPES_ETUDE, NAF_ETUDE, TAILLES, TYPES_ETUDE, type NafEtude } from "@/lib/etude/libelles";
import { blocsSynthese } from "@/components/etude/TexteSynthese";
import { LIBELLES_NIVEAU, lectureBassin, liquiditeEtude, rendementsEtude, valeurAnnee } from "@/lib/etude/affichage";
import { coefficientNet, TRAVAUX_PAR_DEFAUT } from "@/lib/etude/rendement";
import type { AnneeDVF } from "@/lib/etude/dvf";
import { COULEURS_DPE, FOND_DOUX, couleurNiveau } from "./niveaux";
import { Entete, L, PageDeGarde, Pied, TAILLE_PAYSAGE, esp, eur, m2, pagePaysage, pct, s, type FormatPDF, type Signature } from "./RapportPDF";

const nb = (v: number | null | undefined, d = 0) => (v == null ? "-" : esp(v.toLocaleString("fr-FR", { maximumFractionDigits: d })));
const signe = (v: number | null | undefined) => (v == null ? "-" : `${v > 0 ? "+" : ""}${pct(v)}`);

/** Barres horizontales simples (libellé, barre, valeur). */
function Barres({ lignes, format }: { lignes: { l: string; v: number; c?: string }[]; format: (v: number) => string }) {
  const max = Math.max(...lignes.map((x) => x.v), 0) || 1;
  return (
    <View>
      {lignes.map((x) => (
        <View key={x.l} style={{ flexDirection: "row", alignItems: "center", marginBottom: 2.5 }}>
          <Text style={{ width: 70, fontSize: 8 }}>{x.l}</Text>
          <Svg width={120} height={7}><Rect x={0} y={0} width={120} height={7} fill="#eeeeee" /><Rect x={0} y={0} width={(x.v / max) * 120} height={7} fill={x.c ?? "#8f9297"} /></Svg>
          <Text style={{ marginLeft: 6, fontSize: 8 }}>{format(x.v)}</Text>
        </View>
      ))}
    </View>
  );
}

function Tableau({ entetes, lignes, largeurs }: { entetes: string[]; lignes: string[][]; largeurs: number[] }) {
  return (
    <View>
      <View style={s.th}>{entetes.map((e, i) => <Text key={i} style={{ width: `${largeurs[i]}%`, textAlign: i ? "right" : "left" }}>{e}</Text>)}</View>
      {lignes.map((l, k) => <View key={k} style={s.tr} wrap={false}>{l.map((c, i) => <Text key={i} style={{ width: `${largeurs[i]}%`, textAlign: i ? "right" : "left" }}>{c}</Text>)}</View>)}
    </View>
  );
}

const ROUGE = "#c0392b", ORANGE = "#d68910", VERT = "#2e8b57";
const COULEUR_CONFIANCE = { faible: ROUGE, moyen: ORANGE, eleve: VERT } as const;

const cellAnnee = (a: AnneeDVF | undefined, aucun = false) => {
  if (!a || aucun) return "-";
  const v = valeurAnnee(a);
  return v.mode === "annee" ? `${m2(v.valeur)} (${a.nb})` : v.mode === "glissante" ? `${m2(v.valeur)} sur 3 ans (${a.nb})` : `insuffisant (${a.nb})`;
};

export default function EtudePDF({ etude, synthese, notes, format = "portrait", signature, travaux = TRAVAUX_PAR_DEFAUT }: {
  etude: Etude; synthese: string; notes: string; format?: FormatPDF; signature?: Signature; travaux?: number;
}) {
  const paysage = format === "paysage";
  const taille = paysage ? TAILLE_PAYSAGE : "A4";
  const stylePage = paysage ? [s.page, pagePaysage] : s.page;
  const d = etude.dvf;
  const titre = titrePerimetre(etude.perimetre);
  const liq = liquiditeEtude(etude);
  const rend = rendementsEtude(etude, travaux);
  const conf = etude.synthese.confiance;
  const segM = d.segments?.Maison;
  const ventesAn = liq ? liq.logementsAn : d.parAnnee.toutes.length ? d.total / d.parAnnee.toutes.length : 0;
  const bassin = etude.bassin?.ok ? etude.bassin.data : null;
  const conc = etude.concurrence?.ok ? etude.concurrence.data : null;
  const meilleurBrut = rend.length ? Math.max(...rend.map((r) => r.brutHabitable ?? 0)) : null;
  const entete = `Étude de marché · ${titre}`;
  const fort = etude.synthese.signaux.filter((x) => x.sens === "fort");
  const faible = etude.synthese.signaux.filter((x) => x.sens === "faible");
  const mdb = conc ? conc.parNaf["68.10Z"].liste : etude.communes.flatMap((c) => (c.entreprises.ok ? c.entreprises.data["68.10Z"].liste : []));
  const mdbCommune = etude.communes.reduce((a, c) => a + (c.entreprises.ok ? c.entreprises.data["68.10Z"].total : 0), 0);

  return (
    <Document title={`MADRIMMO - Étude de marché - ${titre}`} author="MADRIMMO" subject="Étude de marché d'un secteur">
      <PageDeGarde format={format} signature={signature} surtitre="ÉTUDE DE MARCHÉ" libelle={titre}
        sousTitre={`${nb(etude.totaux.population)} habitants · ${nb(d.total)} ventes DVF étudiées`} />

      {/* ---------- Synthèse ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={entete} />
        <Text style={s.h1}>Synthèse du secteur</Text>
        <View style={[s.verdict, { backgroundColor: FOND_DOUX, borderLeftWidth: 3, borderLeftColor: couleurNiveau(etude.synthese.score, 70) }]}>
          <Text style={{ fontFamily: "InterGras", color: couleurNiveau(etude.synthese.score, 70) }}>Secteur {etude.synthese.note.toLowerCase()} pour un marchand de biens · score {etude.synthese.score}/100</Text>
          {conf && <Text style={{ fontFamily: "InterGras", color: COULEUR_CONFIANCE[conf.niveau], marginTop: 2 }}>{conf.libelle} · {esp(conf.raison)}</Text>}
          {liq && <Text style={{ color: liq.niveau === "etroit" ? ROUGE : liq.niveau === "liquide" ? VERT : ORANGE, marginTop: 2 }}>{esp(liq.libelle)}{liq.rotation != null ? ` · rotation ${pct(liq.rotation)} du parc par an` : ""}</Text>}
          {etude.synthese.plafond ? <Text style={[s.petit, { marginTop: 2 }]}>Score plafonné à {etude.synthese.plafond} : moins de 10 ventes de logements par an.</Text> : null}
        </View>
        <View style={s.kpis}>
          {([
            ...(segM?.forme === "segmente" ? [
              ["Maisons à rénover", m2(segM.aRenover!.mediane), `${nb(segM.aRenover!.nb)} ventes`, undefined],
              ["Maisons habitables", m2(segM.habitable!.mediane), `${nb(segM.habitable!.nb)} ventes`, undefined],
            ] : [
              ["Appartements", d.parType.Appartement ? m2(d.parType.Appartement.mediane) : "-", `${nb(d.parType.Appartement?.nb)} ventes`, undefined],
              ["Maisons", d.parType.Maison ? m2(d.parType.Maison.mediane) : "-", `${nb(d.parType.Maison?.nb)} ventes`, undefined],
            ]),
            ["Ventes de logements / an", nb(ventesAn, 1), liq ? (liq.niveau === "etroit" ? "marché étroit" : liq.niveau === "liquide" ? "marché liquide" : "activité moyenne") : "tous types",
              liq ? (liq.niveau === "etroit" ? ROUGE : liq.niveau === "liquide" ? VERT : ORANGE) : undefined],
            ["Habitants", nb(etude.totaux.population), etude.communes.length > 1 ? `${etude.communes.length} communes` : "", undefined],
            // Rendement brut du segment habitable : repère de 6 % pour une revente à des investisseurs
            ["Rendement brut habitable", rend.length ? rend.map((r) => pct(r.brutHabitable)).join(" / ") : "-", rend.map((r) => r.type.toLowerCase() + "s").join(" / "),
              meilleurBrut ? couleurNiveau(meilleurBrut, 0.06) : undefined],
            ["Score", `${etude.synthese.score}/100`, conf?.libelle ?? "", conf ? COULEUR_CONFIANCE[conf.niveau] : undefined],
          ] as [string, string, string, string | undefined][]).map(([l, v, x, c]) => (
            <View key={l} style={[s.kpi, paysage ? { width: "16.66%" } : {}]}>
              <View style={[s.kpiBox, c ? { borderLeftWidth: 2.5, borderLeftColor: c } : {}]}><Text style={s.petit}>{l}</Text><Text style={[s.kpiV, c ? { color: c } : {}]}>{v}</Text><Text style={s.petit}>{x}</Text></View>
            </View>
          ))}
        </View>
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Forces</Text>
            {fort.length ? fort.map((x) => <Text key={x.texte} style={{ marginBottom: 2 }}>• {esp(x.texte)}</Text>) : <Text>-</Text>}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Points de vigilance</Text>
            {faible.length ? faible.map((x) => <Text key={x.texte} style={{ marginBottom: 2 }}>• {esp(x.texte)}</Text>) : <Text>-</Text>}
          </View>
        </View>
        {etude.fiabilite && etude.fiabilite.length > 0 && (
          <View style={{ marginTop: 6, padding: 6, borderLeftWidth: 3, borderLeftColor: ORANGE, backgroundColor: FOND_DOUX }} wrap={false}>
            <Text style={{ fontFamily: "InterGras", marginBottom: 2 }}>Fiabilité des données</Text>
            {etude.fiabilite.map((f) => <Text key={f.texte} style={[s.petit, { marginBottom: 1, color: f.gravite === "alerte" ? "#8a5a00" : undefined }]}>{f.gravite === "alerte" ? "! " : "· "}{esp(f.texte)}</Text>)}
          </View>
        )}
        {synthese.trim() && (
          <View>
            <Text style={s.h2}>Analyse</Text>
            {blocsSynthese(synthese).map((b, i) =>
              b.t === "titre" ? <Text key={i} style={{ fontFamily: "InterGras", marginTop: 5, marginBottom: 2 }}>{esp(b.v)}</Text>
              : b.t === "liste" ? <View key={i}>{b.v.map((x, k) => <Text key={k} style={{ marginBottom: 1.5 }}>• {esp(x.replace(/\*\*/g, ""))}</Text>)}</View>
              : <Text key={i} style={{ marginBottom: 3 }}>{esp(b.v.replace(/\*\*/g, ""))}</Text>,
            )}
          </View>
        )}
        {notes.trim() && (<View><Text style={s.h2}>Notes du terrain</Text><Text>{esp(notes)}</Text></View>)}
        <Pied texte="Étude indicative" />
      </Page>

      {/* ---------- Prix, typologies, démographie ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={entete} />
        <Text style={s.h1}>Prix et dynamique</Text>
        <Tableau
          entetes={["Type", "Ventes", "Médiane €/m²", "Fourchette 25-75 %", "Prix médian"]}
          largeurs={[28, 12, 18, 24, 18]}
          lignes={TYPES_ETUDE.filter((t) => d.parType[t]).map((t) => {
            const x = d.parType[t]!, u = t === "Dependance";
            return [LIBELLES_TYPES_ETUDE[t], nb(x.nb), u ? "-" : m2(x.mediane), u ? "-" : `${m2(x.p25)} - ${m2(x.p75)}`, eur(x.prixMedian)];
          })}
        />
        {d.segments && (["Maison", "Appartement"] as const).map((t) => {
          const g = d.segments[t];
          if (g.forme !== "segmente") return null;
          const lignes = ([["À rénover", g.aRenover], ["À rafraîchir", g.aRafraichir], ["Habitable / rénové", g.habitable]] as const).filter(([, x]) => x)
            .map(([l, x]) => [l, nb(x!.nb), m2(x!.mediane), `${m2(x!.p25)} - ${m2(x!.p75)}`, eur(x!.prixMedian)]);
          return (
            <View key={t} wrap={false}>
              <Text style={s.h2}>{t === "Maison" ? "Maisons" : "Appartements"} : segments du marché (× {nb(g.ecart, 1)} entre habitable et à rénover)</Text>
              <Tableau entetes={["Segment", "Ventes", "Médiane €/m²", "Fourchette 25-75 %", "Prix médian"]} largeurs={[28, 12, 18, 24, 18]} lignes={lignes} />
            </View>
          );
        })}
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Prix médian au m² par année (nb de ventes)</Text>
            <Tableau entetes={["Année", "Appartements", "Maisons"]} largeurs={[20, 40, 40]}
              lignes={d.parAnnee.toutes.map(({ annee }) => [annee, cellAnnee(d.parAnnee.Appartement.find((x) => x.annee === annee), !d.parType.Appartement), cellAnnee(d.parAnnee.Maison.find((x) => x.annee === annee), !d.parType.Maison)])} />
            <Text style={[s.petit, { marginTop: 3 }]}>
              {esp((["Appartement", "Maison"] as const).filter((t) => d.parType[t] && d.evolution?.[t]).map((t) => {
                const e = d.evolution[t];
                return `${t === "Maison" ? "Maisons" : "Appartements"} : ${e.depuis_debut != null ? `${signe(e.depuis_debut)} entre ${e.anneeDebut} et ${e.anneeFin}` : `évolution non calculée, ${e.raisonDepuis}`}.`;
              }).join(" "))} Moins de 5 ventes dans l'année : médiane glissante sur 3 ans.
            </Text>
            {liq && <Text style={[s.petit, { marginTop: 3 }]}>Liquidité : {nb(liq.maisonsAn, 1)} maisons et {nb(liq.appartementsAn, 1)} appartements vendus par an ; terrains, garages et locaux à part ({nb(liq.autresAn, 1)} par an).</Text>}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Typologies vendues</Text>
            <Barres lignes={d.typologies.map((t) => ({ l: t.taille, v: t.part }))} format={(v) => pct(v, 0)} />
            <Tableau entetes={["Taille", "Appart. prix", "Maison prix"]} largeurs={[30, 35, 35]}
              lignes={TAILLES.map((k) => [k, d.parTaille.Appartement[k] ? eur(d.parTaille.Appartement[k]!.prixMedian) : "-", d.parTaille.Maison[k] ? eur(d.parTaille.Maison[k]!.prixMedian) : "-"])} />
          </View>
        </View>
        <Text style={s.h2}>Démographie, revenus, logements et loyers</Text>
        <Tableau
          entetes={["Commune", "Habitants", "Évol./an", "Niveau de vie", "Vacance", "Secondaires", "Loyer app.", "Loyer maison"]}
          largeurs={[20, 11, 10, 13, 10, 12, 12, 12]}
          lignes={etude.communes.map((c) => {
            const l = c.logements.ok ? c.logements.data : null, r = c.revenus.ok ? c.revenus.data : null, y = c.loyers.ok ? c.loyers.data : null;
            return [c.commune.nom, nb(c.commune.population), c.croissance ? signe(c.croissance.annuelle) : "-", r?.niveauVieMedian ? eur(r.niveauVieMedian) : "-",
              l?.total ? pct(l.vacants / l.total) : "-", l?.total ? pct(l.secondaires / l.total) : "-",
              y?.parType.appartement ? `${nb(y.parType.appartement.m2, 1)} €/m²` : "-", y?.parType.maison ? `${nb(y.parType.maison.m2, 1)} €/m²` : "-"];
          })}
        />
        {bassin && bassin.territoires.length > 0 && (
          <View wrap={false}>
            <Text style={s.h2}>Bassin de vie{bassin.epci ? ` : ${bassin.epci.nom}` : ""}</Text>
            <Tableau entetes={["Territoire", "Habitants", "Évol./an", "65 ans et +", "Chômage 15-64", "Locataires"]} largeurs={[32, 13, 16, 13, 14, 12]}
              lignes={bassin.territoires.map((x) => [`${x.nom} (${LIBELLES_NIVEAU[x.niveau].toLowerCase()})`, nb(x.demographie?.population),
                x.demographie?.croissance != null && x.demographie.precedent ? `${signe(x.demographie.croissance)} ${x.demographie.precedent.annee}-${String(x.demographie.annee).slice(2)}` : "-",
                x.demographie?.part65 != null ? pct(x.demographie.part65, 0) : "-", x.chomage ? pct(x.chomage.taux) : "-", x.partLocataires != null ? pct(x.partLocataires, 0) : "-"])} />
            {lectureBassin(bassin.territoires) ? <Text style={[s.petit, { marginTop: 2 }]}>{esp(lectureBassin(bassin.territoires))}</Text> : null}
          </View>
        )}
        {rend.length > 0 && (
          <View wrap={false}>
            <Text style={s.h2}>Rendement réaliste (travaux {nb(travaux)} €/m²)</Text>
            <Tableau entetes={["Type", "Loyer €/m²", "Prix habitable", "Brut / net", "À rénover + travaux", "Brut / net"]} largeurs={[18, 16, 16, 16, 18, 16]}
              lignes={rend.map((r) => [`${r.type === "Maison" ? "Maisons" : "Appartements"}${r.mailleFragile ? " (!)" : ""}`,
                r.loyerBas != null && r.loyerHaut != null ? `${nb(r.loyerM2, 1)} (${nb(r.loyerBas, 1)}-${nb(r.loyerHaut, 1)})` : nb(r.loyerM2, 1),
                m2(r.prixHabitable), `${pct(r.brutHabitable)} / ${pct(r.netHabitable)}`,
                r.prixRenove != null ? m2(r.prixRenove) : "non segmenté", r.brutRenove != null ? `${pct(r.brutRenove)} / ${pct(r.netRenove)}` : "-"])} />
            <Text style={[s.petit, { marginTop: 2 }]}>Net estimé = brut × {nb(coefficientNet() * 100)} % (un mois de vacance, gestion 7 %, charges et taxe foncière 15 %). (!) loyer estimé hors commune ou sur peu d'annonces.</Text>
          </View>
        )}
        <Pied texte="Étude indicative" />
      </Page>

      {/* ---------- Parc et concurrence ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={entete} />
        <Text style={s.h1}>Parc de logements et concurrence</Text>
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>DPE des logements</Text>
            {(() => {
              const e: Record<string, number> = {};
              for (const c of etude.communes) if (c.dpe.ok) for (const [k, n] of Object.entries(c.dpe.data.etiquettes)) e[k] = (e[k] ?? 0) + n;
              const t = Object.values(e).reduce((a, n) => a + n, 0) || 1;
              return (
                <>
                  <Barres lignes={["A", "B", "C", "D", "E", "F", "G"].map((k) => ({ l: k, v: (e[k] ?? 0) / t, c: COULEURS_DPE[k] }))} format={(v) => pct(v, 1)} />
                  <Text style={s.petit}>Passoires F et G : {pct(((e.F ?? 0) + (e.G ?? 0)) / t)} des DPE réalisés depuis 2021.</Text>
                  {etude.couvertureDPE?.couverture != null && <Text style={s.petit}>{nb(etude.couvertureDPE.nb)} DPE pour {nb(etude.couvertureDPE.parc)} logements : couverture de {pct(etude.couvertureDPE.couverture, 0)} du parc.</Text>}
                  {etude.couvertureDPE?.alertes.map((a) => <Text key={a} style={[s.petit, { color: "#8a5a00" }]}>! {esp(a)}</Text>)}
                </>
              );
            })()}
            <Text style={s.h2}>Acteurs de l'immobilier</Text>
            {(Object.keys(NAF_ETUDE) as NafEtude[]).map((n) => (
              <L key={n} l={NAF_ETUDE[n]} v={`${nb(etude.communes.reduce((a, c) => a + (c.entreprises.ok ? c.entreprises.data[n].total : 0), 0))} commune${conc ? ` · ${nb(conc.parNaf[n].total)} ${conc.portee === "rayon" ? `à ${conc.rayon} km` : "EPCI"}` : ""}`} />
            ))}
            {conc && mdbCommune < 3 && <Text style={[s.petit, { marginTop: 3 }]}>{esp(`${mdbCommune} marchand de biens dans la commune ne signifie pas une absence de concurrence : les ${conc.parNaf["68.10Z"].total} opérateurs ${conc.portee === "rayon" ? `dans un rayon de ${conc.rayon} km` : "de l'intercommunalité"} interviennent aussi ici.`)}</Text>}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>{conc ? "Marchands de biens les plus proches" : "Marchands de biens du secteur"}</Text>
            {mdb.length ? mdb.slice(0, 25).map((e) => (
              <View key={e.siren} style={s.tr} wrap={false}>
                <Text style={{ width: "50%" }}>{e.nom}</Text>
                <Text style={{ width: "30%", textAlign: "right" }}>{e.commune ?? e.siren}</Text>
                <Text style={{ width: "20%", textAlign: "right" }}>{e.distance != null ? `${nb(e.distance, 1)} km` : e.creation ? e.creation.slice(0, 4) : "-"}</Text>
              </View>
            )) : <Text>Aucun marchand de biens déclaré.</Text>}
            <Text style={[s.petit, { marginTop: 3 }]}>Sociétés actives déclarées en activité 68.10Z {conc ? (conc.portee === "rayon" ? `dans un rayon de ${conc.rayon} km` : "dans l'intercommunalité") : "dans le secteur"} (annuaire des entreprises).</Text>
          </View>
        </View>
        <Text style={[s.petit, { marginTop: 14 }]}>
          Sources publiques : DVF (Etalab), INSEE (recensement, Filosofi), carte des loyers (ministère du Logement), ADEME (DPE), annuaire des entreprises.
          Chiffres du {new Date(etude.date).toLocaleDateString("fr-FR")}.
        </Text>
        <Pied texte="Étude indicative" />
      </Page>
    </Document>
  );
}
