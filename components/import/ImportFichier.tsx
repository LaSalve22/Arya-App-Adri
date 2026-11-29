"use client";
// Import d'un fichier existant pour le retravailler dans l'appli :
// bilan prévisionnel Excel (.xlsx), PDF d'analyse MADRIMMO (.pdf) ou sauvegarde de projets (.json).
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { etatParDefaut } from "@/lib/etat";
import { nouvelId, type Projet } from "@/lib/projets";
import { enregistrerSuivi } from "@/lib/depot/projets";
import { suivreProjet, type ProjetSuivi } from "@/lib/depot/conversion";
import { preferencesCourantes } from "@/lib/depot/profil";
import { importerBilanExcel, type BilanImporte } from "@/lib/import/bilanExcel";
import { extraireDuPdf, type DonneesPdf } from "@/lib/import/pdfProjet";
import { calculerBilan } from "@/lib/bilan/calcul";
import { eur, pct } from "@/lib/format";
import type { TypeProjet } from "@/lib/pipeline";
import type { Adresse } from "@/lib/sources/geo";

type Lu =
  | { genre: "excel"; nom: string; bilan: BilanImporte }
  | { genre: "pdf"; nom: string; donnees: DonneesPdf }
  | { genre: "json"; nom: string; projets: Projet[] };

const maintenant = () => new Date().toISOString();

async function lireFichier(f: File): Promise<Lu> {
  const ext = f.name.toLowerCase().split(".").pop();
  const octets = new Uint8Array(await f.arrayBuffer());
  if (ext === "xlsx" || ext === "xlsm") {
    const prefs = await preferencesCourantes();
    const base = etatParDefaut().hypotheses;
    if (prefs.tauxNotaire != null) base.tauxNotaire = prefs.tauxNotaire;
    return { genre: "excel", nom: f.name, bilan: await importerBilanExcel(octets, base) };
  }
  if (ext === "pdf") {
    const d = await extraireDuPdf(octets);
    if (!d) throw new Error("Ce PDF ne contient pas les données du projet : seuls les PDF exportés par MADRIMMO depuis cette version peuvent être réimportés. Pour un PDF plus ancien, ouvre l'analyse d'origine ou ressaisis-la.");
    return { genre: "pdf", nom: f.name, donnees: d };
  }
  if (ext === "json") {
    const x = JSON.parse(new TextDecoder().decode(octets));
    const liste = (Array.isArray(x) ? x : Array.isArray(x?.projets) ? x.projets : [x]) as Projet[];
    const projets = liste.filter((p) => p && typeof p === "object" && p.hypotheses && p.titre);
    if (!projets.length) throw new Error("Aucun projet MADRIMMO dans ce fichier JSON.");
    return { genre: "json", nom: f.name, projets };
  }
  if (ext === "xls") throw new Error("Ancien format Excel (.xls) : enregistre le classeur en .xlsx (Fichier → Enregistrer sous) puis réessaie.");
  throw new Error("Format non pris en charge : choisis un bilan Excel (.xlsx), un PDF MADRIMMO ou une sauvegarde .json.");
}

function ChoixType({ type, setType }: { type: TypeProjet; setType: (t: TypeProjet) => void }) {
  return (
    <div className="segments" role="radiogroup" aria-label="Type de projet">
      {(["MDB", "RP"] as TypeProjet[]).map((t) => (
        <button key={t} type="button" role="radio" aria-checked={type === t} className={type === t ? "actif" : ""} onClick={() => setType(t)}>Projet {t}</button>
      ))}
    </div>
  );
}

export default function ImportFichier() {
  const entree = useRef<HTMLInputElement>(null);
  const [lu, setLu] = useState<Lu | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [charge, setCharge] = useState(false);
  const [survol, setSurvol] = useState(false);

  async function traiter(f: File | undefined) {
    if (!f) return;
    setErr(null); setLu(null); setCharge(true);
    try { setLu(await lireFichier(f)); } catch (e) { setErr((e as Error).message); } finally { setCharge(false); }
  }

  return (
    <div className="carte pile">
      <div className="entete"><h2>Importer un fichier</h2><span className="doux petit">Bilan Excel · PDF MADRIMMO · sauvegarde .json</span></div>
      <div
        className={`depot-fichier${survol ? " survol" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); traiter(e.dataTransfer.files[0]); }}
      >
        <p>Glisse un fichier ici, ou</p>
        <button className="btn" type="button" onClick={() => entree.current?.click()}>Choisir un fichier</button>
        <input ref={entree} type="file" hidden accept=".xlsx,.xlsm,.xls,.pdf,.json,application/pdf,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { traiter(e.target.files?.[0]); e.target.value = ""; }} />
        <p className="doux petit">Le fichier est lu sur cet appareil : il n'est envoyé nulle part. Le projet créé s'ouvre ensuite pour être retravaillé.</p>
      </div>
      {charge && <p className="chargement">Lecture du fichier…</p>}
      {err && <p className="erreur">{err}</p>}
      {lu?.genre === "excel" && <DepuisExcel key={lu.nom} lu={lu} />}
      {lu?.genre === "pdf" && <DepuisPdf key={lu.nom} lu={lu} />}
      {lu?.genre === "json" && <DepuisJson key={lu.nom} lu={lu} />}
      <p className="doux petit">Pour joindre des devis, diagnostics ou photos à un projet : ouvre le projet, onglet « Dossier ».</p>
    </div>
  );
}

function useCreation() {
  const router = useRouter();
  const [enCours, setEnCours] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function creer(p: Projet, type: TypeProjet) {
    setEnCours(true); setErr(null);
    try {
      const r = await enregistrerSuivi(suivreProjet(p, type, type === "RP" ? "visite" : "analyse"), { evenement: "import" });
      router.push(`/bien?projet=${r.id}`);
    } catch (e) { setErr((e as Error).message); setEnCours(false); }
  }
  return { creer, enCours, err };
}

function DepuisExcel({ lu }: { lu: Extract<Lu, { genre: "excel" }> }) {
  const { bilan } = lu;
  const [type, setType] = useState<TypeProjet>("MDB");
  const [q, setQ] = useState("");
  const [choix, setChoix] = useState<Adresse[]>([]);
  const [adresse, setAdresse] = useState<Adresse | null>(null);
  const { creer, enCours, err } = useCreation();
  const r = calculerBilan(bilan.hypotheses);

  async function chercher(v: string) {
    setQ(v); setAdresse(null);
    if (v.trim().length < 3) return setChoix([]);
    const x = await fetch(`/api/adresse?q=${encodeURIComponent(v)}`).then((y) => (y.ok ? y.json() : [])).catch(() => []);
    setChoix(Array.isArray(x) ? x.slice(0, 5) : []);
  }

  function valider() {
    if (!adresse) return;
    const base = etatParDefaut();
    const surface = bilan.surface;
    creer({
      id: nouvelId(), titre: adresse.label, adresse: adresse.label, lon: adresse.lon, lat: adresse.lat, codeInsee: adresse.codeInsee,
      typeBien: bilan.hypotheses.lots.length > 1 ? "Immeuble" : "Appartement", surface, prixAffiche: bilan.prix, margeCible: base.margeCible,
      hypotheses: bilan.hypotheses, historique: [],
      caracteristiques: { ...base.caracteristiques, type: bilan.hypotheses.lots.length > 1 ? "Immeuble" : "Appartement", surface },
      creeLe: maintenant(), majLe: maintenant(),
    }, type);
  }

  return (
    <div className="pile">
      <h3>{lu.nom}</h3>
      <ul className="petit">{bilan.resume.map((l) => <li key={l}>{l}</li>)}</ul>
      <p>Bilan recalculé : bénéfice net {eur(r.beneficeNet)}, marge {pct(r.margeSurCA)} du CA.</p>
      {bilan.alertes.map((a) => <p key={a} className="alerte petit">{a}</p>)}
      <label className="champ">Adresse du bien (Occitanie), pour le PLU, les risques et les ventes DVF
        <input value={q} onChange={(e) => chercher(e.target.value)} placeholder="12 rue de la Loge, Montpellier" autoComplete="off" />
      </label>
      {!adresse && choix.length > 0 && (
        <div className="pile" style={{ gap: 4 }}>
          {choix.map((c) => <button key={c.label} type="button" className="btn" style={{ textAlign: "left" }} onClick={() => { setAdresse(c); setQ(c.label); setChoix([]); }}>{c.label}</button>)}
        </div>
      )}
      <div className="ligne">
        <ChoixType type={type} setType={setType} />
        <button className="btn principal" onClick={valider} disabled={!adresse || enCours}>{enCours ? "Création…" : adresse ? `Créer le projet ${type}` : "Choisis d'abord l'adresse"}</button>
      </div>
      {err && <p className="erreur">{err}</p>}
    </div>
  );
}

function DepuisPdf({ lu }: { lu: Extract<Lu, { genre: "pdf" }> }) {
  const d = lu.donnees;
  const [type, setType] = useState<TypeProjet>("MDB");
  const { creer, enCours, err } = useCreation();
  const r = calculerBilan(d.hypotheses);
  return (
    <div className="pile">
      <h3>{d.titre}</h3>
      <p className="petit">{[d.typeBien, d.surface ? `${d.surface} m²` : "", d.prixAffiche ? `affiché ${eur(d.prixAffiche)}` : ""].filter(Boolean).join(" · ")}</p>
      <p>Bilan du PDF : bénéfice net {eur(r.beneficeNet)}, marge {pct(r.margeSurCA)} du CA.</p>
      <div className="ligne">
        <ChoixType type={type} setType={setType} />
        <button className="btn principal" disabled={enCours} onClick={() => creer({ ...d, id: nouvelId(), creeLe: maintenant(), majLe: maintenant() }, type)}>
          {enCours ? "Création…" : `Créer le projet ${type}`}
        </button>
      </div>
      {err && <p className="erreur">{err}</p>}
    </div>
  );
}

function DepuisJson({ lu }: { lu: Extract<Lu, { genre: "json" }> }) {
  const [types, setTypes] = useState<Record<number, TypeProjet>>(() =>
    Object.fromEntries(lu.projets.map((p, k) => [k, ((p as Partial<ProjetSuivi>).type ?? "MDB") as TypeProjet])),
  );
  const [etat, setEtat] = useState<"" | "encours" | "fait">("");
  const [err, setErr] = useState<string | null>(null);
  async function importer() {
    setEtat("encours"); setErr(null);
    try {
      for (const [k, p] of lu.projets.entries()) {
        // Nouvel identifiant : l'import ajoute des projets, il n'écrase jamais un projet existant.
        await enregistrerSuivi(suivreProjet({ ...p, id: nouvelId() }, types[k]), { evenement: "import" });
      }
      setEtat("fait");
    } catch (e) { setErr((e as Error).message); setEtat(""); }
  }
  if (etat === "fait") return <p className="puce bon">{lu.projets.length} projet(s) importé(s). <Link href="/projets/mdb">Voir les projets</Link></p>;
  return (
    <div className="pile">
      <h3>{lu.nom} · {lu.projets.length} projet{lu.projets.length > 1 ? "s" : ""}</h3>
      <div className="defile">
        <table className="t"><tbody>
          {lu.projets.map((p, k) => (
            <tr key={k}>
              <td>{p.titre}<div className="doux petit">{p.typeBien}{p.surface ? ` · ${p.surface} m²` : ""}</div></td>
              <td className="n"><ChoixType type={types[k]} setType={(t) => setTypes({ ...types, [k]: t })} /></td>
            </tr>
          ))}
        </tbody></table>
      </div>
      <div><button className="btn principal" onClick={importer} disabled={etat === "encours"}>{etat === "encours" ? "Import…" : "Importer"}</button></div>
      {err && <p className="erreur">{err}</p>}
    </div>
  );
}
