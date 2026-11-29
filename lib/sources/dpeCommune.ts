// ADEME : DPE des logements existants d'une commune (étiquettes, types de bâtiment, périodes de construction).
import { getJSON } from "./http";

const BASE = "https://data.ademe.fr/data-fair/api/v1/datasets/dpe03existant/values_agg";
const TTL = 7 * 86400_000;
interface Agg { total: number; aggs: { value: string; total: number; metric?: number }[] }

export interface ParcDPE {
  total: number;
  etiquettes: Record<string, number>;
  /** Part de passoires (F et G) par type de logement. */
  passoires: { tous: number; appartement: number | null; maison: number | null };
  types: { type: string; nb: number; surfaceMoyenne: number | null }[];
  periodes: { periode: string; nb: number }[];
}

const agg = (champ: string, qs: string, extra = "") =>
  getJSON<Agg>(`${BASE}?field=${champ}&qs=${encodeURIComponent(qs)}&agg_size=20${extra}`, "ADEME DPE", TTL, 25_000);

export function partPassoires(e: Record<string, number>): number {
  const t = Object.values(e).reduce((s, n) => s + n, 0);
  return t ? ((e.F ?? 0) + (e.G ?? 0)) / t : 0;
}
const enDico = (a: Agg) => Object.fromEntries(a.aggs.map((x) => [x.value, x.total]));

export async function parcDPE(code: string): Promise<ParcDPE> {
  const q = `code_insee_ban:${code}`;
  const [etiq, types, periodes, app, mai] = await Promise.all([
    agg("etiquette_dpe", q),
    agg("type_batiment", q, "&metric=avg&metric_field=surface_habitable_logement"),
    agg("periode_construction", q),
    agg("etiquette_dpe", `${q} AND type_batiment:appartement`),
    agg("etiquette_dpe", `${q} AND type_batiment:maison`),
  ]);
  const ordre = ["avant 1948", "1948-1974", "1975-1977", "1978-1982", "1983-1988", "1989-2000", "2001-2005", "2006-2012", "2013-2021", "après 2021"];
  return {
    total: etiq.total,
    etiquettes: enDico(etiq),
    passoires: {
      tous: partPassoires(enDico(etiq)),
      appartement: app.total ? partPassoires(enDico(app)) : null,
      maison: mai.total ? partPassoires(enDico(mai)) : null,
    },
    types: types.aggs.map((x) => ({ type: x.value, nb: x.total, surfaceMoyenne: x.metric ?? null })),
    periodes: periodes.aggs.map((x) => ({ periode: x.value, nb: x.total })).sort((a, b) => ordre.indexOf(a.periode) - ordre.indexOf(b.periode)),
  };
}
