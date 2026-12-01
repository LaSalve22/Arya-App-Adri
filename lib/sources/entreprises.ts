// Annuaire des entreprises (API Recherche d'entreprises, ouverte) : sociétés actives d'un code NAF dans une commune.
// Seules les données de la société sont gardées (nom, SIREN, création, adresse) : pas les dirigeants.
import { getJSON } from "./http";
import { distanceKm } from "./geo";

import { NAF_ETUDE, type NafEtude } from "../etude/libelles";
export { NAF_ETUDE, type NafEtude };

export interface Entreprise {
  siren: string;
  nom: string;
  naf: NafEtude;
  creation: string | null;
  adresse: string;
  /** Tranche d'effectif INSEE (« NN » : non employeur). */
  effectif: string | null;
  categorie: string | null;
  /** Recherche élargie : commune de l'établissement le plus proche et distance au centre de la commune étudiée. */
  commune?: string;
  distance?: number;
}

interface Resultat {
  siren: string;
  nom_complet: string;
  date_creation?: string | null;
  categorie_entreprise?: string | null;
  tranche_effectif_salarie?: string | null;
  siege?: { adresse?: string; commune?: string };
  matching_etablissements?: { adresse?: string; commune?: string; libelle_commune?: string; activite_principale?: string; latitude?: string; longitude?: string }[];
}
interface Reponse { results: Resultat[]; total_results: number; total_pages: number }

export function lireEntreprises(r: Resultat[], naf: NafEtude, commune: string): Entreprise[] {
  return r.map((x) => {
    const etab = x.matching_etablissements?.find((e) => e.commune === commune) ?? x.matching_etablissements?.[0];
    return {
      siren: x.siren,
      nom: x.nom_complet,
      naf,
      creation: x.date_creation ?? null,
      adresse: etab?.adresse ?? x.siege?.adresse ?? "",
      effectif: x.tranche_effectif_salarie ?? null,
      categorie: x.categorie_entreprise ?? null,
    };
  });
}

/** Sociétés actives ayant un établissement d'activité `naf` dans la commune (2 pages de 25 au plus). */
export async function entreprisesCommune(code: string, naf: NafEtude): Promise<{ total: number; liste: Entreprise[] }> {
  const url = (p: number) =>
    `https://recherche-entreprises.api.gouv.fr/search?activite_principale=${naf}&code_commune=${code}&etat_administratif=A&per_page=25&page=${p}`;
  const lire = (p: number) => getJSON<Reponse>(url(p), "Annuaire des entreprises", 7 * 86400_000, 20_000);
  const p1 = await lire(1).catch(() => lire(1)); // une nouvelle tentative en cas de coupure réseau
  const p2 = p1.total_pages > 1 ? await lire(2).catch(() => null) : null;
  return { total: p1.total_results, liste: lireEntreprises([...p1.results, ...(p2?.results ?? [])], naf, code) };
}

export const RAYON_CONCURRENCE_KM = 20;

export interface ConcurrenceBassin {
  /** « rayon » : sociétés dans un rayon autour du centre ; « epci » : repli sur l'intercommunalité. */
  portee: "rayon" | "epci";
  rayon: number | null;
  epci: string | null;
  parNaf: Record<NafEtude, { total: number; liste: Entreprise[] }>;
}

/** Établissement le plus proche du centre, avec sa distance. */
export function lireEntreprisesProches(r: Resultat[], naf: NafEtude, centre: { lon: number; lat: number }): Entreprise[] {
  return r
    .map((x) => {
      const etabs = (x.matching_etablissements ?? []).map((e) => ({
        e, d: e.latitude && e.longitude ? distanceKm(centre, { lat: Number(e.latitude), lon: Number(e.longitude) }) : null,
      }));
      const p = etabs.filter((y) => y.d != null).sort((a, b) => a.d! - b.d!)[0] ?? etabs[0];
      return {
        ...lireEntreprises([x], naf, "")[0],
        adresse: p?.e.adresse ?? x.siege?.adresse ?? "",
        commune: p?.e.libelle_commune,
        distance: p?.d ?? undefined,
      };
    })
    .sort((a, b) => (a.distance ?? 999) - (b.distance ?? 999));
}

const premierePage = (url: string) => {
  const lire = () => getJSON<Reponse>(url, "Annuaire des entreprises", 7 * 86400_000, 20_000);
  return lire().catch(lire);
};

/** Sociétés actives d'un code NAF dans un rayon autour d'un point (25 plus proches), sinon dans l'EPCI. */
export async function concurrenceBassin(centre: { lon: number; lat: number } | null, epci: string | null, rayon = RAYON_CONCURRENCE_KM): Promise<ConcurrenceBassin> {
  const nafs = Object.keys(NAF_ETUDE) as NafEtude[];
  if (centre) {
    try {
      const r = await Promise.all(nafs.map(async (n) => {
        const p = await premierePage(`https://recherche-entreprises.api.gouv.fr/near_point?lat=${centre.lat}&long=${centre.lon}&radius=${rayon}&activite_principale=${n}&per_page=25`);
        return [n, { total: p.total_results, liste: lireEntreprisesProches(p.results, n, centre) }] as const;
      }));
      return { portee: "rayon", rayon, epci, parNaf: Object.fromEntries(r) as ConcurrenceBassin["parNaf"] };
    } catch (e) {
      if (!epci) throw e;
    }
  }
  if (!epci) throw new Error("ni centre ni EPCI pour élargir la recherche");
  const r = await Promise.all(nafs.map(async (n) => {
    const p = await premierePage(`https://recherche-entreprises.api.gouv.fr/search?activite_principale=${n}&epci=${epci}&etat_administratif=A&per_page=25`);
    return [n, { total: p.total_results, liste: centre ? lireEntreprisesProches(p.results, n, centre) : lireEntreprises(p.results, n, "") }] as const;
  }));
  return { portee: "epci", rayon: null, epci, parNaf: Object.fromEntries(r) as ConcurrenceBassin["parNaf"] };
}
