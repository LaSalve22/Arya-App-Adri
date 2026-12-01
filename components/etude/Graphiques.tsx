// Petits graphiques SVG sans bibliothèque, à la charte (noir et blanc, valeurs lisibles).

/** Courbe d'une ou deux séries par année, avec les valeurs aux extrémités. */
export function Courbe({ series, format, hauteur = 160 }: {
  series: { nom: string; points: { x: string; y: number }[]; pointille?: boolean }[];
  format: (v: number) => string;
  hauteur?: number;
}) {
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort();
  const ys = series.flatMap((s) => s.points.map((p) => p.y)).filter((y) => y > 0);
  if (xs.length < 2 || !ys.length) return <p className="doux petit">Pas assez de données pour tracer une évolution.</p>;
  const L = 600, H = hauteur, g = 54, d = 16, h = 14, b = 26;
  const min = Math.min(...ys) * 0.95, max = Math.max(...ys) * 1.05;
  const px = (x: string) => g + (xs.indexOf(x) / (xs.length - 1)) * (L - g - d);
  const py = (y: number) => h + (1 - (y - min) / (max - min || 1)) * (H - h - b);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img" aria-label={series.map((s) => s.nom).join(", ")} style={{ maxWidth: "100%", display: "block" }}>
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <line x1={g} x2={L - d} y1={py(v)} y2={py(v)} stroke="var(--trait)" strokeWidth={1} />
          <text x={g - 6} y={py(v) + 4} textAnchor="end" fontSize={11} fill="var(--doux)">{format(v)}</text>
        </g>
      ))}
      {xs.map((x) => <text key={x} x={px(x)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--doux)">{x}</text>)}
      {series.map((s) => {
        const pts = s.points.filter((p) => p.y > 0);
        return (
          <g key={s.nom}>
            <polyline points={pts.map((p) => `${px(p.x)},${py(p.y)}`).join(" ")} fill="none" stroke="var(--texte)" strokeWidth={2} strokeDasharray={s.pointille ? "5 4" : undefined} />
            {pts.map((p) => <circle key={p.x} cx={px(p.x)} cy={py(p.y)} r={3} fill="var(--texte)" />)}
            {pts.length > 0 && <text x={px(pts[pts.length - 1].x) - 4} y={py(pts[pts.length - 1].y) - 8} textAnchor="end" fontSize={11} fill="var(--texte)">{s.nom} {format(pts[pts.length - 1].y)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** Barres horizontales étiquetées (répartitions, comparaisons). */
export function Barres({ lignes, format }: { lignes: { libelle: string; valeur: number; note?: string; couleur?: string }[]; format: (v: number) => string }) {
  const max = Math.max(...lignes.map((l) => l.valeur), 0);
  if (!max) return <p className="doux petit">Aucune donnée.</p>;
  return (
    <div className="barres">
      {lignes.map((l) => (
        <div key={l.libelle} className="barre-ligne">
          <span className="barre-libelle">{l.libelle}</span>
          <span className="barre-piste"><span className="barre" style={{ width: `${(l.valeur / max) * 100}%`, ...(l.couleur ? { background: l.couleur } : {}) }} /></span>
          <span className="barre-valeur">{format(l.valeur)}{l.note ? <span className="doux"> {l.note}</span> : null}</span>
        </div>
      ))}
    </div>
  );
}
