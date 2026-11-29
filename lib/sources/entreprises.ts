// Annuaire des entreprises (API Recherche d'entreprises, ouverte) : sociétés actives d'un code NAF dans une commune.
// Seules les données de la société sont gardées (nom, SIREN, création, adresse) : pas les dirigeants.
import { getJSON } from "./http";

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
}

interface Resultat {
  siren: string;
  nom_complet: string;
  date_creation?: string | null;
  categorie_entreprise?: string | null;
  tranche_effectif_salarie?: string | null;
  siege?: { adresse?: string; commune?: string };
  matching_etablissements?: { adresse?: string; commune?: string; activite_principale?: string }[];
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
