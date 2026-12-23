import { ajouterAnnees, ajouterJours, ajouterMois, verifierDate, type DateIso } from './dates';
import { ajouterJoursOuvrables, type Calendrier } from './feries';
import { finEssaiCdd, finEssaiCdi } from './essai';

export type Fiche = Record<string, string | undefined>;
export interface Decalage { valeur: number; unite: 'jours' | 'ouvrables' | 'mois' | 'annees' }
export type Calcul =
  | { type: 'decalage'; depart: string; decalage: Decalage; sens: 'avant' | 'apres' }
  | { type: 'essai-cdi' }                                   // dateEntree, categorie
  | { type: 'essai-cdd' }                                   // dateEntree, dateFinContrat
  | { type: 'fin-annee-age'; depart: string; age: number }; // 31/12 de l'année des N ans
export type Repetition =
  | { type: 'aucune' }
  | { type: 'fixe' | 'apres-realisation'; intervalle: Decalage };
export interface Regle {
  id: string;
  libelle: string;
  prioritaire?: boolean;
  calcul: Calcul;
  conditions: { champ: string; valeurs: string[] }[];       // toutes doivent être vraies
  repetition: Repetition;
}

export function appliquerDecalage(d: DateIso, dec: Decalage, sens: 'avant' | 'apres', cal: Calendrier): DateIso {
  const n = sens === 'avant' ? -dec.valeur : dec.valeur;
  switch (dec.unite) {
    case 'jours': return ajouterJours(d, n);
    case 'ouvrables': return ajouterJoursOuvrables(d, n, cal);
    case 'mois': return ajouterMois(d, n);
    case 'annees': return ajouterAnnees(d, n);
  }
}

export function calculerEcheance(regle: Regle, fiche: Fiche, cal: Calendrier): DateIso | null {
  for (const { champ, valeurs } of regle.conditions) {
    const valeur = fiche[champ];
    if (valeur === undefined || !valeurs.includes(valeur)) return null;
  }

  const { calcul } = regle;
  const depart = fiche['depart' in calcul ? calcul.depart : 'dateEntree'];
  const debut = depart ? verifierDate(depart) : null;
  if (calcul.type === 'essai-cdd') {
    const fin = fiche.dateFinContrat && verifierDate(fiche.dateFinContrat);
    return debut && fin ? finEssaiCdd(debut, fin) : null;
  }
  if (!debut) return null;

  switch (calcul.type) {
    case 'decalage':
      return appliquerDecalage(debut, calcul.decalage, calcul.sens, cal);
    case 'fin-annee-age':
      return ajouterAnnees(debut, calcul.age).slice(0, 4) + '-12-31';
    case 'essai-cdi': {
      const { categorie } = fiche;
      if (categorie !== 'ouvrier-employe' && categorie !== 'technicien-maitrise' && categorie !== 'cadre') return null;
      return finEssaiCdi(debut, categorie);
    }
  }
}
