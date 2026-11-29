"use client";
// Session de l'utilisateur connecté (Supabase) et garde : sans session, l'écran de connexion remplace la page.
// Sans Supabase configuré, rien ne change : l'appli s'ouvre directement, comme avant.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseActif } from "@/lib/supabase";
import Connexion, { NouveauMotDePasse } from "./Connexion";

interface Membre { email: string; nom: string }
interface EtatSession { actif: boolean; session: Session | null; membre: Membre | null; deconnecter: () => Promise<void>; rafraichir: () => void }

const Contexte = createContext<EtatSession>({ actif: false, session: null, membre: null, deconnecter: async () => {}, rafraichir: () => {} });
export const useSession = () => useContext(Contexte);

export function Garde({ children }: { children: React.ReactNode }) {
  const [pret, setPret] = useState(!supabaseActif);
  const [session, setSession] = useState<Session | null>(null);
  const [membre, setMembre] = useState<Membre | null | "refuse">(null);
  const [erreurMembre, setErreurMembre] = useState<string | null>(null);
  const [recuperation, setRecuperation] = useState(false);
  const [version, setVersion] = useState(0);
  const rafraichir = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    sb.auth.getSession().then(({ data }) => { setSession(data.session); setPret(true); });
    const { data } = sb.auth.onAuthStateChange((evenement, s) => {
      setSession(s);
      if (evenement === "PASSWORD_RECOVERY") setRecuperation(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Le membre (prénom) : la table « membres » n'est lisible que par les e-mails autorisés.
  useEffect(() => {
    const sb = supabase();
    if (!sb || !session) { setMembre(null); return; }
    // ilike : comparaison sans tenir compte des majuscules ; une erreur de lecture est affichée telle quelle.
    sb.from("membres").select("email, nom").ilike("email", session.user.email ?? "").maybeSingle()
      .then(({ data, error }) => {
        setErreurMembre(error ? error.message : null);
        setMembre(data ? (data as Membre) : "refuse");
      });
  }, [session, version]);

  const deconnecter = async () => { await supabase()?.auth.signOut(); setSession(null); };
  const valeur: EtatSession = { actif: supabaseActif, session, membre: membre && membre !== "refuse" ? membre : null, deconnecter, rafraichir };

  if (!supabaseActif) return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
  if (!pret) return <p className="chargement">Chargement…</p>;
  if (recuperation && session) return <NouveauMotDePasse fini={() => setRecuperation(false)} />;
  if (!session) return <Connexion />;
  if (membre === "refuse") {
    return (
      <div className="carte pile" style={{ maxWidth: 460, margin: "40px auto" }}>
        <h2>Compte non autorisé</h2>
        <p>{session.user.email} n'a pas accès à MADRIMMO. Seuls les comptes d'Adrien et de Maëva sont autorisés.</p>
        {erreurMembre
          ? <p className="erreur petit">Lecture de la table « membres » impossible : {erreurMembre}</p>
          : <p className="doux petit">Cet e-mail ne figure pas dans la table « membres » de Supabase.</p>}
        <div><button className="btn" onClick={deconnecter}>Se déconnecter</button></div>
      </div>
    );
  }
  if (membre === null) return <p className="chargement">Chargement…</p>;
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

/** Droite de l'en-tête : prénom du membre connecté et déconnexion, sinon la mention de couverture. */
export function EnteteDroite() {
  const { actif, membre, deconnecter } = useSession();
  if (!actif || !membre) return <span className="zone">Occitanie · données publiques en direct</span>;
  return (
    <span className="zone compte">
      <Link href="/profil" title="Mon profil">{membre.nom || "Mon profil"}</Link>
      <button type="button" className="lien" onClick={deconnecter}>Déconnexion</button>
    </span>
  );
}
