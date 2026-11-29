"use client";
// Profil : prénom et coordonnées, mot de passe, e-mail de connexion, préférences d'analyse et fiche société.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/components/Session";
import {
  enregistrerProfil, enregistrerSociete, lireProfil, lireSociete, SOCIETE_VIDE,
  type FormatPdfPrefere, type Profil, type Societe,
} from "@/lib/depot/profil";

type Retour = { ok?: string; err?: string };
const Message = ({ r }: { r: Retour }) => (r.err ? <p className="erreur">{r.err}</p> : r.ok ? <p className="puce bon">{r.ok}</p> : null);

export default function PageProfil() {
  const { actif, session, rafraichir } = useSession();
  const [profil, setProfil] = useState<Profil | null>(null);
  const [societe, setSociete] = useState<Societe>(SOCIETE_VIDE);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    lireProfil().then(setProfil).catch((e) => setErr(e.message));
    lireSociete().then(setSociete).catch(() => {});
  }, []);

  if (err) return <div className="pile"><h1>Mon profil</h1><p className="erreur">{err}</p></div>;
  if (!profil) return <p className="chargement">Chargement du profil…</p>;

  return (
    <div className="pile">
      <div className="entete">
        <h1>Mon profil</h1>
        {session?.user.email && <span className="doux petit">Connecté avec {session.user.email}</span>}
      </div>
      <div className="grille2">
        <Coordonnees profil={profil} setProfil={setProfil} apres={rafraichir} />
        <PreferencesAnalyse profil={profil} setProfil={setProfil} />
      </div>
      {actif && (
        <div className="grille2">
          <MotDePasse />
          <EmailConnexion actuel={session?.user.email ?? ""} />
        </div>
      )}
      <FicheSociete societe={societe} setSociete={setSociete} />
    </div>
  );
}

function Coordonnees({ profil, setProfil, apres }: { profil: Profil; setProfil: (p: Profil) => void; apres: () => void }) {
  const [r, setR] = useState<Retour>({});
  const [p, setP] = useState(profil);
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (!p.nom.trim()) return setR({ err: "Le prénom est obligatoire." });
    try { await enregistrerProfil(p); setProfil(p); setR({ ok: "Coordonnées enregistrées." }); apres(); } catch (x) { setR({ err: (x as Error).message }); }
  }
  return (
    <form className="carte pile" onSubmit={enregistrer}>
      <h2>Coordonnées</h2>
      <p className="doux petit">Affichées en haut de l'appli et sur la page de garde des PDF envoyés aux banques et vendeurs.</p>
      <label className="champ">Prénom<input value={p.nom} onChange={(e) => setP({ ...p, nom: e.target.value })} autoComplete="given-name" /></label>
      <label className="champ">Téléphone<input type="tel" value={p.telephone} onChange={(e) => setP({ ...p, telephone: e.target.value })} autoComplete="tel" /></label>
      <label className="champ">E-mail de contact<input type="email" value={p.emailContact} onChange={(e) => setP({ ...p, emailContact: e.target.value })} placeholder="Celui donné aux partenaires" autoComplete="email" /></label>
      <Message r={r} />
      <div><button className="btn principal" type="submit">Enregistrer</button></div>
    </form>
  );
}

function PreferencesAnalyse({ profil, setProfil }: { profil: Profil; setProfil: (p: Profil) => void }) {
  const [r, setR] = useState<Retour>({});
  const pr = profil.preferences;
  const [marge, setMarge] = useState(String(((pr.margeCible ?? 0.15) * 100).toLocaleString("fr-FR")));
  const [notaire, setNotaire] = useState(pr.tauxNotaire ?? 0.045);
  const [format, setFormat] = useState<FormatPdfPrefere | "">(pr.formatPdf ?? "");
  const [velo, setVelo] = useState(String(((pr.velociteCible ?? 0.3) * 100).toLocaleString("fr-FR")));
  const nombre = (s: string) => Number(s.replace(",", ".").replace(/\s|%/g, ""));
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const m = nombre(marge), v = nombre(velo);
    if (!(m > 0 && m < 100)) return setR({ err: "Marge cible entre 0 et 100 %." });
    if (!(v > 0 && v < 1000)) return setR({ err: "Vélocité cible : un pourcentage annuel positif, par exemple 30." });
    const p = { ...profil, preferences: { margeCible: m / 100, tauxNotaire: notaire, velociteCible: v / 100, ...(format ? { formatPdf: format } : {}) } };
    try { await enregistrerProfil(p); setProfil(p); setR({ ok: "Préférences enregistrées : elles s'appliquent aux nouvelles analyses." }); } catch (x) { setR({ err: (x as Error).message }); }
  }
  return (
    <form className="carte pile" onSubmit={enregistrer}>
      <h2>Préférences d'analyse</h2>
      <p className="doux petit">Valeurs de départ de chaque nouvelle analyse. Les projets déjà enregistrés ne changent pas.</p>
      <label className="champ">Marge cible (% du CA)<input inputMode="decimal" value={marge} onChange={(e) => setMarge(e.target.value)} /></label>
      <label className="champ">Vélocité cible (% de marge par an)<input inputMode="decimal" value={velo} onChange={(e) => setVelo(e.target.value)} /></label>
      <p className="doux petit">Vélocité = marge / CA × 12 / durée de portage : 15 % en 6 mois font 30 %/an.</p>
      <div className="champ">
        Frais de notaire
        <div className="segments" role="radiogroup" aria-label="Frais de notaire">
          {([[0.045, "4,5 % · prudent"], [0.03, "3 % · minimum"], [0.08, "8 % · droit commun"]] as const).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={notaire === v} className={notaire === v ? "actif" : ""} onClick={() => setNotaire(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="champ">
        Format du PDF par défaut
        <div className="segments" role="radiogroup" aria-label="Format du PDF par défaut">
          {([["", "Selon l'écran"], ["portrait", "Smartphone · portrait"], ["paysage", "PC · paysage"]] as const).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={format === v} className={format === v ? "actif" : ""} onClick={() => setFormat(v)}>{l}</button>
          ))}
        </div>
      </div>
      <Message r={r} />
      <div><button className="btn principal" type="submit">Enregistrer</button></div>
    </form>
  );
}

function MotDePasse() {
  const [mdp, setMdp] = useState("");
  const [conf, setConf] = useState("");
  const [r, setR] = useState<Retour>({});
  async function changer(e: React.FormEvent) {
    e.preventDefault();
    if (mdp.length < 8) return setR({ err: "8 caractères minimum." });
    if (mdp !== conf) return setR({ err: "Les deux mots de passe ne sont pas identiques." });
    const { error } = await supabase()!.auth.updateUser({ password: mdp });
    if (error) setR({ err: /different from the old/i.test(error.message) ? "Choisis un mot de passe différent de l'actuel." : error.message });
    else { setR({ ok: "Mot de passe changé." }); setMdp(""); setConf(""); }
  }
  return (
    <form className="carte pile" onSubmit={changer}>
      <h2>Mot de passe</h2>
      <label className="champ">Nouveau mot de passe<input type="password" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} /></label>
      <label className="champ">Confirmer<input type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} /></label>
      <Message r={r} />
      <div><button className="btn principal" type="submit">Changer le mot de passe</button></div>
    </form>
  );
}

function EmailConnexion({ actuel }: { actuel: string }) {
  const [email, setEmail] = useState("");
  const [r, setR] = useState<Retour>({});
  async function changer(e: React.FormEvent) {
    e.preventDefault();
    const n = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(n)) return setR({ err: "Adresse e-mail invalide." });
    if (n === actuel.toLowerCase()) return setR({ err: "C'est déjà ton adresse de connexion." });
    const { error } = await supabase()!.auth.updateUser({ email: n }, { emailRedirectTo: window.location.origin });
    if (error) setR({ err: error.message });
    else setR({ ok: "Un lien de confirmation a été envoyé aux deux adresses : le changement se fait après validation." });
  }
  return (
    <form className="carte pile" onSubmit={changer}>
      <h2>E-mail de connexion</h2>
      <p className="doux petit">Adresse actuelle : {actuel}. Tes projets et ton accès suivent automatiquement la nouvelle adresse.</p>
      <label className="champ">Nouvelle adresse<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <Message r={r} />
      <div><button className="btn" type="submit">Changer l'e-mail</button></div>
    </form>
  );
}

const CHAMPS_SOCIETE: [keyof Societe, string, string?][] = [
  ["raisonSociale", "Raison sociale", "MADRIMMO"], ["forme", "Forme juridique", "SAS"], ["capital", "Capital", "1 000 €"],
  ["siege", "Siège social"], ["siret", "SIRET"], ["rcs", "RCS"], ["telephone", "Téléphone"], ["email", "E-mail"], ["site", "Site internet"],
];

function FicheSociete({ societe, setSociete }: { societe: Societe; setSociete: (s: Societe) => void }) {
  const [s, setS] = useState(societe);
  const [r, setR] = useState<Retour>({});
  useEffect(() => setS(societe), [societe]);
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    try { await enregistrerSociete(s); setSociete(s); setR({ ok: "Fiche société enregistrée." }); } catch (x) { setR({ err: (x as Error).message }); }
  }
  return (
    <form className="carte pile" onSubmit={enregistrer}>
      <h2>Société</h2>
      <p className="doux petit">Commune aux deux associés. Reprise sur la page de garde des PDF et, plus tard, dans les dossiers banque.</p>
      <div className="grille2">
        {CHAMPS_SOCIETE.map(([k, l, ph]) => (
          <label key={k} className="champ">{l}<input value={s[k]} placeholder={ph} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></label>
        ))}
      </div>
      <Message r={r} />
      <div><button className="btn principal" type="submit">Enregistrer la société</button></div>
    </form>
  );
}
