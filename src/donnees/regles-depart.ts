import type { Regle } from '../moteur/regles';

export const REGLES_DEPART: Regle[] = [
  // Code du travail, articles L1221-19 et L1221-22.
  {
    id: 'essai-cdi', libelle: 'Fin de période d’essai CDI', prioritaire: true,
    calcul: { type: 'essai-cdi' }, conditions: [{ champ: 'contrat', valeurs: ['CDI'] }],
    repetition: { type: 'aucune' },
  },
  // Code du travail, article L1242-10.
  {
    id: 'essai-cdd', libelle: 'Fin de période d’essai CDD', prioritaire: true,
    calcul: { type: 'essai-cdd' }, conditions: [{ champ: 'contrat', valeurs: ['CDD'] }],
    repetition: { type: 'aucune' },
  },
  // Code du travail, article R4624-10.
  {
    id: 'visite', libelle: 'Visite d’information et de prévention', conditions: [],
    calcul: { type: 'decalage', depart: 'dateEntree', sens: 'apres', decalage: { valeur: 3, unite: 'mois' } },
    repetition: { type: 'aucune' },
  },
  // Code du travail, article L6315-1.
  {
    id: 'entretien', libelle: 'Entretien de parcours professionnel', conditions: [],
    calcul: { type: 'decalage', depart: 'dateEntree', sens: 'apres', decalage: { valeur: 1, unite: 'annees' } },
    repetition: { type: 'apres-realisation', intervalle: { valeur: 4, unite: 'annees' } },
  },
];
