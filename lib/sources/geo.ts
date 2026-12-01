// Géocodage (Base Adresse Nationale via la Géoplateforme) et communes d'Occitanie (geo.api.gouv.fr).
import { getJSON } from "./http";
import { estEnOccitanie } from "./occitanie";

export interface Adresse {
  label: string;
  lon: number;
  lat: number;
  codeInsee: string;
  codePostal: string;
  commune: string;
  type: string; // housenumber, street, municipality…
  score: number;
}

interface FeatureBAN {
  geometry: { coordinates: [number, number] };
  properties: { label: string; citycode: string; postcode: string; city: string; type: string; score: number };
}

export async function geocoder(q: string, limite = 6): Promise<Adresse[]> {
  if (q.trim().length < 3) return [];
  // On demande large puis on ne garde que les adresses d'Occitanie.
  const url = `https://data.geopf.fr/geocodage/search?q=${encodeURIComponent(q)}&limit=${Math.max(15, limite * 3)}`;
  const d = await getJSON<{ features: FeatureBAN[] }>(url, "Base Adresse Nationale", 86400_000);
  return d.features
    .map((f) => ({
      label: f.properties.label,
      lon: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      codeInsee: f.properties.citycode,
      codePostal: f.properties.postcode,
      commune: f.properties.city,
      type: f.properties.type,
      score: f.properties.score,
    }))
    .filter((a) => estEnOccitanie(a.codeInsee))
    .slice(0, limite);
}

export interface Commune {
  nom: string;
  code: string;
  codeDepartement: string;
  codesPostaux: string[];
  population?: number;
  centre?: { lon: number; lat: number };
}

export async function communesOccitanie(): Promise<Commune[]> {
  const url = "https://geo.api.gouv.fr/communes?codeRegion=76&fields=nom,code,codesPostaux,codeDepartement,population,centre&format=json";
  const d = await getJSON<(Commune & { centre?: { coordinates: [number, number] } })[]>(url, "geo.api.gouv.fr", 7 * 86400_000);
  return d.map((c) => ({
    nom: c.nom,
    code: c.code,
    codeDepartement: c.codeDepartement,
    codesPostaux: c.codesPostaux,
    population: c.population,
    centre: c.centre ? { lon: (c.centre as unknown as { coordinates: number[] }).coordinates[0], lat: (c.centre as unknown as { coordinates: number[] }).coordinates[1] } : undefined,
  }));
}

export interface InfosCommune {
  code: string;
  nom: string;
  population: number | null;
  centre: { lon: number; lat: number } | null;
  epci: { code: string; nom: string } | null;
}

/** Commune avec son centre et son intercommunalité (EPCI). */
export async function infosCommune(code: string): Promise<InfosCommune> {
  type R = { code: string; nom: string; population?: number; centre?: { coordinates: [number, number] }; epci?: { code: string; nom: string } };
  const lire = () => getJSON<R>(`https://geo.api.gouv.fr/communes/${code}?fields=nom,code,population,centre,epci`, "geo.api.gouv.fr", 30 * 86400_000, 15_000);
  const c = await lire().catch(lire);
  return {
    code: c.code, nom: c.nom, population: c.population ?? null,
    centre: c.centre ? { lon: c.centre.coordinates[0], lat: c.centre.coordinates[1] } : null,
    epci: c.epci ? { code: c.epci.code, nom: c.epci.nom } : null,
  };
}

export async function communesEpci(epci: string): Promise<{ code: string; nom: string; population: number | null }[]> {
  type R = { code: string; nom: string; population?: number }[];
  const lire = () => getJSON<R>(`https://geo.api.gouv.fr/epcis/${epci}/communes?fields=nom,code,population`, "geo.api.gouv.fr", 30 * 86400_000, 15_000);
  return (await lire().catch(lire)).map((c) => ({ code: c.code, nom: c.nom, population: c.population ?? null }));
}

/** Pôle du bassin : la commune la plus peuplée de l'EPCI, hors communes étudiées. */
export function poleDuBassin<T extends { code: string; population: number | null }>(communes: T[], sauf: string[]): T | null {
  return communes.filter((c) => !sauf.includes(c.code) && c.population != null).sort((a, b) => b.population! - a.population!)[0] ?? null;
}

/** Distance à vol d'oiseau en km (formule de haversine). */
export function distanceKm(a: { lon: number; lat: number }, b: { lon: number; lat: number }): number {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
