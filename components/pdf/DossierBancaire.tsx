// Dossier de demande de prêt (résidence principale), à remettre à la banque ou au courtier.
// Trame : état civil, profil emprunteur, patrimoine et crédits, le bien, données chiffrées, simulations, solvabilité, demande.
import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { Analyse } from "@/lib/analyse";
import type { EtatAnalyse } from "@/lib/etat";
import { completerOptionsRP } from "@/lib/bilan/residence";
import {
  age, anciennete, LIBELLES_CONTRATS, LIBELLES_GARANTIES, LIBELLES_STRUCTURES, PART_LOYERS, type DemandePret, type DossierBancaire as Dossier, type ProfilFinancier,
} from "@/lib/bilan/dossierBancaire";
import { FORFAITS, LIBELLES_ETATS, LIBELLES_PIECES, LIBELLES_POSTES, chiffrer } from "@/lib/travaux/plan";
import type { PosteBilan } from "@/lib/travaux/catalogue";
import type { Comps, Fiche } from "@/components/onglets/types";
import { Entete, PageDeGarde, Pied, TAILLE_PAYSAGE, esp, eur, m2, pagePaysage, pct, s, type FormatPDF } from "./RapportPDF";
import { ARGENT, FOND_DOUX, ROUGE, VERT } from "./niveaux";

/** Ligne libellé / valeur qui passe à la ligne au lieu de se chevaucher. */
function L({ l, v, gras }: { l: string; v: string; gras?: boolean }) {
  return (
    <View style={gras ? s.total : s.ligne}>
      <Text style={{ flex: 1, paddingRight: 8 }}>{l}</Text>
      <Text style={{ maxWidth: "58%", textAlign: "right" }}>{v}</Text>
    </View>
  );
}

const mois = (n: number) => (n % 12 === 0 ? `${n / 12} ans (${n} mois)` : `${n} mois`);

/** Ventilation du budget travaux par poste, pour la banque. */
export function ventilationTravaux(etat: EtatAnalyse, totalTechnique: number): [string, number][] {
  const plan = etat.travauxPlan;
  const m = new Map<string, number>();
  if (plan.mode === "detail" && plan.lignes.length) {
    for (const l of chiffrer(plan.lignes, plan.gamme)) {
      const cle = l.destination.type === "poste" ? LIBELLES_POSTES[l.destination.poste] : l.destination.type === "technique" ? "Études et honoraires techniques" : "Assurance dommages-ouvrage";
      m.set(cle, (m.get(cle) ?? 0) + l.ttc);
    }
  } else if (plan.mode === "forfait" && plan.forfait) {
    const def = FORFAITS[plan.forfait];
    const surface = plan.surface ?? etat.caracteristiques.surface ?? 0;
    for (const [k, part] of Object.entries(def.repartition) as [PosteBilan, number][]) m.set(LIBELLES_POSTES[k], def.prixM2 * surface * part);
  }
  const lignes = [...m.entries()].sort((a, b) => b[1] - a[1]);
  const somme = lignes.reduce((s0, [, v]) => s0 + v, 0);
  if (totalTechnique - somme > 50) lignes.push([somme ? "Aléas, honoraires et raccordements" : "Travaux (budget global)", totalTechnique - somme]);
  return lignes;
}

function Encadre({ titre, children, couleur }: { titre?: string; children: React.ReactNode; couleur?: string }) {
  return (
    <View wrap={false} style={{ marginTop: 8, padding: 8, backgroundColor: FOND_DOUX, borderLeftWidth: 3, borderLeftColor: couleur ?? ARGENT, borderRadius: 3 }}>
      {titre && <Text style={{ fontFamily: "InterGras", marginBottom: 4 }}>{titre}</Text>}
      {children}
    </View>
  );
}

export default function DossierBancaire({ etat, a, fiche, comps, libelle, profil, demande, d, format = "portrait" }: {
  etat: EtatAnalyse; a: Analyse; fiche: Fiche | null; comps: Comps | null; libelle: string;
  profil: ProfilFinancier; demande: DemandePret; d: Dossier; format?: FormatPDF;
}) {
  const paysage = format === "paysage";
  const taille = paysage ? TAILLE_PAYSAGE : "A4";
  const stylePage = paysage ? [s.page, pagePaysage] : s.page;
  const q = a.rp;
  const rp = completerOptionsRP(etat.rp);
  const c = etat.caracteristiques;
  const pa = fiche?.parcelle.ok ? fiche.parcelle.data : null;
  const emp = profil.emprunteurs.filter((e) => e.nom || e.revenusNetsAnnuels);
  const titre = `Demande de financement · ${libelle}`;
  const lg = profil.logement;
  const prixM2 = c.surface && q.prixAcquisition ? q.prixAcquisition / c.surface : null;
  const ventilation = ventilationTravaux(etat, q.travaux);
  const atouts = demande.atouts.split("\n").map((x) => x.trim()).filter(Boolean);
  const plan = etat.travauxPlan;
  const devis = plan.mode === "detail" ? chiffrer(plan.lignes, plan.gamme) : [];
  const piecesTouchees = plan.pieces.filter((p) => p.etat !== "bon" || p.prix);
  const coulEndet = d.endettementApres <= 0.35 ? VERT : ROUGE;
  const sousTitre = [c.type, c.surface ? `${c.surface} m²` : "", c.pieces ? `T${c.pieces}` : "", pa?.commune].filter(Boolean).join(" · ");
  const signature = {
    societe: emp.map((e) => e.nom).filter(Boolean).join(" et ") || undefined,
    lignes: emp.map((e) => [e.telephone, e.email].filter(Boolean).join(" · ")).filter(Boolean),
  };

  return (
    <Document title={`Demande de financement - ${libelle}`} author={signature.societe ?? "MADRIMMO"} subject="Demande de prêt immobilier, résidence principale">
      <PageDeGarde format={format} signature={signature} surtitre="DEMANDE DE FINANCEMENT · RÉSIDENCE PRINCIPALE" libelle={libelle} sousTitre={sousTitre} />

      {/* ---------- Emprunteurs ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={titre} />
        <Text style={s.h1}>Les emprunteurs</Text>
        <View style={s.deux}>
          {emp.map((e, i) => {
            const ag = age(e.naissance);
            const anc = anciennete(e.embauche);
            return (
              <View key={i} style={s.col}>
                <Text style={s.h2}>{emp.length > 1 ? (i === 0 ? "Emprunteur" : "Co-emprunteur") : "État civil"}</Text>
                <Text style={{ fontFamily: "InterGras" }}>{e.nom || "-"}</Text>
                {e.naissance && <Text>Né(e) le {new Date(e.naissance).toLocaleDateString("fr-FR")}{e.lieuNaissance ? ` à ${e.lieuNaissance}` : ""}{ag != null ? ` (${ag} ans)` : ""}</Text>}
                {[e.telephone, e.email].filter(Boolean).length > 0 && <Text>{[e.telephone, e.email].filter(Boolean).join(" · ")}</Text>}
                <Text style={s.h2}>Situation professionnelle</Text>
                <L l="Profession" v={e.profession || "-"} />
                <L l="Employeur" v={e.employeur || "-"} />
                <L l="Contrat" v={LIBELLES_CONTRATS[e.contrat]} />
                <L l="Ancienneté" v={anc == null ? "-" : anc < 1 ? `${Math.round(anc * 12)} mois` : `${Math.floor(anc)} an${anc >= 2 ? "s" : ""}`} />
                <L l="Salaire net annuel" v={eur(e.revenusNetsAnnuels)} />
                {e.primesAnnuelles > 0 && <L l="Primes annuelles" v={eur(e.primesAnnuelles)} />}
                {e.autresRevenusMensuels > 0 && <L l="Autres revenus mensuels" v={eur(e.autresRevenusMensuels)} />}
                <L l="Revenu net mensuel" v={eur((e.revenusNetsAnnuels + e.primesAnnuelles) / 12 + e.autresRevenusMensuels)} gras />
              </View>
            );
          })}
        </View>
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={s.h2}>Foyer</Text>
            <L l="Situation familiale" v={profil.situation} />
            <L l="Enfants à charge" v={String(profil.enfants)} />
            {profil.adresse ? <L l="Domicile actuel" v={profil.adresse} /> : null}
            <L l="Logement actuel" v={lg.statut === "locataire" ? `Locataire · loyer ${eur(lg.loyer)}/mois` : lg.statut === "proprietaire" ? "Propriétaire" : "Hébergé à titre gratuit"} />
            {lg.statut === "proprietaire" && <>
              {lg.description ? <L l="Description" v={lg.description} /> : null}
              <L l="Mensualité · capital restant dû" v={`${eur(lg.mensualite)} · ${eur(lg.crd)}`} />
              <L l="Après l'achat" v={lg.conserve ? "conservé" : "vendu ou remboursé"} />
            </>}
            {profil.banque ? <L l="Banque principale" v={`${profil.banque}${profil.clientDepuis ? ` depuis ${profil.clientDepuis}` : ""}`} /> : null}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Épargne et patrimoine</Text>
            <L l="Épargne disponible" v={eur(d.epargne)} />
            {profil.epargneMensuelle > 0 && <L l="Épargne mensuelle régulière" v={eur(profil.epargneMensuelle)} />}
            {profil.patrimoineFinancier > 0 && <L l="Patrimoine financier" v={eur(profil.patrimoineFinancier)} />}
            <L l="Apport dans le projet" v={eur(rp.apport)} />
            <L l="Épargne conservée après l'apport" v={eur(d.epargneApresApport)} gras />
          </View>
        </View>
        {(profil.biensLocatifs.length > 0 || profil.credits.length > 0) && (
          <>
            <Text style={s.h2}>Biens locatifs et crédits en cours</Text>
            <View style={s.th}><Text style={{ flex: 3 }}>Bien ou crédit</Text><Text style={{ flex: 1.2, textAlign: "right" }}>Loyer</Text><Text style={{ flex: 1.2, textAlign: "right" }}>Mensualité</Text><Text style={{ flex: 1.3, textAlign: "right" }}>Restant dû</Text></View>
            {profil.biensLocatifs.map((b, i) => (
              <View key={`b${i}`} style={s.tr}><Text style={{ flex: 3 }}>{b.libelle || "Bien locatif"}</Text><Text style={{ flex: 1.2, textAlign: "right" }}>{eur(b.loyerMensuel)}</Text><Text style={{ flex: 1.2, textAlign: "right" }}>{eur(b.mensualite)}</Text><Text style={{ flex: 1.3, textAlign: "right" }}>{eur(b.crd)}</Text></View>
            ))}
            {profil.credits.map((cr, i) => (
              <View key={`c${i}`} style={s.tr}><Text style={{ flex: 3 }}>{cr.libelle || "Crédit"}</Text><Text style={{ flex: 1.2, textAlign: "right" }}>-</Text><Text style={{ flex: 1.2, textAlign: "right" }}>{eur(cr.mensualite)}</Text><Text style={{ flex: 1.3, textAlign: "right" }}>{eur(cr.crd)}</Text></View>
            ))}
            {d.compensationBiens && (
              <Text style={{ marginTop: 4 }}>
                Calcul avec compensation bancaire à {pct(PART_LOYERS, 0)} : {eur(d.compensationBiens.loyers70)} - {eur(d.compensationBiens.mensualites)} de mensualités ={" "}
                <Text style={{ fontFamily: "InterGras", color: d.compensationBiens.solde >= 0 ? VERT : ROUGE }}>{d.compensationBiens.solde >= 0 ? `autofinancé (+${eur(d.compensationBiens.solde)})` : `effort de ${eur(-d.compensationBiens.solde)}`}</Text>
              </Text>
            )}
          </>
        )}
        <Pied texte="Dossier de financement" />
      </Page>

      {/* ---------- Le bien et les chiffres ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={titre} />
        <Text style={s.h1}>Le bien objet de la demande</Text>
        <View style={s.deux}>
          <View style={s.col}>
            <Text style={{ fontFamily: "InterGras" }}>{libelle}</Text>
            <Text>{[c.type, c.surface ? `${c.surface} m²` : "", c.pieces ? `${c.pieces} pièces` : "", c.terrain ? `terrain de ${c.terrain} m²` : "", c.etage, c.dpe ? `DPE ${c.dpe}` : ""].filter(Boolean).join(" · ")}</Text>
            {pa && <Text style={s.petit}>Parcelle {pa.section} {pa.numero}, {pa.commune}</Text>}
            {demande.description ? <Text style={{ marginTop: 4 }}>{esp(demande.description)}</Text> : null}
            {atouts.length > 0 && <>
              <Text style={s.h2}>Atouts</Text>
              {atouts.map((x) => <Text key={x} style={{ marginBottom: 2 }}>• {esp(x)}</Text>)}
            </>}
            {comps && (
              <>
                <Text style={s.h2}>Prix du secteur</Text>
                <L l={`Médiane de ${comps.stats.nb} ventes comparables (DVF, ${comps.rayon} m)`} v={m2(comps.stats.mediane)} />
                <L l="Fourchette 25 % - 75 %" v={`${m2(comps.stats.p25)} - ${m2(comps.stats.p75)}`} />
                {prixM2 ? <L l="Prix d'achat au m²" v={m2(prixM2)} gras /> : null}
                {prixM2 && comps.stats.mediane ? <Text style={s.petit}>{prixM2 <= comps.stats.mediane ? `Achat ${pct(1 - prixM2 / comps.stats.mediane, 0)} sous la médiane du secteur.` : `Achat ${pct(prixM2 / comps.stats.mediane - 1, 0)} au-dessus de la médiane, justifié par l'état et les prestations.`}</Text> : null}
              </>
            )}
          </View>
          <View style={s.col}>
            <Text style={s.h2}>Données chiffrées</Text>
            <L l="Prix d'achat FAI" v={eur(q.prixAcquisition)} />
            <L l={`Frais de notaire (${pct(rp.tauxNotaire)})`} v={eur(q.notaire)} />
            {q.apporteur > 0 && <L l="Honoraires d'intermédiaire" v={eur(q.apporteur)} />}
            <L l="Travaux TTC" v={eur(q.travaux)} />
            {ventilation.map(([k, v]) => (
              <View key={k} style={[s.ligne, { paddingLeft: 10 }]}><Text style={s.petit}>{k}</Text><Text style={s.petit}>{eur(v)}</Text></View>
            ))}
            <L l="Frais de garantie et de dossier" v={eur(q.financement.garantie + q.financement.dossier)} />
            <L l="Coût total du projet" v={eur(q.banque.coutProjet)} gras />
            <L l="Apport personnel" v={`- ${eur(rp.apport)}`} />
            <View style={s.total}><Text>Besoin de financement</Text><Text>{eur(d.capital)}</Text></View>
            <Text style={[s.petit, { marginTop: 3 }]}>Taux simulé {pct(rp.tauxPret, 2)} hors assurance, assurance {pct(rp.tauxAssurance, 2)} par an sur le capital initial.</Text>
          </View>
        </View>
        <Pied texte="Dossier de financement" />
      </Page>

      {/* ---------- Simulations, solvabilité, demande ---------- */}
      <Page size={taille} style={stylePage}>
        <Entete titre={titre} />
        <Text style={s.h1}>Simulations et solvabilité</Text>
        <View style={s.th}>
          <Text style={{ flex: 1.6 }}>Durée</Text>
          {demande.differeMois > 0 && <Text style={{ flex: 1.3, textAlign: "right" }}>Pendant le différé</Text>}
          <Text style={{ flex: 1.3, textAlign: "right" }}>Mensualité</Text>
          <Text style={{ flex: 1.2, textAlign: "right" }}>Coût du crédit</Text>
          <Text style={{ flex: 1.1, textAlign: "right" }}>Endettement</Text>
          <Text style={{ flex: 1.2, textAlign: "right" }}>Reste à vivre</Text>
        </View>
        {d.simulations.map((x) => (
          <View key={x.dureeMois} style={[s.tr, x === d.demandee ? { fontFamily: "InterGras" } : {}]}>
            <Text style={{ flex: 1.6 }}>{mois(x.dureeMois)}{x === d.demandee ? " · demandé" : ""}</Text>
            {demande.differeMois > 0 && <Text style={{ flex: 1.3, textAlign: "right" }}>{eur(x.mensualiteDiffere)}</Text>}
            <Text style={{ flex: 1.3, textAlign: "right" }}>{eur(x.mensualite)}</Text>
            <Text style={{ flex: 1.2, textAlign: "right" }}>{eur(x.coutCredit)}</Text>
            <Text style={{ flex: 1.1, textAlign: "right", color: x.endettement <= 0.35 ? VERT : ROUGE }}>{pct(x.endettement)}</Text>
            <Text style={{ flex: 1.2, textAlign: "right" }}>{eur(x.resteAVivre)}</Text>
          </View>
        ))}
        <Text style={[s.petit, { marginTop: 3 }]}>
          Mensualités assurance comprise{demande.differeMois > 0 ? `, après un différé ${demande.differeType} de ${demande.differeMois} mois inclus dans la durée` : ""}. Endettement selon la norme HCSF : charges de crédit / (revenus nets + {pct(PART_LOYERS, 0)} des loyers), plafond 35 %.
        </Text>

        <View style={s.deux}>
          <View style={s.col}>
            <Encadre titre="Solvabilité du foyer" couleur={coulEndet}>
              <L l="Revenus nets mensuels" v={eur(d.revenusMensuels)} />
              {d.loyersRetenus > 0 && <L l={`Loyers retenus (${pct(PART_LOYERS, 0)})`} v={eur(d.loyersRetenus)} />}
              <L l="Charges de crédit actuelles" v={eur(d.chargesAvant)} />
              <L l="Taux d'endettement actuel" v={pct(d.endettementAvant)} />
              <L l="Charges de crédit après le projet" v={eur(d.chargesApres)} />
              <View style={s.total}><Text>Taux d'endettement après le projet</Text><Text style={{ color: coulEndet }}>{pct(d.endettementApres)}</Text></View>
              <L l="Reste à vivre mensuel" v={eur(d.resteAVivre)} />
              <L l="Saut de charge" v={d.sautDeCharge <= 0 ? `aucun (${eur(d.sautDeCharge)})` : `+${eur(d.sautDeCharge)} par mois`} />
              <L l="Épargne de précaution après l'apport" v={`${eur(d.epargneApresApport)} · ${Math.max(0, Math.floor(d.moisDeMensualites))} mois de mensualités`} />
            </Encadre>
          </View>
          <View style={s.col}>
            <Encadre titre="La demande de financement">
              <L l="Montant demandé" v={eur(d.capital)} />
              <L l="Durée" v={mois(d.demandee.dureeMois)} />
              <L l="Mensualité assurance comprise" v={eur(d.demandee.mensualite)} />
              <L l="Différé" v={demande.differeMois > 0 ? `${demande.differeType} de ${demande.differeMois} mois (période de travaux)` : "aucun"} />
              <L l="Montage" v={LIBELLES_STRUCTURES[demande.structure]} />
              <L l="Garantie souhaitée" v={LIBELLES_GARANTIES[demande.garantie]} />
              <L l="Usage" v="Résidence principale" />
            </Encadre>
          </View>
        </View>
        {d.forts.length > 0 && (
          <View wrap={false}>
            <Text style={s.h2}>Points forts du dossier</Text>
            {d.forts.map((f) => <Text key={f.texte} style={{ marginBottom: 2 }}>• {esp(f.texte)}</Text>)}
          </View>
        )}
        <Pied texte="Dossier de financement" />
      </Page>

      {/* ---------- Annexe travaux ---------- */}
      {(devis.length > 0 || piecesTouchees.length > 0) && (
        <Page size={taille} style={stylePage}>
          <Entete titre={titre} />
          <Text style={s.h1}>Annexe · détail des travaux</Text>
          {piecesTouchees.length > 0 && <>
            <Text style={s.h2}>État des pièces</Text>
            <View style={s.th}><Text style={{ flex: 2 }}>Pièce</Text><Text style={{ flex: 1, textAlign: "right" }}>Surface</Text><Text style={{ flex: 1.5, paddingLeft: 10 }}>État</Text><Text style={{ flex: 1.2, textAlign: "right" }}>Prix saisi</Text><Text style={{ flex: 3, paddingLeft: 10 }}>Remarques</Text></View>
            {piecesTouchees.map((p) => (
              <View key={p.id} style={s.tr}>
                <Text style={{ flex: 2 }}>{LIBELLES_PIECES[p.type]}</Text>
                <Text style={{ flex: 1, textAlign: "right" }}>{p.surface ? `${p.surface} m²` : "-"}</Text>
                <Text style={{ flex: 1.5, paddingLeft: 10 }}>{LIBELLES_ETATS[p.etat]}</Text>
                <Text style={{ flex: 1.2, textAlign: "right" }}>{p.prix ? eur(p.prix) : "-"}</Text>
                <Text style={{ flex: 3, paddingLeft: 10 }}>{p.remarques ?? ""}</Text>
              </View>
            ))}
          </>}
          {devis.length > 0 && <>
            <Text style={s.h2}>Devis estimatif</Text>
            <View style={s.th}><Text style={{ flex: 4 }}>Poste</Text><Text style={{ flex: 1.2, textAlign: "right" }}>Quantité</Text><Text style={{ flex: 1.2, textAlign: "right" }}>Prix unitaire</Text><Text style={{ flex: 1.3, textAlign: "right" }}>Total TTC</Text></View>
            {devis.map((l) => (
              <View key={l.id} style={s.tr} wrap={false}>
                <Text style={{ flex: 4 }}>{l.lot}</Text>
                <Text style={{ flex: 1.2, textAlign: "right" }}>{esp(l.quantite.toLocaleString("fr-FR"))} {l.unite}</Text>
                <Text style={{ flex: 1.2, textAlign: "right" }}>{eur(l.prixUnitaire)}</Text>
                <Text style={{ flex: 1.3, textAlign: "right" }}>{eur(l.ttc)}</Text>
              </View>
            ))}
            <View style={s.total}><Text>Total du devis</Text><Text>{eur(devis.reduce((x, l) => x + l.ttc, 0))}</Text></View>
          </>}
          <Text style={[s.petit, { marginTop: 6 }]}>Montants TTC, prix saisis d'après devis d'artisans lorsqu'ils sont connus, sinon grille de prix {plan.gamme === "bas" ? "entrée" : plan.gamme === "haut" ? "haut" : "milieu"} de gamme. Les devis signés seront transmis avant l'offre de prêt.</Text>
          <Pied texte="Dossier de financement" />
        </Page>
      )}
    </Document>
  );
}
