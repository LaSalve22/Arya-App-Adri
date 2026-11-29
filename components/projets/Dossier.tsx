"use client";
// Dossier de pièces d'un projet (devis, diagnostics, photos, actes…), rangé dans le stockage Supabase « pieces ».
// Les fichiers ne sont lisibles que par les membres (règles du stockage), via des liens temporaires.
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { journaliser } from "@/lib/depot/projets";
import { dateFr } from "@/lib/format";

export const CATEGORIES_PIECES = [
  ["devis", "Devis et chiffrages"],
  ["diagnostics", "Diagnostics"],
  ["photos", "Photos et plans"],
  ["actes", "Compromis, actes, offres"],
  ["banque", "Banque et financement"],
  ["autre", "Autre"],
] as const;
type Categorie = (typeof CATEGORIES_PIECES)[number][0];

interface Piece { chemin: string; nom: string; categorie: Categorie; taille: number; le: string }

const SEAU = "pieces";
const TAILLE_MAX = 50 * 1024 * 1024;

/** Nom de fichier accepté par le stockage : sans accents ni caractères spéciaux. */
export const nomStockage = (n: string) =>
  n.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").replace(/_+/g, "_").slice(-120) || "fichier";

const lisible = (o: number) => (o > 1e6 ? `${(o / 1e6).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(o / 1e3))} ko`);

/** Catégorie devinée d'après le nom du fichier. */
function deviner(nom: string, type: string): Categorie {
  if (/devis|chiffr|estimat/i.test(nom)) return "devis";
  if (/diag|dpe|amiante|plomb|termite|electri|gaz|erp|carrez/i.test(nom)) return "diagnostics";
  if (/compromis|acte|offre|promesse|notaire|bail/i.test(nom)) return "actes";
  if (/banque|pret|prêt|financ|accord|simulation/i.test(nom)) return "banque";
  if (type.startsWith("image/") || /plan/i.test(nom)) return "photos";
  return "autre";
}

export default function Dossier({ projetId }: { projetId: string | null }) {
  const sb = supabase();
  const entree = useRef<HTMLInputElement>(null);
  const entreeDossier = useRef<HTMLInputElement>(null);
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [categorie, setCategorie] = useState<Categorie | "auto">("auto");
  const [envoi, setEnvoi] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const partage = !!sb && !!projetId && /^[0-9a-f-]{36}$/i.test(projetId);

  const charger = useCallback(async () => {
    if (!sb || !partage) return;
    const toutes: Piece[] = [];
    for (const [cat] of CATEGORIES_PIECES) {
      const { data, error } = await sb.storage.from(SEAU).list(`${projetId}/${cat}`, { limit: 500, sortBy: { column: "created_at", order: "desc" } });
      if (error) { setErr(/not found|bucket/i.test(error.message) ? "Le stockage « pieces » n'existe pas encore : lance le script SQL du dossier dans Supabase." : error.message); return; }
      for (const f of data ?? []) {
        if (!f.id) continue; // sous-dossier
        toutes.push({ chemin: `${projetId}/${cat}/${f.name}`, nom: f.name.replace(/^\d{13}-/, ""), categorie: cat, taille: f.metadata?.size ?? 0, le: f.created_at ?? "" });
      }
    }
    setPieces(toutes);
  }, [sb, partage, projetId]);
  useEffect(() => { charger(); }, [charger]);

  if (!sb) return <div className="carte"><p>Le dossier de pièces fonctionne avec la base partagée (connexion Supabase) : il n'est pas disponible sur cette version.</p></div>;
  if (!partage) return <div className="carte"><p>Enregistre d'abord l'analyse en projet MDB ou RP : le dossier de pièces est rattaché au projet.</p></div>;

  async function envoyer(fichiers: FileList | null) {
    if (!sb || !fichiers?.length) return;
    setErr(null);
    const liste = [...fichiers].filter((f) => !f.name.startsWith("."));
    let n = 0;
    for (const f of liste) {
      if (f.size > TAILLE_MAX) { setErr(`${f.name} dépasse 50 Mo : non envoyé.`); continue; }
      const cat = categorie === "auto" ? deviner(f.name, f.type) : categorie;
      setEnvoi(`Envoi ${++n}/${liste.length} : ${f.name}`);
      const chemin = `${projetId}/${cat}/${Date.now()}-${nomStockage(f.name)}`;
      const { error } = await sb.storage.from(SEAU).upload(chemin, f, { contentType: f.type || undefined, upsert: false });
      if (error) { setErr(`${f.name} : ${error.message}`); continue; }
      await journaliser(projetId!, "piece", { nom: f.name, categorie: cat });
    }
    setEnvoi(null);
    charger();
  }

  async function ouvrir(p: Piece) {
    const { data, error } = await sb!.storage.from(SEAU).createSignedUrl(p.chemin, 3600);
    if (error || !data) return setErr(error?.message ?? "Lien indisponible.");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function supprimer(p: Piece) {
    if (!window.confirm(`Supprimer « ${p.nom} » du dossier ?`)) return;
    const { error } = await sb!.storage.from(SEAU).remove([p.chemin]);
    if (error) return setErr(error.message);
    await journaliser(projetId!, "piece_supprimee", { nom: p.nom });
    charger();
  }

  return (
    <div className="pile">
      <div className="carte pile">
        <div className="entete"><h2>Dossier du projet</h2><span className="doux petit">Visible par les deux associés · 50 Mo max par fichier</span></div>
        <div className="champ">
          Ranger dans
          <div className="segments" role="radiogroup" aria-label="Catégorie">
            {([["auto", "Automatique"], ...CATEGORIES_PIECES] as [Categorie | "auto", string][]).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={categorie === k} className={categorie === k ? "actif" : ""} onClick={() => setCategorie(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="depot-fichier" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); envoyer(e.dataTransfer.files); }}>
          <p>Glisse des fichiers ici, ou</p>
          <div className="ligne" style={{ justifyContent: "center" }}>
            <button className="btn" type="button" onClick={() => entree.current?.click()}>Ajouter des fichiers</button>
            <button className="btn" type="button" onClick={() => entreeDossier.current?.click()}>Ajouter un dossier entier</button>
          </div>
          <input ref={entree} type="file" multiple hidden onChange={(e) => { envoyer(e.target.files); e.target.value = ""; }} />
          <input ref={entreeDossier} type="file" multiple hidden {...{ webkitdirectory: "" }} onChange={(e) => { envoyer(e.target.files); e.target.value = ""; }} />
        </div>
        {envoi && <p className="chargement">{envoi}</p>}
        {err && <p className="erreur">{err}</p>}
      </div>
      {!pieces ? <p className="chargement">Chargement du dossier…</p> : CATEGORIES_PIECES.map(([cat, libelle]) => {
        const l = pieces.filter((p) => p.categorie === cat);
        if (!l.length) return null;
        return (
          <div key={cat} className="carte pile">
            <h3>{libelle} · {l.length}</h3>
            <div className="defile">
              <table className="t"><tbody>
                {l.map((p) => (
                  <tr key={p.chemin}>
                    <td><button type="button" className="lien" onClick={() => ouvrir(p)}>{p.nom}</button></td>
                    <td className="n doux petit">{lisible(p.taille)}</td>
                    <td className="n doux petit">{p.le ? dateFr(p.le) : ""}</td>
                    <td className="n"><button type="button" className="lien petit" onClick={() => supprimer(p)}>Supprimer</button></td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          </div>
        );
      })}
      {pieces && !pieces.length && <p className="doux">Aucune pièce pour l'instant.</p>}
    </div>
  );
}
