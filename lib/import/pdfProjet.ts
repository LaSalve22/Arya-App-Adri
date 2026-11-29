// Données du projet glissées dans les métadonnées (mots-clés) du PDF d'analyse, pour pouvoir le réimporter
// et retravailler le projet. Format : « MADRIMMO-PROJET-1: » + JSON compressé (gzip) en base64url.
import type { Projet } from "../projets";

export const MARQUEUR_PDF = "MADRIMMO-PROJET-1:";
export type DonneesPdf = Omit<Projet, "id" | "creeLe" | "majLe">;

async function transformer(octets: Uint8Array, flux: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const s = new Blob([octets as BlobPart]).stream().pipeThrough(flux);
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function versBase64url(b: Uint8Array) {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function depuisBase64url(t: string) {
  const s = atob(t.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function encoderPourPdf(d: DonneesPdf): Promise<string> {
  const gz = await transformer(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream("gzip"));
  return MARQUEUR_PDF + versBase64url(gz);
}

/** Données du projet d'un PDF MADRIMMO, ou null si le PDF n'en contient pas (PDF ancien ou d'une autre source). */
export async function extraireDuPdf(octets: ArrayBuffer | Uint8Array): Promise<DonneesPdf | null> {
  const b = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  const texte = new TextDecoder("latin1").decode(b);
  const i = texte.indexOf(MARQUEUR_PDF);
  if (i < 0) return null;
  const code = texte.slice(i + MARQUEUR_PDF.length).match(/^[A-Za-z0-9_-]+/)?.[0];
  if (!code) return null;
  try {
    const json = new TextDecoder().decode(await transformer(depuisBase64url(code), new DecompressionStream("gzip")));
    const d = JSON.parse(json) as DonneesPdf;
    return d && typeof d === "object" && d.hypotheses ? d : null;
  } catch {
    return null;
  }
}
