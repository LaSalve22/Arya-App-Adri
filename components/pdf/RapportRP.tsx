// PDF du parcours résidence principale (achat en nom propre, plus-value exonérée), même charte que le dossier MDB.
import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { Analyse } from "@/lib/analyse";
import type { EtatAnalyse } from "@/lib/etat";
import { completerOptionsRP } from "@/lib/bilan/residence";
import { CIBLE_MARGE_RP, niveauRP, verdictRP } from "@/lib/bilan/verdictRP";
import type { Comps, Fiche } from "@/components/onglets/types";
import { Entete, L, PageDeGarde, Pied, TAILLE_PAYSAGE, esp, eur, m2, pagePaysage, pct, s, type FormatPDF, type Signature } from "./RapportPDF";
import { ARGENT, FOND_DOUX, couleurClasse, couleurNiveau } from "./niveaux";

export default function RapportRP({ etat, a, fiche, comps, libelle, vigilance, format = "portrait", motsCles, signature }: {
  etat: EtatAnalyse; a: Analyse; fiche: Fiche | null; comps: Comps | null; libelle: string; vigilance: string[];
  format?: FormatPDF; motsCles?: string; signature?: Signature;
}) {
  const paysage = format === "paysage";
  const taille = paysage ? TAILLE_PAYSAGE : "A4";
  const stylePage = paysage ? [s.page, pagePaysage] : s.page;
  const q = a.rp;
  const rp = completerOptionsRP(etat.rp);
  const c = etat.caracteristiques;
  const niveau = couleurClasse(niveauRP(q));
  const titre = `Dossier résidence principale · ${libelle}`;
  const pa = fiche?.parcelle.ok ? fiche.parcelle.data : null;

  return (
    <Document title={`MADRIMMO - Résidence principale - ${libelle}`} author="MADRIMMO" subject="Achat en résidence principale" keywords={motsCles}>
      <PageDeGarde format={format} signature={signature} surtitre="DOSSIER RÉSIDENCE PRINCIPALE" libelle={libelle}
        sousTitre={[c.type, c.surface ? `${c.surface} m²` : "", pa?.commune].filter(Boolean).join(" · ")} />

      <Page size={taille} style={stylePage}>
        <Entete titre={titre} />
        <Text style={s.h1}>{libelle}</Text>
        <View style={[s.verdict, { backgroundColor: FOND_DOUX, borderLeftWidth: 3, borderLeftColor: niveau }]}>
          <Text style={{ fontFamily: "InterGras" }}>
            {verdictRP(q)} : gain net de {eur(q.gainNet)} après {q.dureeMois} mois, soit {pct(q.margeSurRevente)} du prix de revente (repère {pct(CIBLE_MARGE_RP, 0)}).
          </Text>
        </View>
        <View style={s.kpis}>
          {([
            ["Prix d'achat", eur(q.prixAcquisition), etat.prixAffiche ? `affiché ${eur(etat.prixAffiche)}` : "", undefined],
            ["Coût du projet", eur(q.banque.coutProjet), `notaire ${eur(q.notaire)} · travaux ${eur(q.travaux)}`, undefined],
            ["Mensualité", eur(q.banque.mensualiteTotale), `${rp.dureePretAns} ans à ${pct(rp.tauxPret, 2)}, assurance comprise`, undefined],
            ["Revenus requis", eur(q.banque.revenuMinimum), "nets par mois, 35 % d'endettement", undefined],
            ["Revente estimée", eur(q.revente), `après ${q.dureeMois} mois`, undefined],
            ["Gain net", eur(q.gainNet), q.gainParMois != null ? `${eur(q.gainParMois)} par mois · sans impôt` : "sans impôt sur la plus-value", niveau],
          ] as [string, string, string, string | undefined][]).map(([l, v, d, coul]) => (
            <View key={l} style={[s.kpi, paysage ? { width: "16.66%" } : {}]}>
              <View style={[s.kpiBox, coul ? { borderLeftWidth: 2.5, borderLeftColor: coul } : {}]}>
                <Text style={s.petit}>{l}</Text><Text style={[s.kpiV, coul ? { color: coul } : {}]}>{v}</Text><Text style={s.petit}>{d}</Text>
              </View>
            </View>
          ))}
        </View>
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Financement</Text>
            <L l="Prix d'achat" v={eur(q.prixAcquisition)} />
            <L l={`Frais de notaire (${pct(rp.tauxNotaire)})`} v={eur(q.notaire)} />
            <L l="Travaux et aléas (TTC)" v={eur(q.travaux)} />
            <L l="Coût du projet (avec garantie et dossier)" v={eur(q.banque.coutProjet)} gras />
            <L l="Apport personnel" v={eur(q.banque.apport)} />
            <L l={`Prêt immobilier ${rp.dureePretAns} ans`} v={eur(q.banque.montantEmprunte)} />
            <L l="Mensualité hors assurance" v={eur(q.banque.mensualite)} />
            <L l="Assurance emprunteur par mois" v={eur(q.banque.assuranceMensuelle)} />
            <L l="Mensualité totale" v={eur(q.banque.mensualiteTotale)} gras />
            <Text style={[s.petit, { marginTop: 3 }]}>Prêt amortissable remboursé à la revente. Les autres crédits du foyer comptent dans les 35 % d'endettement.</Text>
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Détention et revente</Text>
            <L l="Durée de détention" v={`${q.dureeMois} mois`} />
            <L l="Intérêts payés" v={eur(q.financement.interets)} />
            <L l="Assurance, garantie, dossier" v={eur(q.financement.assurance + q.financement.garantie + q.financement.dossier)} />
            <L l="Indemnités de remboursement anticipé" v={eur(q.financement.ira)} />
            <L l="Charges (taxe foncière, copropriété…)" v={eur(q.charges)} />
            <L l="Prix de revente" v={eur(q.revente)} />
            <L l="Capital restant dû à la revente" v={`- ${eur(q.banque.capitalRestantRevente)}`} />
            <L l="Net encaissé à la revente" v={eur(q.netAuRemboursement)} gras />
            <View style={s.total}><Text>Gain net</Text><Text style={{ color: niveau }}>{eur(q.gainNet)}</Text></View>
            <L l="Marge sur le prix de revente" v={pct(q.margeSurRevente)} />
            <L l="Rendement de l'apport" v={q.rendementApport == null ? "-" : pct(q.rendementApport)} />
          </View>
        </View>
        <Pied texte="Simulation indicative" />
      </Page>

      <Page size={taille} style={stylePage}>
        <Entete titre={titre} />
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Le bien</Text>
            <Text>{[c.type, c.surface ? `${c.surface} m²` : "", c.terrain ? `terrain ${c.terrain} m²` : "", c.pieces ? `${c.pieces} pièces` : "", c.etage, c.dpe ? `DPE ${c.dpe}` : "", c.etat].filter(Boolean).join(" · ")}</Text>
            {pa && <Text style={s.petit}>Parcelle {pa.section} {pa.numero}, {pa.commune}</Text>}
            {comps && (
              <>
                <Text style={s.h2}>Prix du secteur (ventes DVF comparables)</Text>
                <L l={`Médiane · ${comps.stats.nb} ventes dans un rayon de ${comps.rayon} m`} v={m2(comps.stats.mediane)} />
                <L l="Fourchette (25 % - 75 %)" v={`${m2(comps.stats.p25)} - ${m2(comps.stats.p75)}`} />
                {c.surface ? <L l={`Valeur médiane pour ${c.surface} m²`} v={eur(comps.stats.mediane * c.surface)} gras /> : null}
                {c.surface && q.prixAcquisition ? (
                  <View style={s.ligne}><Text>Prix d'achat au m²</Text><Text style={{ color: couleurNiveau(comps.stats.mediane / (q.prixAcquisition / c.surface), 1) }}>{m2(q.prixAcquisition / c.surface)}</Text></View>
                ) : null}
              </>
            )}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Points de vigilance</Text>
            {vigilance.length ? vigilance.map((v) => <Text key={v} style={{ marginBottom: 2 }}>• {esp(v)}</Text>) : <Text>Rien à signaler.</Text>}
            <View style={{ marginTop: 10, padding: 8, borderWidth: 0.8, borderColor: ARGENT, borderRadius: 4 }}>
              <Text style={s.petit}>
                Plus-value exonérée si le bien est réellement la résidence principale au moment de la vente (occupation effective).
                Des achats-reventes répétés et rapprochés peuvent être requalifiés en activité de marchand de biens. Simulation à valider avec le notaire et la banque.
              </Text>
            </View>
          </View>
        </View>
        <Pied texte="Simulation indicative" />
      </Page>
    </Document>
  );
}
