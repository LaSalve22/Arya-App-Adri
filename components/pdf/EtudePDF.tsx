// PDF de l'étude de marché, à la charte MADRIMMO (page de garde, en-tête, pied) : portrait A4 ou paysage 16/9.
import { Document, Page, Rect, Svg, Text, View } from "@react-pdf/renderer";
import type { Etude } from "@/lib/etude/construire";
import { titrePerimetre } from "@/lib/etude/perimetre";
import { LIBELLES_TYPES_ETUDE, NAF_ETUDE, TAILLES, TYPES_ETUDE, type NafEtude } from "@/lib/etude/libelles";
import { blocsSynthese } from "@/components/etude/TexteSynthese";
import { COULEURS_DPE, FOND_DOUX, couleurNiveau, couleurSigne } from "./niveaux";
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

export default function EtudePDF({ etude, synthese, notes, format = "portrait", signature }: {
  etude: Etude; synthese: string; notes: string; format?: FormatPDF; signature?: Signature;
}) {
  const paysage = format === "paysage";
  const taille = paysage ? TAILLE_PAYSAGE : "A4";
  const stylePage = paysage ? [s.page, pagePaysage] : s.page;
  const d = etude.dvf;
  const titre = titrePerimetre(etude.perimetre);
  const evo = d.evolution.Appartement ?? d.evolution.Maison;
  const ventesAn = d.parAnnee.toutes.length ? d.total / d.parAnnee.toutes.length : 0;
  const entete = `Étude de marché · ${titre}`;
  const fort = etude.synthese.signaux.filter((x) => x.sens === "fort");
  const faible = etude.synthese.signaux.filter((x) => x.sens === "faible");
  const mdb = etude.communes.flatMap((c) => (c.entreprises.ok ? c.entreprises.data["68.10Z"].liste : []));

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
        </View>
        <View style={s.kpis}>
          {([
            ["Appartements", d.parType.Appartement ? m2(d.parType.Appartement.mediane) : "-", `${nb(d.parType.Appartement?.nb)} ventes`, undefined],
            ["Maisons", d.parType.Maison ? m2(d.parType.Maison.mediane) : "-", `${nb(d.parType.Maison?.nb)} ventes`, undefined],
            ["Évolution des prix", signe(evo?.depuis_debut), evo ? `${evo.anneeDebut} à ${evo.anneeFin}` : "", couleurSigne(evo?.depuis_debut)],
            ["Ventes par an", nb(ventesAn), "tous types", undefined],
            ["Habitants", nb(etude.totaux.population), etude.communes.length > 1 ? `${etude.communes.length} communes` : "", undefined],
            // Rendement brut : repère de 6 % pour une revente à des investisseurs
            ["Rendement brut", etude.rendements.length ? etude.rendements.map((r) => pct(r.brut)).join(" / ") : "-", etude.rendements.map((r) => r.type.toLowerCase() + "s").join(" / "),
              etude.rendements.length ? couleurNiveau(Math.max(...etude.rendements.map((r) => r.brut)), 0.06) : undefined],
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
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Prix médian au m² par année</Text>
            <Tableau entetes={["Année", "Appartements", "Maisons"]} largeurs={[30, 35, 35]}
              lignes={d.parAnnee.toutes.map(({ annee }) => {
                const a = d.parAnnee.Appartement.find((x) => x.annee === annee), mm = d.parAnnee.Maison.find((x) => x.annee === annee);
                return [annee, a && a.nb >= 5 ? m2(a.mediane) : "-", mm && mm.nb >= 5 ? m2(mm.mediane) : "-"];
              })} />
            <Text style={[s.petit, { marginTop: 3 }]}>Sur un an : appartements {signe(d.evolution.Appartement?.un_an)}, maisons {signe(d.evolution.Maison?.un_an)}.</Text>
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
                </>
              );
            })()}
            <Text style={s.h2}>Acteurs de l'immobilier</Text>
            {(Object.keys(NAF_ETUDE) as NafEtude[]).map((n) => (
              <L key={n} l={NAF_ETUDE[n]} v={nb(etude.communes.reduce((a, c) => a + (c.entreprises.ok ? c.entreprises.data[n].total : 0), 0))} />
            ))}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Marchands de biens du secteur</Text>
            {mdb.length ? mdb.slice(0, 25).map((e) => (
              <View key={e.siren} style={s.tr} wrap={false}>
                <Text style={{ width: "58%" }}>{e.nom}</Text>
                <Text style={{ width: "22%", textAlign: "right" }}>{e.siren}</Text>
                <Text style={{ width: "20%", textAlign: "right" }}>{e.creation ? e.creation.slice(0, 4) : "-"}</Text>
              </View>
            )) : <Text>Aucun marchand de biens déclaré.</Text>}
            <Text style={[s.petit, { marginTop: 3 }]}>Sociétés actives déclarées en activité 68.10Z dans le secteur (annuaire des entreprises).</Text>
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
