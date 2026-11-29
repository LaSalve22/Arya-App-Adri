// Périmètre d'une étude de marché : une ou plusieurs communes d'Occitanie, éventuellement un quartier dessiné.

export interface CommuneEtude { code: string; nom: string; population?: number }

export interface Perimetre {
  communes: CommuneEtude[];
  /** Quartier dessiné : anneau [lon, lat] (au moins 3 sommets). Les ventes DVF y sont filtrées. */
  polygone?: [number, number][] | null;
}

/** Point dans un polygone (lancer de rayon). */
export function dansPolygone(lon: number, lat: number, poly: [number, number][]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

export const polygoneValide = (p: Perimetre["polygone"]): p is [number, number][] => Array.isArray(p) && p.length >= 3;

/** Centre (moyenne des sommets) d'un polygone : sert aux risques et au PLU du quartier. */
export function centre(poly: [number, number][]): { lon: number; lat: number } {
  const n = poly.length;
  return { lon: poly.reduce((s, p) => s + p[0], 0) / n, lat: poly.reduce((s, p) => s + p[1], 0) / n };
}

/** Surface approximative d'un polygone en km² (projection locale), pour l'afficher. */
export function surfaceKm2(poly: [number, number][]): number {
  const lat0 = (poly.reduce((s, p) => s + p[1], 0) / poly.length) * (Math.PI / 180);
  const kx = 111.32 * Math.cos(lat0), ky = 110.57;
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] * kx + poly[i][0] * kx) * (poly[j][1] * ky - poly[i][1] * ky);
  return Math.abs(a / 2);
}

export function titrePerimetre(p: Perimetre): string {
  const noms = p.communes.map((c) => c.nom);
  const base = noms.length <= 3 ? noms.join(", ") : `${noms.slice(0, 2).join(", ")} et ${noms.length - 2} autres communes`;
  return polygoneValide(p.polygone) ? `Quartier dessiné · ${base}` : base;
}
