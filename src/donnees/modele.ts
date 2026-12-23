import { verifierDate, type DateIso } from '../moteur/dates';
import type { Categorie, DureeEssai } from '../moteur/essai';
import type { Echeance } from '../moteur/suivi';
import type { Regle } from '../moteur/regles';
import { CATALOGUE, RUBRIQUES_FOURNIES } from './catalogue';

export const VERSION = 2;
export interface Personne {
  id: string; nom: string; prenom: string; dateEntree: DateIso; contrat: 'CDI' | 'CDD' | 'Autre';
  matricule?: string; dateFinContrat?: DateIso; categorie?: Categorie; service?: string;
  responsable?: string; dateNaissance?: DateIso; archivee: boolean;
  essaiContrat?: DureeEssai; suspension?: number; // jours d'absence prolongeant l'essai, sans motif
  rubriques: Record<string, string>;
  dernieres: Record<string, DateIso>; // dernière réalisation connue avant l'usage de l'outil, par règle
}
export interface TypeEcheance extends Regle {
  groupe: string; alertes: number[]; actions: string[];
  source?: string; verifieeLe?: DateIso;
  versionModele?: number; // présent si la règle vient du catalogue
}
export interface Rubrique {
  id: string; nom: string; type: 'texte' | 'date' | 'nombre' | 'liste' | 'oui-non'; choix?: string[]; masquee: boolean;
}
export interface Reglages {
  mode: 'simple' | 'complet'; organisation: string; logo?: string; alsaceMoselle: boolean; joursNonTravailles: number[];
}
export interface EcheanceSuivie extends Echeance {
  id: string; personneId: string | null; regleId: string | null; libelle: string;
  dateCalculee: DateIso | null; // null si saisie à la main ; tenue à jour même quand la date est ajustée
  decisionAvant: DateIso | null; // périodes d'essai seulement, recalculée dès que la date ou l'entrée change
  essaiRenouvele?: boolean;
  origine: DateIso; realiseeLe?: DateIso; motif?: string; note?: string;
  actions: { texte: string; faite: boolean }[];
}
export interface Entreprise {
  idcc?: string; convention?: string; // numéro et nom
  essais: Partial<Record<Categorie, { duree?: DureeEssai; renouvellement?: DureeEssai | 'non' }>>; // renouvellement = durée ajoutée
}
export interface Evenement { quand: string; echeanceId: string; texte: string } // quand : ISO avec heure
export interface Donnees {
  version: number; jeu: string; revision: number; // jeu : identifiant du suivi, fixe
  types: Record<string, TypeEcheance>; // règles créées ou adaptées ; les autres viennent du catalogue
  desactives: string[]; rubriques: Rubrique[]; reglages: Reglages; demonstration?: true;
  entreprise: Entreprise; personnes: Personne[]; echeances: EcheanceSuivie[]; journal: Evenement[];
}

export function donneesVides(jeu: string): Donnees {
  return { version: VERSION, jeu, revision: 0, ...configurationVide(), entreprise: { essais: {} }, personnes: [], echeances: [], journal: [] };
}

export function configurationVide(): Pick<Donnees, 'types' | 'desactives' | 'rubriques' | 'reglages'> {
  return { types: {}, desactives: [], rubriques: RUBRIQUES_FOURNIES.map(r => ({ ...r })),
    reglages: { mode: 'simple', organisation: '', alsaceMoselle: false, joursNonTravailles: [0] } };
}

export function typeDe(d: Pick<Donnees, 'types'>, id: string | null): TypeEcheance | undefined {
  return id === null ? undefined : d.types[id] ?? CATALOGUE.find(t => t.id === id);
}

export function tousLesTypes(d: Pick<Donnees, 'types'>): TypeEcheance[] {
  return [...CATALOGUE.map(t => d.types[t.id] ?? t), ...Object.values(d.types).filter(t => !CATALOGUE.some(m => m.id === t.id))];
}

export function typesActifs(d: Pick<Donnees, 'types' | 'desactives'>): TypeEcheance[] {
  return tousLesTypes(d).filter(t => !d.desactives.includes(t.id));
}

export function nouveauteDisponible(d: Pick<Donnees, 'types'>, id: string, catalogue = CATALOGUE): boolean {
  const adaptee = d.types[id], modele = catalogue.find(t => t.id === id);
  return !!adaptee && !!modele && (adaptee.versionModele ?? 0) < modele.versionModele!;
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

export type SaisiePersonne = Omit<Personne, 'id' | 'archivee' | 'rubriques' | 'dernieres'> & Partial<Pick<Personne, 'rubriques' | 'dernieres'>>;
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
  if (Object.values(s.dernieres ?? {}).some(date => !dateValide(date) || (!erreurs.dateEntree && date < s.dateEntree)))
    erreurs.dernieres = 'Les dernières dates connues doivent être valides et suivre l’entrée.';
  return erreurs;
}

export function valeurValide(r: Rubrique, v: unknown): boolean {
  if (!rempli(v)) return false;
  switch (r.type) {
    case 'texte': return true;
    case 'date': return dateValide(v);
    case 'nombre': return Number.isFinite(Number(v));
    case 'liste': return !!r.choix?.includes(v);
    case 'oui-non': return v === 'oui' || v === 'non';
  }
}

const textes = (v: unknown): v is string[] => Array.isArray(v) && v.every(rempli);
const decalage = (v: unknown, minimum = 0) => objet(v) && entier(v.valeur) && (v.valeur as number) >= minimum && (v.valeur as number) <= 9999
  && ['jours', 'ouvrables', 'mois', 'annees'].includes(v.unite as string);

function calculValide(c: unknown): boolean {
  if (!objet(c)) return false;
  switch (c.type) {
    case 'essai-cdi': case 'essai-cdd': return true;
    case 'apres-autre': return rempli(c.regleId) && decalage(c.decalage);
    case 'fin-annee-age': return rempli(c.depart) && entier(c.age);
    case 'decalage': return rempli(c.depart) && decalage(c.decalage) && (c.sens === 'avant' || c.sens === 'apres');
    default: return false;
  }
}

export function configurationValide(k: Record<string, unknown>): boolean {
  const { types, desactives, rubriques, reglages: g } = k;
  return objet(types) && Object.entries(types).every(([id, t]) => objet(t) && t.id === id && rempli(id) && rempli(t.libelle)
      && rempli(t.groupe) && calculValide(t.calcul) && String((t.calcul as Regle['calcul']).type).startsWith('essai-') === (id === 'essai-cdi' || id === 'essai-cdd')
      && Array.isArray(t.conditions) && t.conditions.every(x => objet(x) && rempli(x.champ) && textes(x.valeurs)
        && (x.sauf === undefined || typeof x.sauf === 'boolean'))
      && objet(t.repetition) && (t.repetition.type === 'aucune'
        || (['fixe', 'apres-realisation'].includes(t.repetition.type as string) && decalage(t.repetition.intervalle, 1)))
      && Array.isArray(t.alertes) && t.alertes.every(entier) && textes(t.actions)
      && texteFacultatif(t.source) && (t.verifieeLe === undefined || dateValide(t.verifieeLe))
      && (t.versionModele === undefined || entier(t.versionModele)) && (t.prioritaire === undefined || typeof t.prioritaire === 'boolean'))
    && textes(desactives)
    && Array.isArray(rubriques) && new Set(rubriques.map(r => objet(r) && r.id)).size === rubriques.length
    && rubriques.every(r => objet(r) && rempli(r.id) && rempli(r.nom) && typeof r.masquee === 'boolean'
      && ['texte', 'date', 'nombre', 'liste', 'oui-non'].includes(r.type as string) && (r.type !== 'liste' || (textes(r.choix) && r.choix.length > 0)))
    && RUBRIQUES_FOURNIES.every(f => rubriques.some(r => r.id === f.id && r.type === f.type))
    && objet(g) && (g.mode === 'simple' || g.mode === 'complet') && typeof g.organisation === 'string' && typeof g.alsaceMoselle === 'boolean'
    && Array.isArray(g.joursNonTravailles) && g.joursNonTravailles.every(j => entier(j) && (j as number) < 7) && new Set(g.joursNonTravailles).size < 7
    && (g.logo === undefined || (typeof g.logo === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(g.logo)));
}

// Format du lot 2 : aucune échéance n'est créée ni retirée ici, les nouvelles règles s'appliquent ensuite.
function convertir(brut: Record<string, unknown>): Record<string, unknown> {
  if (brut.version !== 1 || !Array.isArray(brut.personnes) || !Array.isArray(brut.echeances)) return brut;
  return {
    ...brut, version: VERSION, ...configurationVide(),
    personnes: brut.personnes.map(p => objet(p) ? { ...p, rubriques: {}, dernieres: {} } : p),
    echeances: brut.echeances.map(e => objet(e) ? { ...e, actions: e.statut === 'a-faire' || e.statut === 'reporte'
      ? (CATALOGUE.find(t => t.id === e.regleId)?.actions ?? []).map(texte => ({ texte, faite: false })) : [] } : e),
  };
}

function exiger(condition: unknown): asserts condition {
  if (!condition) throw new ErreurFormat('illisible');
}

export function lireDonnees(source: unknown): Donnees {
  exiger(objet(source));
  if (typeof source.version === 'number' && source.version > VERSION) throw new ErreurFormat('plus-recent');
  const brut = convertir(source);
  exiger(configurationValide(brut) && (brut.demonstration === undefined || brut.demonstration === true));
  const rubriques = new Map((brut.rubriques as Rubrique[]).map(r => [r.id, r]));
  exiger(brut.version === VERSION && rempli(brut.jeu) && entier(brut.revision) && entrepriseValide(brut.entreprise));
  exiger(Array.isArray(brut.personnes) && Array.isArray(brut.echeances) && Array.isArray(brut.journal));
  const personnes = new Set<string>();
  const echeances = new Set<string>();
  for (const p of brut.personnes) {
    exiger(objet(p) && rempli(p.id) && !personnes.has(p.id) && typeof p.archivee === 'boolean');
    exiger(objet(p.rubriques) && objet(p.dernieres));
    exiger(Object.entries(p.rubriques).every(([id, v]) => rubriques.has(id) && valeurValide(rubriques.get(id)!, v)));
    exiger(Object.keys(verifierPersonne(p as unknown as SaisiePersonne)).length === 0);
    personnes.add(p.id);
  }
  for (const e of brut.echeances) {
    exiger(objet(e) && rempli(e.id) && !echeances.has(e.id) && rempli(e.libelle));
    exiger(e.personneId === null || (rempli(e.personneId) && personnes.has(e.personneId)));
    // Une règle supprimée peut subsister sur une échéance déjà traitée.
    exiger(e.regleId === null ? e.dateCalculee === null : rempli(e.regleId) && e.personneId !== null && dateValide(e.dateCalculee));
    exiger(Array.isArray(e.actions) && e.actions.every(a => objet(a) && rempli(a.texte) && typeof a.faite === 'boolean'));
    exiger(e.regleId === 'essai-cdi' || e.regleId === 'essai-cdd' ? dateValide(e.decisionAvant) : e.decisionAvant === null);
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
