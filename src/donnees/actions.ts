import { ajouterJours, type DateIso } from '../moteur/dates';
import { calculerEssai, dateLimiteDecision, finEnMois, type DureeEssai, type ResultatEssai } from '../moteur/essai';
import type { Calendrier } from '../moteur/feries';
import { calculerEcheance, type Fiche, type Regle } from '../moteur/regles';
import { prochaineOccurrence, recalculer } from '../moteur/suivi';
import {
  dateValide, entrepriseValide, verifierPersonne,
  type Donnees, type EcheanceSuivie, type Entreprise, type Personne, type SaisiePersonne,
} from './modele';

export { verifierPersonne, type SaisiePersonne };
export interface Contexte {
  aujourdhui: DateIso; maintenant: string; nouvelId: () => string; cal: Calendrier; regles: Regle[];
}

function personne(d: Donnees, id: string | null) {
  const p = d.personnes.find(p => p.id === id);
  if (!p) throw new Error('Cette personne ne figure pas dans le suivi.');
  return p;
}

function convention(d: Donnees, p: Personne) {
  return p.contrat === 'CDI' && p.categorie ? d.entreprise.essais[p.categorie] : undefined;
}

export function essaiDe(d: Donnees, p: Personne): ResultatEssai | null {
  if (p.contrat === 'Autre') return null;
  return calculerEssai({
    debut: p.dateEntree, contrat: p.contrat, categorie: p.categorie, finContrat: p.dateFinContrat,
    convention: convention(d, p)?.duree, auContrat: p.essaiContrat, suspension: p.suspension,
  });
}

function fiche(d: Donnees, p: Personne): Fiche {
  const texte = (duree?: DureeEssai) => duree && duree.valeur + ' ' + duree.unite;
  const { nom, prenom, dateEntree, contrat, dateFinContrat, categorie, dateNaissance, service, responsable, matricule } = p;
  return {
    nom, prenom, dateEntree, contrat, dateFinContrat, categorie, dateNaissance, service, responsable, matricule,
    essaiConvention: texte(convention(d, p)?.duree), essaiContrat: texte(p.essaiContrat), suspension: p.suspension?.toString(),
  };
}

function limite(debut: DateIso, fin: DateIso) {
  if (fin < debut) throw new Error('La fin de l’essai ne peut pas précéder la date d’entrée.');
  return dateLimiteDecision(debut, fin);
}

function nouvelle(c: Contexte, personneId: string | null, libelle: string, date: DateIso, regle?: Regle): EcheanceSuivie {
  return {
    id: c.nouvelId(), personneId, libelle, date, origine: date, statut: 'a-faire', ajusteeManuellement: false,
    regleId: regle?.id ?? null, dateCalculee: regle ? date : null, decisionAvant: null,
  };
}

// Une règle déjà réalisée peut avoir engendré une suite indépendante de l’entrée.
function actualiser(d: Donnees, personnes: Personne[], c: Contexte, ancienne?: Personne, essaisSeuls = false): Donnees {
  const regles = essaisSeuls ? c.regles.filter(r => r.prioritaire) : c.regles;
  const parPersonne = new Map<string, EcheanceSuivie[]>();
  for (const p of personnes) parPersonne.set(p.id, []);
  for (const e of d.echeances) {
    if (e.personneId) parPersonne.get(e.personneId)?.push(e);
  }
  const retraits = new Set<string>();
  const changements = new Map<string, EcheanceSuivie>();
  const ajouts: EcheanceSuivie[] = [];
  for (const p of personnes) {
    const saisie = fiche(d, p);
    const existantes = parPersonne.get(p.id)!;
    for (const r of regles) {
      if (existantes.some(e => e.regleId === r.id && (e.statut === 'fait' || e.statut === 'sans-objet'))) continue;
      const e = existantes.find(e => e.regleId === r.id);
      if (e && (e.statut === 'reporte' || e.essaiRenouvele)) {
        if (e.decisionAvant && ancienne) {
          const suite = { ...e };
          if (e.essaiRenouvele && e.statut === 'a-faire') {
            const difference = (p.suspension ?? 0) - (ancienne.suspension ?? 0);
            const fin = e.ajusteeManuellement ? e.dateCalculee ?? e.date : e.date;
            suite.dateCalculee = ajouterJours(fin, difference);
            if (!e.ajusteeManuellement) suite.date = suite.dateCalculee;
          }
          suite.decisionAvant = limite(p.dateEntree, suite.date);
          changements.set(e.id, suite);
        }
        continue;
      }
      const date = calculerEcheance(r, saisie, c.cal);
      if (!date) {
        if (e && !e.ajusteeManuellement) retraits.add(e.id);
        continue;
      }
      if (!e && date < c.aujourdhui) continue;
      const suite = e ? { ...e, ...recalculer(e, date), dateCalculee: date, origine: date }
        : nouvelle(c, p.id, r.libelle, date, r);
      if (r.prioritaire) suite.decisionAvant = limite(p.dateEntree, suite.date);
      if (e) changements.set(e.id, suite);
      else ajouts.push(suite);
    }
  }
  const echeances = d.echeances.filter(e => !retraits.has(e.id)).map(e => changements.get(e.id) ?? e);
  return { ...d, revision: d.revision + 1, echeances: echeances.concat(ajouts),
    journal: d.journal.filter(l => !retraits.has(l.echeanceId)) };
}

function valider(s: SaisiePersonne) {
  const erreur = Object.values(verifierPersonne(s))[0];
  if (erreur) throw new Error(erreur);
}

export function ajouterPersonne(d: Donnees, s: SaisiePersonne, c: Contexte): Donnees {
  valider(s);
  const p = { ...s, id: c.nouvelId(), archivee: false };
  return actualiser({ ...d, personnes: [...d.personnes, p] }, [p], c);
}

export function modifierPersonne(d: Donnees, id: string, s: SaisiePersonne, c: Contexte): Donnees {
  valider(s);
  const ancienne = personne(d, id);
  const p = { ...s, id, archivee: ancienne.archivee };
  return actualiser({ ...d, personnes: d.personnes.map(v => v.id === id ? p : v) }, [p], c, ancienne);
}

export function modifierEntreprise(d: Donnees, entreprise: Entreprise, c: Contexte): Donnees {
  if (!entrepriseValide(entreprise)) throw new Error('Vérifiez les durées d’essai et de renouvellement de la convention.');
  return actualiser({ ...d, entreprise }, d.personnes.filter(p => p.contrat === 'CDI'), c, undefined, true);
}

export function archiverPersonne(d: Donnees, id: string, archivee: boolean, _c: Contexte): Donnees {
  personne(d, id);
  return { ...d, revision: d.revision + 1, personnes: d.personnes.map(p => p.id === id ? { ...p, archivee } : p) };
}

export function supprimerPersonne(d: Donnees, id: string): Donnees {
  personne(d, id);
  const retraits = new Set(d.echeances.filter(e => e.personneId === id).map(e => e.id));
  return { ...d, revision: d.revision + 1, personnes: d.personnes.filter(p => p.id !== id),
    echeances: d.echeances.filter(e => e.personneId !== id), journal: d.journal.filter(l => !retraits.has(l.echeanceId)) };
}

function echeance(d: Donnees, id: string) {
  const e = d.echeances.find(e => e.id === id);
  if (!e) throw new Error('Cette échéance ne figure pas dans le suivi.');
  return e;
}

function enregistrer(d: Donnees, e: EcheanceSuivie, texte: string, c: Contexte): Donnees {
  const avant = d.echeances.find(v => v.id === e.id);
  if (avant?.statut === 'fait' || avant?.statut === 'sans-objet') throw new Error('Cette échéance a déjà été traitée.');
  if (!dateValide(e.date)) throw new Error('Indiquez une date d’échéance valide.');
  if (e.decisionAvant) e.decisionAvant = limite(personne(d, e.personneId).dateEntree, e.date);
  const echeances = avant ? d.echeances.map(v => v === avant ? e : v) : [...d.echeances, e];
  return { ...d, revision: d.revision + 1, echeances,
    journal: [...d.journal, { quand: c.maintenant, echeanceId: e.id, texte }] };
}

export function ajouterEcheance(d: Donnees, s: { personneId: string | null; libelle: string; date: DateIso; note?: string }, c: Contexte): Donnees {
  if (s.personneId !== null) personne(d, s.personneId);
  if (!s.libelle.trim()) throw new Error('Indiquez un libellé pour cette échéance.');
  const e = nouvelle(c, s.personneId, s.libelle, s.date);
  if (s.note !== undefined) e.note = s.note;
  return enregistrer(d, e, 'Échéance ajoutée.', c);
}

const dateFr = (date: DateIso) => date.split('-').reverse().join('/');

export function ajusterDate(d: Donnees, id: string, date: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  return enregistrer(d, { ...e, date, ajusteeManuellement: true }, 'Date ajustée au ' + dateFr(date) + '.', c);
}

export function retablirDate(d: Donnees, id: string, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (!e.dateCalculee || !e.ajusteeManuellement) throw new Error('Aucune date calculée ne peut être rétablie.');
  return enregistrer(d, { ...e, date: e.dateCalculee, ajusteeManuellement: false }, 'Date calculée rétablie.', c);
}

export function reporter(d: Donnees, id: string, date: DateIso, motif: string, c: Contexte): Donnees {
  return enregistrer(d, { ...echeance(d, id), statut: 'reporte', date, motif }, 'Échéance reportée au ' + dateFr(date) + '. ' + motif, c);
}

export function classerSansObjet(d: Donnees, id: string, motif: string, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (e.statut === 'sans-objet') return d;
  return terminer(d, { ...e, statut: 'sans-objet', motif }, 'Échéance sans objet. ' + motif, c);
}

export function marquerFaite(d: Donnees, id: string, realiseeLe: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (e.statut === 'fait') return d;
  if (!dateValide(realiseeLe)) throw new Error('Indiquez une date de réalisation valide.');
  return terminer(d, { ...e, statut: 'fait', realiseeLe }, 'Échéance réalisée le ' + dateFr(realiseeLe) + '.', c);
}

function terminer(d: Donnees, e: EcheanceSuivie, texte: string, c: Contexte): Donnees {
  const suite = enregistrer(d, e, texte, c);
  const r = c.regles.find(r => r.id === e.regleId);
  if (r) {
    const date = prochaineOccurrence(r.repetition, e.date, e.realiseeLe ?? e.date, c.cal, e.origine);
    if (date) suite.echeances.push({ ...nouvelle(c, e.personneId, e.libelle, date, r), origine: e.origine });
  }
  return suite;
}

export function decider(d: Donnees, id: string, decision: 'confirmee' | 'rompue', le: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (!e.decisionAvant) throw new Error('Choisissez une période d’essai.');
  if (!dateValide(le)) throw new Error('Indiquez une date de décision valide.');
  if (decision === 'rompue' && le > e.date) throw new Error('La date de rupture ne peut pas dépasser la fin de l’essai.');
  const texte = decision === 'confirmee' ? 'Embauche confirmée' : 'Période d’essai rompue';
  return enregistrer(d, { ...e, statut: 'fait', realiseeLe: le }, texte + ' le ' + dateFr(le) + '.', c);
}

export function renouvelerEssai(d: Donnees, id: string, nouvelleFin: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  const p = personne(d, e.personneId);
  if (e.regleId !== 'essai-cdi' || p.contrat !== 'CDI' || !p.categorie)
    throw new Error('Seule une période d’essai en CDI peut être renouvelée.');
  if (e.essaiRenouvele) throw new Error('Cette période d’essai a déjà été renouvelée.');
  if (c.aujourdhui > e.date) throw new Error('Cet essai est terminé et ne peut plus être renouvelé.');
  if (!dateValide(nouvelleFin) || nouvelleFin <= e.date)
    throw new Error('La nouvelle fin doit être postérieure à la fin actuelle.');
  const ajout = convention(d, p)?.renouvellement;
  if (ajout === 'non') throw new Error('La convention ne permet pas de renouveler cet essai.');
  if (ajout) {
    const maximum = ajout.unite === 'mois' ? finEnMois(ajouterJours(e.date, 1), ajout.valeur) : ajouterJours(e.date, ajout.valeur);
    if (nouvelleFin > maximum) throw new Error('La nouvelle fin dépasse la durée prévue par la convention.');
  }
  // Code du travail, article L1221-21. Le dernier jour est inclus.
  const mois = { 'ouvrier-employe': 4, 'technicien-maitrise': 6, cadre: 8 }[p.categorie];
  const plafond = ajouterJours(finEnMois(p.dateEntree, mois), p.suspension ?? 0);
  if (nouvelleFin > plafond) throw new Error('La nouvelle fin dépasse le plafond légal de la période d’essai.');
  return enregistrer(d, { ...e, date: nouvelleFin, dateCalculee: nouvelleFin, essaiRenouvele: true, ajusteeManuellement: false },
    'Période d’essai renouvelée jusqu’au ' + dateFr(nouvelleFin) + '.', c);
}

export function aTraiter(d: Donnees): EcheanceSuivie[] {
  const archives = new Set(d.personnes.filter(p => p.archivee).map(p => p.id));
  return d.echeances.filter(e => (e.statut === 'a-faire' || e.statut === 'reporte')
    && (e.personneId === null || !archives.has(e.personneId))).sort((a, b) => a.date.localeCompare(b.date));
}

export function essaisADecider(d: Donnees, aujourdhui: DateIso): EcheanceSuivie[] {
  const fin = ajouterJours(aujourdhui, 30);
  return aTraiter(d).filter(e => e.decisionAvant !== null && e.decisionAvant <= fin)
    .sort((a, b) => a.decisionAvant!.localeCompare(b.decisionAvant!));
}
