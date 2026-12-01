"use client";
// Champ d'adresse avec suggestions (Base Adresse Nationale, Occitanie), orientées vers la commune connue.
import { useEffect, useRef, useState } from "react";
import type { Adresse } from "@/lib/sources/geo";

const TYPES: Record<string, string> = { housenumber: "adresse", street: "rue", locality: "lieu-dit", municipality: "commune" };

/** Requête envoyée au géocodeur : le texte, complété par la commune si elle n'y figure pas. */
export function requeteAdresse(texte: string, contexte: string): string {
  const t = texte.trim(), c = contexte.trim();
  if (!c) return t;
  const bas = t.toLowerCase();
  const dejaLa = c.split(/\s+/).some((m) => m.length >= 3 && bas.includes(m.toLowerCase()));
  return dejaLa ? t : `${t} ${c}`;
}

export default function ChampAdresse({ libelle, valeur, choisie, contexte, onTexte, onChoix, placeholder }: {
  libelle: string;
  valeur: string;
  choisie: Adresse | null;
  /** « code postal ville » de l'annonce, pour orienter la recherche. */
  contexte: string;
  onTexte: (t: string) => void;
  onChoix: (a: Adresse) => void;
  placeholder?: string;
}) {
  const [res, setRes] = useState<Adresse[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const [cherche, setCherche] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(t.current);
    if (!ouvert || valeur.trim().length < 3 || (choisie && choisie.label === valeur)) { setRes([]); return; }
    t.current = setTimeout(async () => {
      setCherche(true);
      try {
        const r = await fetch(`/api/adresse?q=${encodeURIComponent(requeteAdresse(valeur, contexte))}`);
        const d = await r.json();
        if (!r.ok) { setErr(d.erreur ?? "Recherche d'adresse indisponible."); setRes([]); return; }
        setErr(null); setRes(d); setActif(-1);
      } catch { setErr("Recherche d'adresse indisponible : vérifie la connexion."); }
      finally { setCherche(false); }
    }, 250);
  }, [valeur, contexte, ouvert, choisie]);

  const choisir = (a: Adresse) => { onChoix(a); setOuvert(false); setRes([]); };

  return (
    <div className="champ" style={{ position: "relative", display: "grid", gap: 4, fontSize: 12, color: "var(--doux)" }}>
      <label htmlFor="adresse-annonce">{libelle}{choisie && <span className="bon"> · ✓ {TYPES[choisie.type] === "adresse" ? "adresse localisée" : `${TYPES[choisie.type] ?? "lieu"} localisé${choisie.type === "street" ? "e" : ""}`}</span>}</label>
      <input
        id="adresse-annonce" value={valeur} style={{ color: "var(--texte)", fontSize: 14 }} placeholder={placeholder} autoComplete="off"
        onChange={(e) => { onTexte(e.target.value); setOuvert(true); }}
        onFocus={() => setOuvert(true)}
        onKeyDown={(e) => {
          if (!res.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActif((i) => Math.min(res.length - 1, i + 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActif((i) => Math.max(0, i - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); choisir(res[Math.max(0, actif)]); }
          else if (e.key === "Escape") setOuvert(false);
        }}
      />
      {err && <span className="erreur petit">{err}</span>}
      {ouvert && res.length > 0 && (
        <div className="suggestions" role="listbox" style={{ fontSize: 14, color: "var(--texte)" }}>
          {res.map((a, i) => (
            <button key={a.label + a.lon} type="button" role="option" aria-selected={i === actif}
              style={i === actif ? { background: "var(--accent-fond)" } : undefined}
              onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(a)}>
              {a.label} <span className="doux petit">· {TYPES[a.type] ?? a.type}</span>
            </button>
          ))}
        </div>
      )}
      {ouvert && !cherche && !err && valeur.trim().length >= 3 && res.length === 0 && !(choisie && choisie.label === valeur) && (
        <span className="doux petit">Aucune adresse trouvée en Occitanie.</span>
      )}
    </div>
  );
}
