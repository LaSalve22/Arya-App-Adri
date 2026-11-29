"use client";
// Reprise des projets enregistrés dans ce navigateur vers la base partagée : sauvegarde JSON, choix MDB ou RP, envoi.
import { useEffect, useState } from "react";
import { depotPartage, enregistrerSuivi, projetsDuNavigateur } from "@/lib/depot/projets";
import { suivreProjet } from "@/lib/depot/conversion";
import type { Projet } from "@/lib/projets";
import type { TypeProjet } from "@/lib/pipeline";

const CLE_MASQUEE = "madrimmo.reprise.masquee";

export default function Reprise({ fini }: { fini: () => void }) {
  const [locaux, setLocaux] = useState<Projet[]>([]);
  const [types, setTypes] = useState<Record<string, TypeProjet>>({});
  const [etat, setEtat] = useState<"" | "encours" | "fait">("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!depotPartage()) return;
    try { if (localStorage.getItem(CLE_MASQUEE)) return; } catch { /* stockage indisponible */ }
    setLocaux(projetsDuNavigateur());
  }, []);
  if (!locaux.length || etat === "fait") return null;

  function sauvegarder() {
    const blob = new Blob([JSON.stringify(locaux, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `MADRIMMO_sauvegarde_projets_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  async function importer() {
    setEtat("encours"); setErr(null);
    sauvegarder();
    try {
      for (const p of locaux) await enregistrerSuivi(suivreProjet(p, types[p.id] ?? "MDB", "analyse"), { evenement: "reprise" });
      try { localStorage.setItem(CLE_MASQUEE, new Date().toISOString()); } catch { /* ignoré */ }
      setEtat("fait");
      fini();
    } catch (e) { setErr((e as Error).message); setEtat(""); }
  }

  function masquer() {
    try { localStorage.setItem(CLE_MASQUEE, "masque"); } catch { /* ignoré */ }
    setLocaux([]);
  }

  return (
    <div className="carte pile">
      <div className="entete"><h2>Reprendre {locaux.length} projet{locaux.length > 1 ? "s" : ""} de cet appareil</h2></div>
      <p className="petit">Ces projets ont été enregistrés dans ce navigateur avant la base partagée. Une sauvegarde est téléchargée, puis ils deviennent visibles par Adrien et Maëva sur tous les appareils. Ils restent aussi dans ce navigateur.</p>
      <div className="defile">
        <table className="t"><tbody>
          {locaux.map((p) => (
            <tr key={p.id}>
              <td>{p.titre}<div className="doux petit">{p.typeBien}{p.surface ? ` · ${p.surface} m²` : ""}</div></td>
              <td className="n">
                <div className="segments" role="radiogroup" aria-label={`Type de ${p.titre}`}>
                  {(["MDB", "RP"] as TypeProjet[]).map((t) => (
                    <button key={t} type="button" role="radio" aria-checked={(types[p.id] ?? "MDB") === t} className={(types[p.id] ?? "MDB") === t ? "actif" : ""} onClick={() => setTypes({ ...types, [p.id]: t })}>{t}</button>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody></table>
      </div>
      {err && <p className="erreur">{err}</p>}
      <div className="ligne">
        <button className="btn principal" onClick={importer} disabled={etat === "encours"}>{etat === "encours" ? "Import…" : "Sauvegarder et importer"}</button>
        <button className="btn" onClick={sauvegarder}>Télécharger la sauvegarde seule</button>
        <button className="lien petit" onClick={masquer}>Ne plus proposer</button>
      </div>
    </div>
  );
}
