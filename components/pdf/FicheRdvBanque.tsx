// Fiche interne de préparation du rendez-vous bancaire : ne pas remettre à la banque.
// Armes (points forts chiffrés), points faibles et parades, leviers à négocier avec comparaison de 3 offres.
import { Document, Page, Text, View } from "@react-pdf/renderer";
import { CONTREPARTIES, LEVIERS, RAPPELS, type DossierBancaire as Dossier } from "@/lib/bilan/dossierBancaire";
import { Entete, Pied, esp, eur, pct, s } from "./RapportPDF";
import { ARGENT, FOND_DOUX, ORANGE, ROUGE, VERT } from "./niveaux";

const Case = () => <View style={{ width: 9, height: 9, borderWidth: 1, borderColor: "#000", marginRight: 6, marginTop: 1.5 }} />;

export default function FicheRdvBanque({ libelle, d, taux, dureeMois }: { libelle: string; d: Dossier; taux: number; dureeMois: number }) {
  const titre = `Préparation RDV banque · ${libelle}`;
  const col = { flex: 1, textAlign: "center" as const };
  return (
    <Document title={`Fiche RDV banque - ${libelle}`} author="MADRIMMO" subject="Document interne, ne pas transmettre">
      <Page size="A4" style={s.page}>
        <Entete titre={titre} />
        <View style={{ padding: 6, backgroundColor: FOND_DOUX, borderLeftWidth: 3, borderLeftColor: ROUGE, marginBottom: 6 }}>
          <Text style={{ fontFamily: "InterGras" }}>Document interne : ne pas remettre à la banque.</Text>
        </View>
        <Text style={s.h1}>{libelle}</Text>
        <View style={s.kpis}>
          {([
            ["Montant demandé", eur(d.capital)],
            ["Mensualité visée", `${eur(d.demandee.mensualite)} sur ${dureeMois / 12} ans`],
            ["Endettement après projet", pct(d.endettementApres)],
            ["Reste à vivre", eur(d.resteAVivre)],
            ["Épargne après apport", eur(d.epargneApresApport)],
            ["Taux simulé", pct(taux, 2)],
          ] as [string, string][]).map(([l, v]) => (
            <View key={l} style={s.kpi}><View style={s.kpiBox}><Text style={s.petit}>{l}</Text><Text style={s.kpiV}>{v}</Text></View></View>
          ))}
        </View>

        <View style={s.deux}>
          <View style={s.col}>
            <Text style={[s.h2, { color: VERT }]}>Mes armes (à mettre en avant)</Text>
            {d.forts.length ? d.forts.map((f) => <Text key={f.texte} style={{ marginBottom: 2 }}>• {esp(f.texte)}</Text>) : <Text>Complète le profil emprunteur pour les calculer.</Text>}
          </View>
          <View style={s.col}>
            <Text style={[s.h2, { color: ORANGE }]}>Points faibles et parades</Text>
            {d.faibles.length ? d.faibles.map((f) => (
              <View key={f.texte} style={{ marginBottom: 4 }}>
                <Text>• {esp(f.texte)}</Text>
                {f.parade && <Text style={[s.petit, { paddingLeft: 8 }]}>→ {esp(f.parade)}</Text>}
              </View>
            )) : <Text>Aucun point faible relevé.</Text>}
          </View>
        </View>

        <Text style={s.h2}>Rappels</Text>
        {RAPPELS.map((r) => <Text key={r} style={{ marginBottom: 1 }}>• {r}</Text>)}
        <Pied texte="Fiche interne" />
      </Page>

      <Page size="A4" style={s.page}>
        <Entete titre={titre} />
        <Text style={s.h1}>Leviers à négocier</Text>
        <Text style={s.petit}>Tout se négocie au moment de la demande, mais il faut choisir. Note ce que chaque banque propose pour faire jouer la concurrence.</Text>
        <View style={[s.th, { marginTop: 8 }]}>
          <Text style={{ flex: 3.2 }}>Levier</Text>
          <Text style={col}>Banque A</Text><Text style={col}>Banque B</Text><Text style={col}>Banque C</Text>
        </View>
        {LEVIERS.map((l) => (
          <View key={l.libelle} style={[s.tr, { minHeight: 26 }]} wrap={false}>
            <View style={{ flex: 3.2, flexDirection: "row" }}>
              <Case />
              <View style={{ flex: 1 }}>
                <Text>{l.libelle}</Text>
                {l.aide && <Text style={s.petit}>{l.aide}</Text>}
              </View>
            </View>
            {[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, borderLeftWidth: 0.5, borderLeftColor: ARGENT }} />)}
          </View>
        ))}
        <View style={[s.tr, { minHeight: 26 }]}><Text style={{ flex: 3.2, fontFamily: "InterGras" }}>Mensualité totale proposée</Text>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, borderLeftWidth: 0.5, borderLeftColor: ARGENT }} />)}</View>
        <View style={[s.tr, { minHeight: 26 }]}><Text style={{ flex: 3.2, fontFamily: "InterGras" }}>Coût total du crédit (TAEG)</Text>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, borderLeftWidth: 0.5, borderLeftColor: ARGENT }} />)}</View>

        <Text style={s.h2}>Contreparties possibles</Text>
        <Text style={s.petit}>À proposer seulement si elles débloquent un levier : chacune a un coût.</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 4 }}>
          {CONTREPARTIES.map((c) => (
            <View key={c} style={{ width: "50%", flexDirection: "row", marginBottom: 4 }}><Case /><Text>{c}</Text></View>
          ))}
        </View>
        <Pied texte="Fiche interne" />
      </Page>
    </Document>
  );
}
