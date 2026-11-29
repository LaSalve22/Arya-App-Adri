// Lien d'ouverture d'une étude : communes dans l'adresse, synthèse de Claude et quartier dans l'ancre (#e=…),
// jamais envoyés au serveur. Encodage base64url d'un JSON UTF-8, lisible côté navigateur comme côté serveur.

export interface ContenuLien { synthese?: string; polygone?: [number, number][] }

export function encoderLien(c: ContenuLien): string {
  const octets = new TextEncoder().encode(JSON.stringify(c));
  let s = "";
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decoderLien(code: string): ContenuLien | null {
  try {
    const s = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(s, (x) => x.charCodeAt(0)))) as ContenuLien;
    if (!c || typeof c !== "object") return null;
    const synthese = typeof c.synthese === "string" ? c.synthese.slice(0, 20000) : undefined;
    const polygone = Array.isArray(c.polygone) && c.polygone.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) ? c.polygone.slice(0, 200) : undefined;
    return { synthese, polygone };
  } catch {
    return null;
  }
}

/** Adresse de l'étude dans l'appli : /marche/etude?communes=11262,11069#e=… */
export function lienEtude(origine: string, communes: string[], c: ContenuLien = {}): string {
  const ancre = c.synthese || c.polygone?.length ? `#e=${encoderLien(c)}` : "";
  return `${origine.replace(/\/$/, "")}/marche/etude?communes=${communes.join(",")}${ancre}`;
}
