// Étude de marché d'un secteur : POST { communes: [{ code, nom }], polygone? } → données et indicateurs.
import { construireEtude } from "@/lib/etude/construire";
import type { Perimetre } from "@/lib/etude/perimetre";
import { erreur, ok, tenter } from "@/lib/api/reponse";

// Plusieurs sources publiques par commune : on laisse le temps de les interroger.
export const maxDuration = 60;

export async function POST(req: Request) {
  const p = (await req.json().catch(() => null)) as Perimetre | null;
  if (!p || !Array.isArray(p.communes) || !p.communes.length) return erreur("Choisis au moins une commune.", 400);
  if (p.communes.length > 8) return erreur("8 communes au maximum par étude.", 400);
  if (p.polygone && (!Array.isArray(p.polygone) || p.polygone.length > 200 || p.polygone.some((x) => !Array.isArray(x) || x.length !== 2 || !x.every(Number.isFinite))))
    return erreur("Quartier dessiné invalide.", 400);
  const communes = p.communes.map((c) => ({ code: String(c.code).slice(0, 5), nom: String(c.nom ?? c.code).slice(0, 80), population: Number(c.population) || undefined }));
  const r = await tenter(() => construireEtude({ communes, polygone: p.polygone ?? null }));
  return r.ok ? ok(r.data) : erreur(r.erreur, 502);
}
