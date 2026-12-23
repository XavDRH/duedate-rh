import { aTraiter, mesurerEffet, rafraichir, type Contexte } from '../donnees/actions';
import { ecrireCopie, type EtatCopie } from '../donnees/copie';
import { ouvrirMemoire, type LienCopie, type Memoire } from '../donnees/memoire';
import { ErreurFormat, lireDonnees, VERSION, type Donnees } from '../donnees/modele';
import { ajouterJours } from '../moteur/dates';
import { ADRESSE_AVIS } from './avis';

declare global {
  interface FileSystemFileHandle {
    requestPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  }
}

function jourLocal() {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

let donnees = $state.raw<Donnees | null>(null);
let mode = $state<'chargement' | 'ecriture' | 'lecture' | 'erreur'>('chargement');
let erreur = $state<ErreurFormat['raison'] | null>(null);
let copie = $state.raw<EtatCopie>({ type: 'aucune' });
let persistant = $state(false);
let aujourdhui = $state(jourLocal());
let message = $state('');
let precedent = $state.raw<Donnees | null>(null);
let memoire: Memoire;
let lien = $state.raw<LienCopie | null>(null);
let exclusif = $state(false);
let derniereCopie = $state('');
let debutSuivi = $state('');
let avisVu = $state(false);

function lireRappel() {
  if (!donnees || donnees.demonstration) return;
  const cle = 'duedate-rh.' + donnees.jeu;
  try {
    avisVu = localStorage.getItem('duedate-rh.avis') === 'vu';
    derniereCopie = localStorage.getItem(cle + '.copie') ?? '';
    debutSuivi = localStorage.getItem(cle + '.debut') ?? aujourdhui;
    localStorage.setItem(cle + '.debut', debutSuivi);
  } catch {
    debutSuivi = aujourdhui;
  }
}

function noterCopie() {
  if (!donnees || mode !== 'ecriture') return;
  derniereCopie = aujourdhui;
  try {
    localStorage.setItem('duedate-rh.' + donnees.jeu + '.copie', aujourdhui);
  } catch {
    message = 'La date de la copie n’a pas pu être mémorisée.';
  }
}
let file = Promise.resolve();
let delai: number | undefined;
let minuit: number;

function pastille() {
  if (mode !== 'ecriture' || !navigator.setAppBadge) return;
  const semaine = ajouterJours(aujourdhui, 7);
  const nombre = !donnees || donnees.demonstration ? 0 : aTraiter(donnees).filter(e => e.date < aujourdhui || (e.decisionAvant && e.decisionAvant <= semaine)).length;
  const miseAJour = nombre ? navigator.setAppBadge(nombre) : navigator.clearAppBadge();
  miseAJour.catch(() => {});
}

function actualiserJour() {
  aujourdhui = jourLocal();
  pastille();
  clearTimeout(minuit);
  const demain = new Date();
  demain.setHours(24, 0, 0, 0);
  minuit = window.setTimeout(actualiserJour, demain.getTime() - Date.now());
}

function enfiler(operation: () => Promise<void>, restauration = false) {
  if (mode !== 'ecriture' && !(restauration && exclusif && erreur === 'illisible')) return Promise.resolve();
  file = file.then(operation).catch(() => {
    message = 'L’enregistrement a échoué. Les modifications n’ont pas été conservées.';
  });
  return file;
}

async function copier() {
  if (!lien || !donnees) return;
  const resultat = await ecrireCopie(donnees, lien);
  lien = resultat.lien;
  copie = resultat.etat;
  try {
    await memoire.ecrireLien(lien);
  } catch {
    copie = { type: 'interrompue', raison: 'echec' };
    message = 'Impossible de mémoriser le lien avec le fichier de copie.';
  }
}

function programmerCopie() {
  clearTimeout(delai);
  if (!lien) return;
  if (document.hidden) void enfiler(copier);
  else delai = window.setTimeout(() => enfiler(copier), 1000);
}

async function enregistrer(suite: Donnees, annonce = '', avant: Donnees | null = null) {
  await memoire.ecrire(suite);
  precedent = avant;
  donnees = suite;
  message = annonce;
  pastille();
  programmerCopie();
}

const contexte = (): Contexte => ({ aujourdhui, maintenant: new Date().toISOString(), nouvelId: () => crypto.randomUUID() });

// Applique les règles apportées par une nouvelle version de l'application, en le disant.
async function adopterRegles(forcer = false) {
  if (!donnees) return;
  const suite = rafraichir(donnees, contexte());
  if (suite === donnees && !forcer) return;
  const { creees, recalculees, retirees } = mesurerEffet(donnees, suite);
  const bilan = [creees && creees + ' ajoutée' + (creees > 1 ? 's' : ''), recalculees && recalculees + ' recalculée' + (recalculees > 1 ? 's' : ''),
    retirees && retirees + ' retirée' + (retirees > 1 ? 's' : '')].filter(Boolean).join(', ');
  await enregistrer(suite, bilan && 'Les règles ont été mises à jour. Échéances : ' + bilan + '.');
}

function appliquer(action: (d: Donnees, c: Contexte) => Donnees, annonce: string | ((suite: Donnees) => string) = '') {
  return enfiler(async () => {
    if (!donnees) return;
    let suite: Donnees;
    try {
      suite = action(donnees, contexte());
    } catch (e) {
      message = e instanceof Error ? e.message : 'Cette modification est impossible.';
      return;
    }
    if (suite !== donnees) await enregistrer(suite, typeof annonce === 'string' ? annonce : annonce(suite), donnees);
  });
}

function annuler() {
  return enfiler(async () => {
    if (precedent && donnees) await enregistrer({ ...precedent, revision: donnees.revision + 1 }, 'Modification annulée.');
  });
}

function demarrer(d: Donnees) {
  return enfiler(async () => {
    if (!donnees) {
      await enregistrer(lireDonnees(d));
      lireRappel();
    }
  });
}

// La lecture habituelle valide le suivi. En cas d'échec, récupérer l'original sans le convertir.
function lireBrut(): Promise<unknown> {
  return new Promise((resoudre, refuser) => {
    const ouverture = indexedDB.open('duedate-rh');
    ouverture.onerror = () => refuser(ouverture.error);
    ouverture.onsuccess = () => {
      const base = ouverture.result;
      if (!base.objectStoreNames.contains('memoire')) {
        base.close();
        refuser();
        return;
      }
      const requete = base.transaction('memoire').objectStore('memoire').getAll('suivi');
      requete.onsuccess = () => requete.result.length ? resoudre(requete.result[0]) : refuser();
      requete.onerror = () => refuser(requete.error);
      base.close();
    };
  });
}

async function remplacer(d: Donnees, nouveau: LienCopie | null = null): Promise<boolean> {
  let reussi = false;
  await enfiler(async () => {
    const suite = lireDonnees(d);
    if (erreur === 'illisible') await memoire.garderSecurite(await lireBrut());
    else if (donnees) await memoire.garderSecurite(donnees);
    clearTimeout(delai);
    await memoire.ecrireLien(null);
    lien = null;
    copie = { type: 'aucune' };
    await enregistrer(suite, 'Suivi restauré.');
    erreur = null;
    mode = 'ecriture';
    lireRappel();
    pastille();
    if (nouveau) {
      lien = nouveau;
      await copier();
    }
    reussi = true;
    await adopterRegles();
  }, true);
  return reussi;
}

function relierCopie(nouveau: LienCopie | null) {
  return enfiler(async () => {
    clearTimeout(delai);
    await memoire.ecrireLien(nouveau);
    lien = nouveau;
    copie = { type: 'aucune' };
    await copier();
  });
}

function garderSecurite() {
  return enfiler(async () => { if (donnees) await memoire.garderSecurite(donnees); });
}

function effacerDemonstration() {
  return enfiler(async () => {
    if (!donnees?.demonstration) return;
    await memoire.effacer();
    donnees = precedent = null;
    message = '';
    pastille();
  });
}

async function retablirCopie() {
  if (mode !== 'ecriture' || !lien) return;
  const actuel = lien;
  try {
    const accord = await actuel.fichier.requestPermission({ mode: 'readwrite' });
    if (accord === 'granted' && lien?.fichier === actuel.fichier) await enfiler(copier);
    else copie = { type: 'interrompue', raison: 'autorisation' };
  } catch {
    copie = { type: 'interrompue', raison: 'autorisation' };
  }
}

async function charger() {
  try {
    donnees = await memoire.lire();
    lien = await memoire.lireLien();
    precedent = null;
    copie = { type: 'aucune' };
    erreur = null;
    mode = exclusif ? 'ecriture' : 'lecture';
  } catch (e) {
    if (!(e instanceof ErreurFormat)) throw e;
    donnees = null;
    erreur = e.raison;
    mode = 'erreur';
  }
}

async function ouvrir() {
  try {
    memoire = await ouvrirMemoire();
    await charger();
    if (!navigator.locks) return;
    await navigator.locks.request('duedate-rh', async () => {
      exclusif = true;
      await charger();
      lireRappel();
      actualiserJour();
      await enfiler(async () => {
        if (!donnees) return;
        const brut = await lireBrut() as { version?: number };
        const ancien = brut.version !== VERSION;
        if (ancien) await memoire.garderSecurite(brut);
        await adopterRegles(ancien);
      });
      navigator.storage?.persist?.().then(valeur => persistant = valeur).catch(() => {});
      await enfiler(copier);
      await new Promise<void>(liberer => window.addEventListener('pagehide', () => {
        exclusif = false;
        clearTimeout(delai);
        mode = 'lecture';
        void file.then(liberer);
      }, { once: true }));
    });
  } catch (e) {
    exclusif = false;
    erreur = e instanceof ErreurFormat ? e.raison : 'illisible';
    mode = 'erreur';
  }
}

export const magasin = {
  get fichier() { return lien?.fichier; },
  get restaurationPossible() { return exclusif && erreur === 'illisible'; },
  get derniereCopie() { return derniereCopie; },
  /** Une seule invitation à donner son avis, après 30 jours d'usage. */
  get inviterAvis() {
    return !!ADRESSE_AVIS && !avisVu && mode === 'ecriture' && !!debutSuivi && !donnees?.demonstration && ajouterJours(debutSuivi, 30) <= aujourdhui;
  },
  fermerAvis() {
    avisVu = true;
    try { localStorage.setItem('duedate-rh.avis', 'vu'); } catch { /* L'invitation reviendra, sans gravité. */ }
  },
  get rappel() {
    const date = derniereCopie || debutSuivi;
    return mode === 'ecriture' && !lien && !donnees?.demonstration && !!date && ajouterJours(date, 7) <= aujourdhui;
  },
  lireBrut, noterCopie, copierMaintenant: () => enfiler(copier),
  get donnees() { return donnees; },
  get mode() { return mode; },
  get erreur() { return erreur; },
  get copie() { return copie; },
  get persistant() { return persistant; },
  get aujourdhui() { return aujourdhui; },
  get message() { return message; },
  get peutAnnuler() { return !!precedent; },
  garderSecurite, effacerDemonstration,
  appliquer, annuler, demarrer, relierCopie, remplacer, retablirCopie,
  attendre: () => file,
};

if (typeof window !== 'undefined') {
  void ouvrir();
  window.addEventListener('focus', actualiserJour);
  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(delai);
      void enfiler(copier);
    } else actualiserJour();
  });
}
