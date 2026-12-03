"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Bilan from "@/components/Bilan";
import ComparatifRP from "@/components/ComparatifRP";
import Recherche from "@/components/recherche/Recherche";
import Nature from "@/components/onglets/Nature";
import Marche from "@/components/onglets/Marche";
import Similaires from "@/components/onglets/Similaires";
import Profil from "@/components/onglets/Profil";
import Dossier from "@/components/projets/Dossier";
import Financement from "@/components/onglets/Financement";
import FraisFinanciers from "@/components/onglets/FraisFinanciers";
import { CoutsTechniquesOnglet, FraisVenteOnglet } from "@/components/onglets/Couts";
import Recap from "@/components/onglets/Recap";
import Travaux, { appliquerPlan } from "@/components/onglets/Travaux";
import { completerPlan, decoderPlan } from "@/lib/travaux/lien";
import { Bandeau, BandeauRP } from "@/components/onglets/ui";
import AchatRP from "@/components/onglets/AchatRP";
import RecapRP from "@/components/onglets/RecapRP";
import { LIBELLES_ONGLETS, LIBELLES_PARCOURS, avecBandeau, ongletValide, ongletsDuParcours, type Onglet } from "@/lib/parcours";
import type { Comps, Fiche, PropsOnglet } from "@/components/onglets/types";
import { etatParDefaut, synchroniserPourcentages, type EtatAnalyse } from "@/lib/etat";
import { analyser } from "@/lib/analyse";
import { profilParDefaut } from "@/lib/bilan/profil";
import { completerOptionsRP } from "@/lib/bilan/residence";
import type { Lot } from "@/lib/bilan/types";
import { estimerLot, natureParDefaut } from "@/lib/dvfLots";
import { nouvelId } from "@/lib/projets";
import { ConflitProjet, depotPartage, enregistrerSuivi, lireSuivi } from "@/lib/depot/projets";
import { suivreProjet, type ProjetSuivi } from "@/lib/depot/conversion";
import { libelleEtape, type TypeProjet } from "@/lib/pipeline";
import { dateFr } from "@/lib/format";
import { preferencesCourantes } from "@/lib/depot/profil";


export default function Page() {
  return (
    <Suspense fallback={<p className="chargement">Chargement…</p>}>
      <Analyse />
    </Suspense>
  );
}

function Analyse() {
  const sp = useSearchParams();
  const router = useRouter();
  const cle = sp.toString();
  const projetId = sp.get("projet");
  const [onglet, setOnglet] = useState<Onglet>("bien");
  const [projet, setProjet] = useState<ProjetSuivi | null>(null);
  // Parcours : celui du projet enregistré, sinon celui choisi en haut de l'analyse (?parcours=RP pour l'ouvrir directement)
  const [typeNouveau, setTypeNouveau] = useState<TypeProjet>(sp.get("parcours") === "RP" ? "RP" : "MDB");
  const [priveNouveau, setPriveNouveau] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [comps, setComps] = useState<Comps | null>(null);
  const [etat, setEtatBrut] = useState<EtatAnalyse | null>(null);
  // Chaque modification recalcule les coûts saisis en % des travaux.
  // En mode « travaux par lot », les travaux suivent aussi les lots (surface, forfait) modifiés depuis le BP.
  const setEtat = useCallback((e: EtatAnalyse) => setEtatBrut(synchroniserPourcentages(e.travauxPlan.mode === "lots" ? appliquerPlan(e, e.travauxPlan) : e)), []);
  const [message, setMessage] = useState<string | null>(null);

  // Onglet actif dans l'adresse (#financement…), pour pouvoir partager un lien direct.
  useEffect(() => {
    const lire = () => {
      const h = window.location.hash.slice(1) as Onglet;
      if (h in LIBELLES_ONGLETS) setOnglet(h);
    };
    lire();
    window.addEventListener("hashchange", lire);
    return () => window.removeEventListener("hashchange", lire);
  }, []);
  const aller = (o: Onglet) => {
    setOnglet(o);
    history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${o}`);
    window.scrollTo({ top: 0 });
  };

  // Initialisation à partir de l'URL ou d'un projet enregistré
  useEffect(() => {
    setFiche(null);
    setComps(null);
    setErr(null);
    setMessage(null);
    let annule = false;
    (async () => {
    let p: ProjetSuivi | null = null;
    if (projetId) {
      try { p = await lireSuivi(projetId); } catch (e) { setErr((e as Error).message); return; }
      if (annule) return;
      if (!p) { setErr("Projet introuvable (supprimé, ou enregistré sur un autre appareil)."); return; }
    }
    // Nouvelle analyse : marge cible et frais de notaire choisis dans le profil
    const prefs = p ? {} : await preferencesCourantes();
    if (annule) return;
    setProjet(p);
    const base = etatParDefaut();
    if (prefs.margeCible) base.margeCible = prefs.margeCible;
    if (prefs.velociteCible) base.velociteCible = prefs.velociteCible;
    if (prefs.tauxNotaire != null) base.hypotheses.tauxNotaire = prefs.tauxNotaire;
    if (p) {
      setEtat({
        ...base,
        hypotheses: { ...base.hypotheses, ...p.hypotheses, financement: { ...base.hypotheses.financement, ...p.hypotheses.financement } },
        prixAffiche: p.prixAffiche,
        margeCible: p.margeCible,
        historique: p.historique,
        rp: completerOptionsRP(p.rp),
        profil: p.profil ?? profilParDefaut(),
        caracteristiques: p.caracteristiques ?? { ...base.caracteristiques, type: p.typeBien, surface: p.surface },
        coutsTechniques: p.coutsTechniques ?? base.coutsTechniques,
        travauxPlan: completerPlan(p.travauxPlan),
        coutsPct: p.coutsPct,
        velociteCible: p.velociteCible,
        demandePret: p.demandePret,
      });
    } else {
      const h = base.hypotheses;
      const prix = Number(sp.get("prix")) || 0;
      const surface = Number(sp.get("surface")) || null;
      const terrain = Number(sp.get("terrain")) || null;
      h.prixAcquisition = prix;
      if (surface) {
        h.travaux.surfaceCarrez = surface;
        h.travaux.surfaceTotale = terrain || surface;
      }
      h.lots = [{ libelle: "Revente", surface: surface ?? undefined, prixDown: null, prixTop: null, tva: 0 }];
      const initial: EtatAnalyse = {
        ...base,
        hypotheses: h,
        prixAffiche: prix,
        caracteristiques: {
          ...base.caracteristiques,
          type: sp.get("type") ?? "Maison",
          surface,
          terrain,
          pieces: Number(sp.get("pieces")) || null,
          dpe: sp.get("dpe") ?? "",
        },
      };
      // Plan travaux transmis par Claude (connecteur) : reporté directement dans le bilan.
      const plan = sp.get("travaux") ? decoderPlan(sp.get("travaux")!) : null;
      setEtat(plan ? appliquerPlan(initial, plan) : initial);
      if (plan?.mode === "detail") setOnglet("travaux");
    }
    const q = new URLSearchParams();
    for (const k of ["lon", "lat", "idu", "insee", "section", "numero"]) {
      const v = p ? ({ lon: p.lon, lat: p.lat, insee: p.codeInsee } as Record<string, unknown>)[k] : sp.get(k);
      if (v != null && v !== "") q.set(k, String(v));
    }
    if (!q.toString()) return;
    fetch(`/api/bien?${q}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.erreur);
        setFiche(d);
      })
      .catch((e) => setErr(e.message));
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  // Comparables DVF du bien (type et surface des caractéristiques)
  const typeComp = etat ? (etat.caracteristiques.type === "Immeuble" ? "Appartement" : etat.caracteristiques.type) : "Maison";
  const surfaceComp = etat?.caracteristiques.type === "Immeuble" ? null : etat?.caracteristiques.surface ?? null;
  useEffect(() => {
    if (!fiche?.codeInsee) return;
    const q = new URLSearchParams({ insee: fiche.codeInsee, lon: String(fiche.lon), lat: String(fiche.lat), type: typeComp });
    if (surfaceComp && typeComp !== "Terrain") q.set("surface", String(surfaceComp));
    fetch(`/api/dvf/comparables?${q}`)
      .then(async (r) => {
        const d = await r.json();
        if (r.ok) setComps(d);
      })
      .catch(() => {});
  }, [fiche, typeComp, surfaceComp]);

  // Pré-remplissage de la revente dès que le bien est localisé, si rien n'est saisi : chaque lot selon sa nature.
  const bienDVF = useMemo(() => (fiche?.codeInsee ? { lon: fiche.lon, lat: fiche.lat, insee: fiche.codeInsee } : null), [fiche]);
  useEffect(() => {
    if (!etat || projet || !bienDVF) return;
    if (etat.hypotheses.lots.some((l) => l.prixDown != null || l.prixTop != null)) return;
    const nature = natureParDefaut(etat.caracteristiques.type);
    const lots = etat.hypotheses.lots.map((l) => ({ ...l, surface: l.surface || surfaceComp || undefined }));
    Promise.all(lots.map((l) => estimerLot(l, bienDVF, nature))).then((res) => {
      setEtatBrut((cur) => {
        if (!cur || cur.hypotheses.lots.some((l) => l.prixDown != null || l.prixTop != null)) return cur;
        const nouveaux = cur.hypotheses.lots.map((l, k) => (res[k] ? { ...l, ...lots[k], prixDown: res[k]!.prixBas, prixTop: res[k]!.prixHaut } : l));
        return synchroniserPourcentages({ ...cur, hypotheses: { ...cur.hypotheses, lots: nouveaux } });
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bienDVF]);

  const a = useMemo(() => (etat ? analyser(etat) : null), [etat]);
  const sansBien = !projetId && !sp.get("lon") && !sp.get("idu") && !sp.get("section");
  const libelle =
    projet?.adresse ?? sp.get("label") ?? (fiche?.parcelle.ok && fiche.parcelle.data ? `Parcelle ${fiche.parcelle.data.section} ${fiche.parcelle.data.numero}, ${fiche.parcelle.data.commune}` : "Bien");

  async function sauvegarder(forcer = false) {
    if (!etat || !fiche) return;
    const p: ProjetSuivi = suivreProjet({
      id: projet?.id ?? nouvelId(),
      titre: projet?.titre ?? libelle,
      adresse: libelle,
      lon: fiche.lon,
      lat: fiche.lat,
      codeInsee: fiche.codeInsee,
      typeBien: etat.caracteristiques.type,
      surface: etat.caracteristiques.surface,
      prixAffiche: etat.prixAffiche,
      margeCible: etat.margeCible,
      hypotheses: etat.hypotheses,
      historique: etat.historique,
      rp: etat.rp,
      profil: etat.profil,
      caracteristiques: etat.caracteristiques,
      coutsTechniques: etat.coutsTechniques,
      travauxPlan: etat.travauxPlan,
      coutsPct: etat.coutsPct,
      velociteCible: etat.velociteCible,
      demandePret: etat.demandePret,
      creeLe: projet?.creeLe ?? new Date().toISOString(),
      majLe: new Date().toISOString(),
      ...(projet
        ? { type: projet.type, etape: projet.etape, archive: projet.archive, motifArchive: projet.motifArchive, creePar: projet.creePar, prive: projet.prive }
        : priveNouveau ? { prive: true } : {}),
    }, projet?.type ?? typeNouveau, projet?.etape ?? "analyse");
    setEnCours(true); setMessage(null); setErr(null);
    try {
      const r = await enregistrerSuivi(p, { majAttendue: projet?.majLe, forcer });
      setProjet(r);
      setMessage(projet ? "Projet mis à jour." : `Projet ${r.type} enregistré.`);
      if (projetId !== r.id) router.replace(`/bien?projet=${r.id}#${onglet}`);
    } catch (e) {
      if (e instanceof ConflitProjet) {
        const qui = `le ${dateFr(e.majDistante)} à ${new Date(e.majDistante).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
        if (window.confirm(`Ce projet a été modifié par ailleurs ${qui}.\n\nOK : écraser avec ta version.\nAnnuler : garder la version enregistrée (recharge la page pour la voir).`)) { setEnCours(false); return sauvegarder(true); }
        setErr("Enregistrement annulé : recharge la page pour voir la dernière version.");
      } else setErr((e as Error).message);
    } finally { setEnCours(false); }
  }

  const parcours: TypeProjet = projet?.type ?? typeNouveau;
  const onglets = ongletsDuParcours(parcours);
  // Un onglet absent du parcours (lien direct, changement de parcours) ramène à « Nature du bien »
  useEffect(() => { if (!onglets.includes(onglet)) setOnglet(ongletValide(parcours, onglet)); }, [parcours, onglet, onglets]);
  const changerParcours = (p: TypeProjet) => { setTypeNouveau(p); setOnglet(ongletValide(p, onglet)); };

  const props: PropsOnglet | null = etat && a ? { etat, setEtat, a, fiche, comps, libelle } : null;

  return (
    <div className="pile">
      <div className="entete">
        <div>
          <h1>{sansBien ? "Nouvelle analyse" : libelle}</h1>
          <div className="ligne" style={{ marginTop: 8 }}>
            {projet ? (
              <span className="puce">{LIBELLES_PARCOURS[parcours]}</span>
            ) : (
              <div className="parcours" role="radiogroup" aria-label="Parcours d'analyse">
                {(["MDB", "RP"] as TypeProjet[]).map((t) => (
                  <button key={t} type="button" role="radio" aria-checked={parcours === t} onClick={() => changerParcours(t)}>{LIBELLES_PARCOURS[t]}</button>
                ))}
              </div>
            )}
          </div>
          {sp.get("approx") && <p className="alerte">Adresse exacte inconnue : l'analyse se fait au centre de la commune.</p>}
        </div>
        {!sansBien && (
          <div className="ligne">
            {message && <span className="ok">{message}</span>}
            {projet && <span className="puce">{projet.type} · {projet.archive ? "Archivé" : libelleEtape(projet.type, projet.etape)}</span>}
            {projet?.prive && <span className="puce" title="Visible par toi seul. Pour le partager : Projets MDB ou RP → « Partager avec l'associé ».">🔒 Privé</span>}
            {!projet && depotPartage() && (
              <label className="ligne petit" title="Visible par toi seul, comme un brouillon : tu pourras le partager ensuite depuis la liste des projets.">
                <input type="checkbox" checked={priveNouveau} onChange={(e) => setPriveNouveau(e.target.checked)} /> Privé
              </label>
            )}
            <button className="btn principal" onClick={() => sauvegarder()} disabled={!etat || !fiche || enCours}>{enCours ? "Enregistrement…" : projet ? "Mettre à jour le projet" : `Enregistrer en projet ${parcours}`}</button>
          </div>
        )}
      </div>

      <div className="analyse">
        <nav className="barre-onglets" role="tablist" aria-label="Étapes de l'analyse">
          {onglets.map((k, i) => (
            <button key={k} role="tab" aria-selected={onglet === k} onClick={() => aller(k)}><span className="etape">{String(i + 1).padStart(2, "0")}</span>{LIBELLES_ONGLETS[k]}</button>
          ))}
        </nav>

        <div className="pile contenu">
          {err && <p className="erreur">{err}</p>}
          {props && avecBandeau(parcours, onglet) && (parcours === "RP"
            ? <BandeauRP a={props.a} etat={props.etat} setEtat={setEtat} />
            : <Bandeau a={props.a} margeCible={props.etat.margeCible} etat={props.etat} setEtat={setEtat} />)}

          {onglet === "recherche" && <div className="carte"><Recherche titre={false} /></div>}
          {sansBien && onglet !== "recherche" && <p className="alerte">Choisis d'abord un bien dans l'onglet « Recherche ».</p>}
          {props && !sansBien && (
            <>
              {onglet === "bien" && <Nature {...props} />}
              {onglet === "marche" && <Marche {...props} />}
              {onglet === "similaires" && <Similaires {...props} />}
              {onglet === "profil" && <Profil {...props} />}
              {onglet === "rp" && <AchatRP {...props} />}
              {onglet === "comparatif" && (
                <>
                  <ComparatifRP h={props.etat.hypotheses} rp={props.etat.rp} setRp={(rp) => setEtat({ ...props.etat, rp })} mode="tableau" netAssocies={props.a.sortie.distribue ? props.a.sortie.netAssocies : null} />
                  {!projet && (
                    <p className="petit">
                      <button type="button" className="lien" onClick={() => changerParcours(parcours === "MDB" ? "RP" : "MDB")}>
                        Basculer sur le parcours {LIBELLES_PARCOURS[parcours === "MDB" ? "RP" : "MDB"].toLowerCase()}
                      </button>
                    </p>
                  )}
                </>
              )}
              {onglet === "bp" && <Bilan etat={props.etat} setEtat={setEtat} bien={bienDVF} />}
              {onglet === "travaux" && <Travaux {...props} />}
              {onglet === "frais-financiers" && <FraisFinanciers {...props} />}
              {onglet === "financement" && <Financement {...props} />}
              {onglet === "couts" && <CoutsTechniquesOnglet {...props} />}
              {onglet === "vente" && <FraisVenteOnglet {...props} />}
              {onglet === "recap" && (parcours === "RP" ? <RecapRP {...props} /> : <Recap {...props} />)}
              {onglet === "dossier" && <Dossier projetId={projet?.id ?? null} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
