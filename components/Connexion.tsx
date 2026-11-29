"use client";
// Écran de connexion (e-mail et mot de passe), mot de passe oublié et choix d'un nouveau mot de passe.
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Monogramme } from "./Logo";

const message = (m: string) =>
  /invalid login credentials/i.test(m) ? "E-mail ou mot de passe incorrect."
  : /email not confirmed/i.test(m) ? "Ce compte n'est pas encore confirmé dans Supabase."
  : /rate limit/i.test(m) ? "Trop de tentatives : réessaie dans quelques minutes."
  : /failed to fetch|network/i.test(m) ? "Serveur injoignable : vérifie ta connexion internet."
  : m;

export default function Connexion() {
  const [email, setEmail] = useState("");
  const [mdp, setMdp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [charge, setCharge] = useState(false);

  async function connecter(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setInfo(null); setCharge(true);
    const { error } = await supabase()!.auth.signInWithPassword({ email: email.trim(), password: mdp });
    setCharge(false);
    if (error) setErr(message(error.message));
  }

  async function oublie() {
    setErr(null); setInfo(null);
    if (!email.trim()) return setErr("Saisis d'abord ton e-mail.");
    const { error } = await supabase()!.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    if (error) setErr(message(error.message));
    else setInfo("Si ce compte existe, un e-mail de réinitialisation vient d'être envoyé.");
  }

  return (
    <form className="carte pile connexion" onSubmit={connecter}>
      <div className="ligne" style={{ justifyContent: "center", gap: 12 }}>
        <Monogramme largeur={44} />
        <span className="marque-connexion">MADRIMMO</span>
      </div>
      <p className="doux petit" style={{ textAlign: "center" }}>Espace réservé · connecte-toi pour continuer</p>
      <label className="champ">E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="champ">Mot de passe<input type="password" autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required /></label>
      {err && <p className="erreur">{err}</p>}
      {info && <p className="doux petit">{info}</p>}
      <button type="submit" className="btn principal" disabled={charge}>{charge ? "Connexion…" : "Se connecter"}</button>
      <button type="button" className="lien petit" onClick={oublie}>Mot de passe oublié</button>
    </form>
  );
}

export function NouveauMotDePasse({ fini }: { fini: () => void }) {
  const [mdp, setMdp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  async function valider(e: React.FormEvent) {
    e.preventDefault();
    if (mdp.length < 8) return setErr("8 caractères minimum.");
    const { error } = await supabase()!.auth.updateUser({ password: mdp });
    if (error) setErr(message(error.message));
    else fini();
  }
  return (
    <form className="carte pile connexion" onSubmit={valider}>
      <h2>Nouveau mot de passe</h2>
      <label className="champ">Mot de passe<input type="password" autoComplete="new-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required /></label>
      {err && <p className="erreur">{err}</p>}
      <button type="submit" className="btn principal">Enregistrer</button>
    </form>
  );
}
