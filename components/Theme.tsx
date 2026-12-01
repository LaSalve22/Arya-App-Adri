"use client";
// Thème clair / sombre : automatique (réglage de l'appareil) par défaut, ou forcé avec le bouton soleil / lune.
import { useEffect, useState } from "react";

type Choix = "auto" | "light" | "dark";
const CLE = "madrimmo.theme";

/** Script exécuté avant l'affichage (dans <head>) : applique le thème mémorisé, sans flash. */
export const SCRIPT_THEME = `try{var t=localStorage.getItem("${CLE}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

function appliquer(c: Choix) {
  if (c === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", c);
  try { if (c === "auto") localStorage.removeItem(CLE); else localStorage.setItem(CLE, c); } catch { /* navigation privée */ }
}

const LIBELLES: Record<Choix, string> = { auto: "Thème automatique (selon l'appareil)", light: "Thème clair", dark: "Thème sombre" };

export default function BoutonTheme() {
  const [choix, setChoix] = useState<Choix>("auto");
  useEffect(() => {
    // Réapplique le choix après l'affichage : si React a dû recréer la page, l'attribut posé par le script est perdu.
    try { const t = localStorage.getItem(CLE); if (t === "light" || t === "dark") { setChoix(t); document.documentElement.setAttribute("data-theme", t); } } catch { /* rien */ }
  }, []);
  const suivant: Record<Choix, Choix> = { auto: "light", light: "dark", dark: "auto" };
  return (
    <button type="button" className="theme" title={`${LIBELLES[choix]} : cliquer pour changer`} aria-label={LIBELLES[choix]}
      onClick={() => { const c = suivant[choix]; setChoix(c); appliquer(c); }}>
      {choix === "light" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></svg>
      ) : choix === "dark" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" stroke="none" /></svg>
      )}
    </button>
  );
}
