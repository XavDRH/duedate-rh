import { aTraiter, type Contexte } from '../donnees/actions';
import { ecrireCopie, type EtatCopie } from '../donnees/copie';
import { ouvrirMemoire, type LienCopie, type Memoire } from '../donnees/memoire';
import { ErreurFormat, lireDonnees, type Donnees } from '../donnees/modele';
import { REGLES_DEPART } from '../donnees/regles-depart';
import { ajouterJours } from '../moteur/dates';
import { CALENDRIER_OUVRABLE } from '../moteur/feries';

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
let lien: LienCopie | null = null;
let file = Promise.resolve();
let delai: number | undefined;
let minuit: number;

function pastille() {
  if (mode !== 'ecriture' || !donnees || !navigator.setAppBadge) return;
  const semaine = ajouterJours(aujourdhui, 7);
  const nombre = aTraiter(donnees).filter(e => e.date < aujourdhui || (e.decisionAvant && e.decisionAvant <= semaine)).length;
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

function enfiler(operation: () => Promise<void>) {
  if (mode !== 'ecriture') return Promise.resolve();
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

function appliquer(action: (d: Donnees, c: Contexte) => Donnees, annonce = '') {
  return enfiler(async () => {
    if (!donnees) return;
    let suite: Donnees;
    try {
      suite = action(donnees, { aujourdhui, maintenant: new Date().toISOString(),
        nouvelId: () => crypto.randomUUID(), cal: CALENDRIER_OUVRABLE, regles: REGLES_DEPART });
    } catch (e) {
      message = e instanceof Error ? e.message : 'Cette modification est impossible.';
      return;
    }
    if (suite !== donnees) await enregistrer(suite, annonce, donnees);
  });
}

function annuler() {
  return enfiler(async () => {
    if (precedent && donnees) await enregistrer({ ...precedent, revision: donnees.revision + 1 }, 'Modification annulée.');
  });
}

function demarrer(d: Donnees) {
  return enfiler(async () => {
    if (!donnees) await enregistrer(lireDonnees(d));
  });
}

function remplacer(d: Donnees) {
  return enfiler(async () => {
    const suite = lireDonnees(d);
    if (donnees) await memoire.garderSecurite(donnees);
    // Le suivi restauré ne doit jamais écraser l’ancien fichier.
    if (lien) await memoire.ecrireLien(null);
    lien = null;
    copie = { type: 'aucune' };
    await enregistrer(suite, 'Suivi restauré.');
  });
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
  donnees = await memoire.lire();
  lien = await memoire.lireLien();
  precedent = null;
  copie = { type: 'aucune' };
  mode = 'lecture';
}

async function ouvrir() {
  try {
    memoire = await ouvrirMemoire();
    await charger();
    if (!navigator.locks) return;
    await navigator.locks.request('duedate-rh', async () => {
      await charger();
      mode = 'ecriture';
      actualiserJour();
      navigator.storage?.persist?.().then(valeur => persistant = valeur).catch(() => {});
      await enfiler(copier);
      await new Promise<void>(liberer => window.addEventListener('pagehide', () => {
        clearTimeout(delai);
        mode = 'lecture';
        void file.then(liberer);
      }, { once: true }));
    });
  } catch (e) {
    erreur = e instanceof ErreurFormat ? e.raison : 'illisible';
    mode = 'erreur';
  }
}

export const magasin = {
  get donnees() { return donnees; },
  get mode() { return mode; },
  get erreur() { return erreur; },
  get copie() { return copie; },
  get persistant() { return persistant; },
  get aujourdhui() { return aujourdhui; },
  get message() { return message; },
  get peutAnnuler() { return !!precedent; },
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
