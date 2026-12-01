// Charte des PDF : touche chrome (filet en dégradé argent) et couleurs de niveau, du rouge au vert en passant par l'orange.
import { Defs, LinearGradient, Rect, Stop, Svg } from "@react-pdf/renderer";

export const VERT = "#2f8a5b";
export const ORANGE = "#c47f1c";
export const ROUGE = "#c0453a";
export const ARGENT = "#a8abb0";
export const FOND_DOUX = "#f6f5f2";

/** Même règle que l'appli (classeMarge) : cible atteinte = vert, au-dessus des deux tiers = orange, en dessous = rouge. */
export function couleurNiveau(valeur: number | null | undefined, cible: number): string | undefined {
  if (valeur == null || !Number.isFinite(valeur)) return undefined;
  return valeur >= cible ? VERT : valeur >= cible * 0.66 ? ORANGE : ROUGE;
}
/** Signe d'une évolution : hausse en vert, baisse en rouge, stable (±1 %) sans couleur. */
export const couleurSigne = (v: number | null | undefined) => (v == null || Math.abs(v) < 0.01 ? undefined : v > 0 ? VERT : ROUGE);
export const couleurClasse = (c: "bon" | "moyen" | "mauvais") => (c === "bon" ? VERT : c === "moyen" ? ORANGE : ROUGE);

/** Couleurs officielles des étiquettes DPE. */
export const COULEURS_DPE: Record<string, string> = { A: "#009c6d", B: "#52b153", C: "#78bd76", D: "#e0d30f", E: "#f0b40f", F: "#eb8235", G: "#d7221f" };

let n = 0;
/** Filet chrome : dégradé argent sur toute la largeur. */
export function FiletChrome({ hauteur = 1.6 }: { hauteur?: number }) {
  const id = `chrome${n++}`;
  return (
    <Svg viewBox="0 0 100 2" preserveAspectRatio="none" style={{ width: "100%", height: hauteur }}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#7f8287" />
          <Stop offset="0.3" stopColor="#d5d7da" />
          <Stop offset="0.5" stopColor="#f6f6f7" />
          <Stop offset="0.72" stopColor="#9fa2a6" />
          <Stop offset="1" stopColor="#5c5f63" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="2" fill={`url(#${id})`} />
    </Svg>
  );
}
