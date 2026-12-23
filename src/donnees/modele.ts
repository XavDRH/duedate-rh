import { verifierDate, type DateIso } from '../moteur/dates';
import type { Categorie, DureeEssai } from '../moteur/essai';
import type { Echeance } from '../moteur/suivi';
import { REGLES_DEPART } from './regles-depart';

export const VERSION = 1;
export interface Personne {
  id: string; nom: string; prenom: string; dateEntree: DateIso; contrat: 'CDI' | 'CDD' | 'Autre';
  matricule?: string; dateFinContrat?: DateIso; categorie?: Categorie; service?: string;
  responsable?: string; dateNaissance?: DateIso; archivee: boolean;
  essaiContrat?: DureeEssai; suspension?: number; // jours d'absence prolongeant l'essai, sans motif
}
export interface EcheanceSuivie extends Echeance {
  id: string; personneId: string | null; regleId: string | null; libelle: string;
  dateCalculee: DateIso | null; // null si saisie à la main ; tenue à jour même quand la date est ajustée
  decisionAvant: DateIso | null; // périodes d'essai seulement, recalculée dès que la date ou l'entrée change
  essaiRenouvele?: boolean;
  origine: DateIso; realiseeLe?: DateIso; motif?: string; note?: string;
}
export interface Entreprise {
  idcc?: string; convention?: string; // numéro et nom
  essais: Partial<Record<Categorie, { duree?: DureeEssai; renouvellement?: DureeEssai | 'non' }>>; // renouvellement = durée ajoutée
}
export interface Evenement { quand: string; echeanceId: string; texte: string } // quand : ISO avec heure
export interface Donnees {
  version: number; jeu: string; revision: number; // jeu : identifiant du suivi, fixe
  entreprise: Entreprise; personnes: Personne[]; echeances: EcheanceSuivie[]; journal: Evenement[];
}

export function donneesVides(jeu: string): Donnees {
  return { version: VERSION, jeu, revision: 0, entreprise: { essais: {} }, personnes: [], echeances: [], journal: [] };
}

export class ErreurFormat extends Error {
  constructor(readonly raison: 'illisible' | 'plus-recent') {
    super(raison === 'illisible' ? 'Les données du suivi sont illisibles.' : 'Mettez à jour l’application pour ouvrir ce suivi.');
  }
}

const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const rempli = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const entier = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const texteFacultatif = (v: unknown) => v === undefined || typeof v === 'string';
const categorie = (v: unknown) => v === 'ouvrier-employe' || v === 'technicien-maitrise' || v === 'cadre';
const duree = (v: unknown) => objet(v) && entier(v.valeur) && (v.unite === 'jours' || v.unite === 'mois');

export function dateValide(v: unknown): v is DateIso {
  if (typeof v !== 'string') return false;
  try { verifierDate(v); return true; } catch { return false; }
}

export function entrepriseValide(e: unknown): e is Entreprise {
  return objet(e) && texteFacultatif(e.idcc) && texteFacultatif(e.convention) && objet(e.essais)
    && Object.entries(e.essais).every(([cle, essai]) => categorie(cle) && objet(essai)
      && (essai.duree === undefined || duree(essai.duree))
      && (essai.renouvellement === undefined || essai.renouvellement === 'non' || duree(essai.renouvellement)));
}

export type SaisiePersonne = Omit<Personne, 'id' | 'archivee'>;
export function verifierPersonne(s: SaisiePersonne): Partial<Record<keyof SaisiePersonne, string>> {
  const erreurs: Partial<Record<keyof SaisiePersonne, string>> = {};
  if (!rempli(s.nom)) erreurs.nom = 'Indiquez le nom.';
  if (!rempli(s.prenom)) erreurs.prenom = 'Indiquez le prénom.';
  if (!dateValide(s.dateEntree)) erreurs.dateEntree = 'Indiquez une date d’entrée valide.';
  if (!['CDI', 'CDD', 'Autre'].includes(s.contrat)) erreurs.contrat = 'Choisissez un type de contrat.';
  if (s.dateFinContrat !== undefined || s.contrat === 'CDD') {
    if (!dateValide(s.dateFinContrat)) erreurs.dateFinContrat = 'Indiquez une date de fin de contrat valide.';
    else if (!erreurs.dateEntree && s.dateFinContrat <= s.dateEntree)
      erreurs.dateFinContrat = 'La fin du contrat doit suivre la date d’entrée.';
  }
  if (s.dateNaissance !== undefined && (!dateValide(s.dateNaissance) || (!erreurs.dateEntree && s.dateNaissance >= s.dateEntree)))
    erreurs.dateNaissance = 'Indiquez une date de naissance valide, antérieure à l’entrée.';
  if (s.categorie !== undefined && !categorie(s.categorie)) erreurs.categorie = 'Choisissez une catégorie professionnelle.';
  if (s.essaiContrat !== undefined && !duree(s.essaiContrat)) erreurs.essaiContrat = 'Vérifiez la durée de l’essai au contrat.';
  if (s.suspension !== undefined && !entier(s.suspension)) erreurs.suspension = 'Indiquez un nombre entier de jours de suspension, positif ou nul.';
  for (const champ of ['matricule', 'service', 'responsable'] as const) {
    if (!texteFacultatif(s[champ])) erreurs[champ] = 'Saisissez du texte dans ce champ.';
  }
  return erreurs;
}

function exiger(condition: unknown): asserts condition {
  if (!condition) throw new ErreurFormat('illisible');
}

export function lireDonnees(brut: unknown): Donnees {
  exiger(objet(brut));
  if (typeof brut.version === 'number' && brut.version > VERSION) throw new ErreurFormat('plus-recent');
  exiger(brut.version === VERSION && rempli(brut.jeu) && entier(brut.revision) && entrepriseValide(brut.entreprise));
  exiger(Array.isArray(brut.personnes) && Array.isArray(brut.echeances) && Array.isArray(brut.journal));
  const personnes = new Set<string>();
  const echeances = new Set<string>();
  for (const p of brut.personnes) {
    exiger(objet(p) && rempli(p.id) && !personnes.has(p.id) && typeof p.archivee === 'boolean');
    exiger(Object.keys(verifierPersonne(p as SaisiePersonne)).length === 0);
    personnes.add(p.id);
  }
  for (const e of brut.echeances) {
    exiger(objet(e) && rempli(e.id) && !echeances.has(e.id) && rempli(e.libelle));
    exiger(e.personneId === null || (rempli(e.personneId) && personnes.has(e.personneId)));
    const regle = REGLES_DEPART.find(r => r.id === e.regleId);
    exiger(e.regleId === null ? e.dateCalculee === null : regle && e.personneId !== null && dateValide(e.dateCalculee));
    exiger(regle?.prioritaire ? dateValide(e.decisionAvant) : e.decisionAvant === null);
    exiger(dateValide(e.date) && dateValide(e.origine) && typeof e.ajusteeManuellement === 'boolean');
    exiger(rempli(e.statut) && ['a-faire', 'fait', 'reporte', 'sans-objet'].includes(e.statut));
    exiger(e.statut === 'fait' ? dateValide(e.realiseeLe) : e.realiseeLe === undefined);
    exiger(texteFacultatif(e.motif) && texteFacultatif(e.note));
    exiger(e.essaiRenouvele === undefined || (e.regleId === 'essai-cdi' && typeof e.essaiRenouvele === 'boolean'));
    echeances.add(e.id);
  }
  for (const ligne of brut.journal) {
    exiger(objet(ligne) && rempli(ligne.texte) && rempli(ligne.echeanceId) && echeances.has(ligne.echeanceId));
    exiger(rempli(ligne.quand) && dateValide(ligne.quand.slice(0, 10))
      && /^.{10}T([01]\d|2[0-3]):[0-5]\d/.test(ligne.quand) && Number.isFinite(Date.parse(ligne.quand)));
  }
  return brut as unknown as Donnees;
}
