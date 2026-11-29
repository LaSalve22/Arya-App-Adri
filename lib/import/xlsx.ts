// Lecture minimale d'un classeur .xlsx (zip + XML), sans dépendance : valeurs des cellules par feuille.
// Les cellules à formule donnent leur dernière valeur calculée, enregistrée par Excel ou LibreOffice.

export type Valeur = number | string | boolean | null;
export type Feuille = Record<string, Valeur>;
export type Classeur = Record<string, Feuille>;

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

async function inflerBrut(donnees: Uint8Array): Promise<Uint8Array> {
  const flux = new Blob([donnees as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}

/** Fichiers d'une archive zip (seulement ceux demandés par `garder`). */
export async function lireZip(b: Uint8Array, garder: (nom: string) => boolean = () => true): Promise<Map<string, string>> {
  let fin = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx).");
  const n = u16(b, fin + 10);
  let p = u32(b, fin + 16);
  const sortie = new Map<string, string>();
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const methode = u16(b, p + 10);
    const taille = u32(b, p + 20);
    const lNom = u16(b, p + 28), lExtra = u16(b, p + 30), lCom = u16(b, p + 32);
    const local = u32(b, p + 42);
    const nom = dec.decode(b.subarray(p + 46, p + 46 + lNom));
    p += 46 + lNom + lExtra + lCom;
    if (!garder(nom)) continue;
    const debut = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const brut = b.subarray(debut, debut + taille);
    const contenu = methode === 0 ? brut : methode === 8 ? await inflerBrut(brut) : null;
    if (contenu) sortie.set(nom, dec.decode(contenu));
  }
  return sortie;
}

const entites = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
const attr = (balise: string, nom: string) => balise.match(new RegExp(`\\b${nom}="([^"]*)"`))?.[1];
const textes = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => entites(m[1])).join("");

/** Valeurs de toutes les feuilles, indexées par nom de feuille puis adresse (« D6 »). */
export async function lireClasseur(octets: ArrayBuffer | Uint8Array): Promise<Classeur> {
  const b = octets instanceof Uint8Array ? octets : new Uint8Array(octets);
  const f = await lireZip(b, (n) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(n));
  const classeur = f.get("xl/workbook.xml");
  if (!classeur) throw new Error("Ce fichier n'est pas un classeur Excel (.xlsx).");
  const partages = [...(f.get("xl/sharedStrings.xml") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textes(m[1]));
  const liens = new Map([...(f.get("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], "Id"), attr(m[0], "Target")]));
  const res: Classeur = {};
  for (const m of classeur.matchAll(/<sheet\b[^>]*>/g)) {
    const nom = entites(attr(m[0], "name") ?? "");
    const cible = liens.get(attr(m[0], "r:id"));
    const xml = cible && f.get(`xl/${cible.replace(/^\/?xl\//, "").replace(/^\//, "")}`);
    if (!xml) continue;
    const feuille: Feuille = {};
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const adr = attr(c[1], "r");
      if (!adr || !c[2]) continue;
      const t = attr(c[1], "t");
      const v = c[2].match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let val: Valeur = null;
      if (t === "s") val = v != null ? partages[+v] ?? null : null;
      else if (t === "inlineStr") val = textes(c[2]);
      else if (t === "str" || t === "e") val = v != null ? entites(v) : null;
      else if (t === "b") val = v === "1";
      else if (v != null) val = Number(v);
      if (val !== null && val !== "") feuille[adr] = val;
    }
    res[nom] = feuille;
  }
  return res;
}
