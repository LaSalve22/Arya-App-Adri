// Affiche un texte de synthèse simple : titres « ## », listes « - », paragraphes, gras « **…** ».
import { Fragment } from "react";

function enGras(t: string) {
  return t.split(/(\*\*[^*]+\*\*)/g).map((x, i) => (x.startsWith("**") && x.endsWith("**") ? <strong key={i}>{x.slice(2, -2)}</strong> : <Fragment key={i}>{x}</Fragment>));
}

/** Découpe le texte en blocs : titre, liste ou paragraphe. */
export function blocsSynthese(texte: string): ({ t: "titre"; v: string } | { t: "liste"; v: string[] } | { t: "para"; v: string })[] {
  const out: ({ t: "titre"; v: string } | { t: "liste"; v: string[] } | { t: "para"; v: string })[] = [];
  for (const brut of texte.split(/\r?\n/)) {
    const l = brut.trim();
    if (!l) continue;
    if (/^#{1,4}\s/.test(l)) out.push({ t: "titre", v: l.replace(/^#+\s*/, "") });
    else if (/^[-*•]\s/.test(l)) {
      const d = out[out.length - 1];
      const item = l.replace(/^[-*•]\s*/, "");
      if (d?.t === "liste") d.v.push(item); else out.push({ t: "liste", v: [item] });
    } else out.push({ t: "para", v: l });
  }
  return out;
}

export default function TexteSynthese({ texte }: { texte: string }) {
  return (
    <div className="pile" style={{ gap: 6 }}>
      {blocsSynthese(texte).map((b, i) =>
        b.t === "titre" ? <h3 key={i}>{b.v}</h3>
        : b.t === "liste" ? <ul key={i}>{b.v.map((x, k) => <li key={k}>{enGras(x)}</li>)}</ul>
        : <p key={i}>{enGras(b.v)}</p>,
      )}
    </div>
  );
}
