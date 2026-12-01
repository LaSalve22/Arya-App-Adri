"use client";
// Étude de marché d'un secteur : choix des communes ou d'un quartier dessiné, rapport, synthèse, enregistrement.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import type { Commune } from "@/lib/sources/geo";
import { NOMS_DEPARTEMENTS } from "@/lib/sources/occitanie";
import type { Etude } from "@/lib/etude/construire";
import { polygoneValide, surfaceKm2, titrePerimetre, type Perimetre } from "@/lib/etude/perimetre";
import { decoderLien } from "@/lib/etude/lien";
import { enregistrerEtude, etudeCouvre, lireEtude, supprimerEtude, type EtudeEnregistree } from "@/lib/depot/etudes";
import { depotPartage, listerSuivis } from "@/lib/depot/projets";
import type { ProjetSuivi } from "@/lib/depot/conversion";
import { libelleEtape } from "@/lib/pipeline";
import { dateFr } from "@/lib/format";
import RapportEtude from "@/components/etude/RapportEtude";
import TexteSynthese from "@/components/etude/TexteSynthese";

const CarteSecteur = dynamic(() => import("@/components/etude/CarteSecteur"), { ssr: false, loading: () => <div className="carte-map chargement">Chargement de la carte…</div> });

export default function Page() {
  return <Suspense fallback={<p className="chargement">Chargement…</p>}><PageEtude /></Suspense>;
}

function PageEtude() {
  const sp = useSearchParams();
  const router = useRouter();
  const id = sp.get("id");
  const [liste, setListe] = useState<Commune[]>([]);
  const [choisies, setChoisies] = useState<Commune[]>([]);
  const [q, setQ] = useState("");
  const [polygone, setPolygone] = useState<[number, number][]>([]);
  const [dessin, setDessin] = useState(false);
  const [etude, setEtude] = useState<Etude | null>(null);
  const [enregistree, setEnregistree] = useState<EtudeEnregistree | null>(null);
  const [synthese, setSynthese] = useState("");
  const [travaux, setTravaux] = useState(1000);
  const [notes, setNotes] = useState("");
  const [prive, setPrive] = useState(false);
  const [charge, setCharge] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [projets, setProjets] = useState<ProjetSuivi[]>([]);

  useEffect(() => { fetch("/api/communes").then((r) => r.json()).then((d) => Array.isArray(d) && setListe(d)).catch(() => setErr("Liste des communes indisponible.")); }, []);
  useEffect(() => { listerSuivis().then(setProjets).catch(() => {}); }, []);

  const perimetre: Perimetre = useMemo(() => ({
    communes: choisies.map((c) => ({ code: c.code, nom: c.nom, population: c.population })),
    polygone: polygone.length >= 3 ? polygone : null,
  }), [choisies, polygone]);

  const lancer = useCallback(async (p: Perimetre) => {
    if (!p.communes.length) return;
    setCharge(`Collecte des données de ${p.communes.map((c) => c.nom).join(", ")} : ventes DVF, INSEE, loyers, DPE, entreprises… (jusqu'à une minute)`);
    setErr(null); setMessage(null);
    try {
      const r = await fetch("/api/etude", { method: "POST", body: JSON.stringify(p) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.erreur);
      setEtude(d as Etude);
    } catch (e) { setErr((e as Error).message); } finally { setCharge(null); }
  }, []);

  // Ouverture : étude enregistrée (?id=) ou lien (?communes=…#e=… envoyé par Claude, avec sa synthèse)
  useEffect(() => {
    if (!liste.length) return;
    if (id) {
      lireEtude(id).then((e) => {
        if (!e) return setErr("Étude introuvable (supprimée, ou enregistrée sur un autre appareil).");
        setEnregistree(e); setEtude(e.donnees); setSynthese(e.synthese); setNotes(e.notes); setPrive(!!e.prive);
        setChoisies(e.perimetre.communes.map((c) => liste.find((x) => x.code === c.code) ?? ({ ...c, codeDepartement: c.code.slice(0, 2), codesPostaux: [] } as Commune)));
        setPolygone(e.perimetre.polygone ?? []);
      }).catch((x) => setErr(x.message));
      return;
    }
    const codes = (sp.get("communes") ?? "").split(",").filter(Boolean);
    if (!codes.length) return;
    const c = codes.map((code) => liste.find((x) => x.code === code)).filter(Boolean) as Commune[];
    const contenu = decoderLien(new URLSearchParams(window.location.hash.slice(1)).get("e") ?? "");
    setChoisies(c);
    if (contenu?.polygone) setPolygone(contenu.polygone);
    if (contenu?.synthese) { setSynthese(contenu.synthese); setMessage("Synthèse de Claude reçue : vérifie-la puis enregistre l'étude."); }
    lancer({ communes: c.map((x) => ({ code: x.code, nom: x.nom, population: x.population })), polygone: contenu?.polygone ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liste, id]);

  const suggestions = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return liste.filter((c) => !choisies.some((x) => x.code === c.code) && (c.nom.toLowerCase().startsWith(s) || c.codesPostaux.some((cp) => cp.startsWith(s)))).slice(0, 8);
  }, [q, liste, choisies]);

  const centre = choisies[0]?.centre ?? null;
  const couverts = useMemo(() => projets.filter((p) => etudeCouvre(perimetre, p)), [projets, perimetre]);

  async function enregistrer() {
    if (!etude) return;
    setErr(null);
    try {
      const r = await enregistrerEtude({
        id: enregistree?.id, titre: titrePerimetre(etude.perimetre), perimetre: etude.perimetre, donnees: etude, synthese, notes,
        ...(depotPartage() ? { prive } : {}),
      });
      setEnregistree(r);
      setMessage("Étude enregistrée.");
      if (id !== r.id) router.replace(`/marche/etude?id=${r.id}`);
    } catch (e) { setErr((e as Error).message); }
  }

  async function supprimer() {
    if (!enregistree || !window.confirm("Supprimer cette étude ?")) return;
    try { await supprimerEtude(enregistree.id); router.push("/marche"); } catch (e) { setErr((e as Error).message); }
  }

  async function telechargerPdf() {
    if (!etude) return;
    setCharge("Génération du PDF…");
    try {
      const [{ pdf }, { default: EtudePDF }, profil] = await Promise.all([import("@react-pdf/renderer"), import("@/components/pdf/EtudePDF"), import("@/lib/depot/profil")]);
      const [p, s] = await Promise.all([profil.lireProfil().catch(() => null), profil.lireSociete().catch(() => null)]);
      const format = window.matchMedia("(min-width: 1024px)").matches ? "paysage" : "portrait";
      const blob = await pdf(<EtudePDF etude={etude} synthese={synthese} notes={notes} format={format} signature={profil.signatureDuDossier(p, s)} travaux={travaux} />).toBlob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `MADRIMMO_etude_${etude.perimetre.communes.map((c) => c.nom).join("-").replace(/[^\wÀ-ÿ-]+/g, "-")}_${new Date().toISOString().slice(0, 10)}.pdf`;
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { console.error(e); setErr("La génération du PDF a échoué."); } finally { setCharge(null); }
  }

  const consigneClaude = etude
    ? `Avec le connecteur MADRIMMO, utilise l'outil etude_marche pour ${etude.perimetre.communes.map((c) => `${c.nom} (${c.code})`).join(", ")}${polygoneValide(etude.perimetre.polygone) ? " (quartier dessiné)" : ""}, puis rédige la synthèse d'étude de marché pour notre activité de marchand de biens et renvoie-la avec l'outil lien_etude.`
    : "";

  return (
    <div className="pile">
      <div className="entete">
        <div>
          <h1>{etude ? titrePerimetre(etude.perimetre) : "Nouvelle étude de marché"}</h1>
          {enregistree && <p className="doux petit">Enregistrée le {dateFr(enregistree.majLe)}{enregistree.creePar ? ` par ${enregistree.creePar.split("@")[0]}` : ""} · chiffres du {dateFr(enregistree.donnees.date)}</p>}
        </div>
        <Link href="/marche" className="petit">Toutes les études</Link>
      </div>

      {/* ---------- Secteur ---------- */}
      <div className="carte pile">
        <h2>Secteur</h2>
        <label className="champ">
          Communes d'Occitanie (8 au maximum)
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ex. Narbonne, Gruissan, 11100…" />
          {suggestions.length > 0 && (
            <div className="suggestions">
              {suggestions.map((c) => (
                <button key={c.code} type="button" onClick={() => { if (choisies.length < 8) setChoisies([...choisies, c]); setQ(""); }}>
                  {c.nom} <span className="doux petit">{c.codesPostaux[0]} · {NOMS_DEPARTEMENTS[c.codeDepartement]}</span>
                </button>
              ))}
            </div>
          )}
        </label>
        {choisies.length > 0 && (
          <div className="communes-choisies">
            {choisies.map((c) => (
              <span key={c.code} className="puce">{c.nom}<button type="button" aria-label={`Retirer ${c.nom}`} onClick={() => setChoisies(choisies.filter((x) => x.code !== c.code))}>×</button></span>
            ))}
          </div>
        )}
        {centre && (
          <>
            <div className="ligne">
              <button type="button" className={`btn${dessin ? " principal" : ""}`} onClick={() => setDessin(!dessin)}>{dessin ? "Terminer le quartier" : polygone.length ? "Modifier le quartier" : "Dessiner un quartier"}</button>
              {polygone.length > 0 && <button type="button" className="btn" onClick={() => setPolygone(polygone.slice(0, -1))}>Annuler le dernier point</button>}
              {polygone.length > 0 && <button type="button" className="lien petit" onClick={() => { setPolygone([]); setDessin(false); }}>Effacer le quartier</button>}
              <span className="doux petit">
                {dessin ? "Clique sur la carte pour poser les sommets du quartier." : polygone.length >= 3 ? `Quartier de ${surfaceKm2(polygone).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km² : seules les ventes à l'intérieur sont étudiées.` : "Facultatif : sans quartier, toute la commune est étudiée."}
              </span>
            </div>
            {(dessin || polygone.length > 0) && <CarteSecteur centre={centre} polygone={polygone} dessin={dessin} ajouter={(p) => setPolygone([...polygone, p])} />}
          </>
        )}
        <div className="ligne">
          <button className="btn principal" disabled={!choisies.length || !!charge || (polygone.length > 0 && polygone.length < 3)} onClick={() => { setDessin(false); lancer(perimetre); }}>
            {etude ? "Actualiser l'étude" : "Lancer l'étude"}
          </button>
          {polygone.length > 0 && polygone.length < 3 && <span className="doux petit">Il faut au moins 3 points pour fermer le quartier.</span>}
        </div>
      </div>

      {charge && <p className="chargement">{charge}</p>}
      {err && <p className="erreur">{err}</p>}
      {message && <p className="ok">{message}</p>}

      {etude && (
        <>
          <div className="carte pile">
            <div className="entete">
              <h2>Enregistrer et partager</h2>
              <div className="ligne">
                {depotPartage() && !enregistree && <label className="ligne petit"><input type="checkbox" checked={prive} onChange={(e) => setPrive(e.target.checked)} /> Privée</label>}
                <button className="btn principal" onClick={enregistrer}>{enregistree ? "Mettre à jour l'étude" : "Enregistrer l'étude"}</button>
                <button className="btn" onClick={telechargerPdf} disabled={!!charge}>Télécharger le PDF</button>
                {enregistree && <button className="lien petit" onClick={supprimer}>Supprimer</button>}
              </div>
            </div>
            <p className="doux petit">Une étude enregistrée garde ses chiffres à sa date ; « Actualiser l'étude » les recalcule.</p>
          </div>

          <RapportEtude etude={etude} centre={centre} travaux={travaux} setTravaux={setTravaux} />

          <div className="carte pile">
            <h2>Synthèse de Claude</h2>
            {synthese ? <TexteSynthese texte={synthese} /> : <p className="doux">Pas encore de synthèse rédigée.</p>}
            <details>
              <summary className="petit">Demander la synthèse à Claude</summary>
              <p className="petit">Dans Claude (connecteur MADRIMMO activé), colle cette demande. Claude te renvoie un lien qui rouvre cette étude avec sa synthèse :</p>
              <pre className="petit" style={{ whiteSpace: "pre-wrap" }}>{consigneClaude}</pre>
              <button className="btn" type="button" onClick={() => navigator.clipboard?.writeText(consigneClaude).then(() => setMessage("Demande copiée."))}>Copier la demande</button>
            </details>
            <label className="champ">Synthèse (modifiable, ou colle ici le texte de Claude)<textarea rows={8} value={synthese} onChange={(e) => setSynthese(e.target.value)} /></label>
            <label className="champ">Notes du terrain<textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Quartiers à cibler, agents rencontrés, rues à éviter…" /></label>
          </div>

          <div className="carte pile">
            <h2>Projets dans ce secteur</h2>
            {couverts.length ? (
              <table className="t"><tbody>
                {couverts.map((p) => (
                  <tr key={p.id}><td><Link href={`/bien?projet=${p.id}`}>{p.titre}</Link></td><td><span className="puce">{p.type}</span></td><td>{p.archive ? "Archivé" : libelleEtape(p.type, p.etape)}</td></tr>
                ))}
              </tbody></table>
            ) : <p className="doux">Aucun projet enregistré dans ce secteur.</p>}
            <div><Link className="btn" href="/analyse">Analyser un bien du secteur</Link></div>
          </div>
        </>
      )}
    </div>
  );
}
