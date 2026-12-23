import type { Calcul, Decalage, Repetition } from '../moteur/regles';
import type { Rubrique, TypeEcheance } from './modele';

// Règles fournies. Sources vérifiées le 23/12/2026, à faire relire par un juriste avant diffusion.
// Augmenter versionModele quand une règle change : les règles adaptées par l'utilisateur ne sont jamais remplacées.
export const RUBRIQUES_FOURNIES: readonly Rubrique[] = [
  { id: 'finAutorisation', nom: 'Fin d’autorisation de travail', type: 'date', masquee: false },
  { id: 'suiviRenforce', nom: 'Suivi médical renforcé (lié au poste)', type: 'oui-non', masquee: false },
];

const n = (valeur: number, unite: Decalage['unite']): Decalage => ({ valeur, unite });
const apresEntree = (decalage: Decalage): Calcul => ({ type: 'decalage', depart: 'dateEntree', decalage, sens: 'apres' });
const jamais: Repetition = { type: 'aucune' };
const cdd = { champ: 'contrat', valeurs: ['CDD'] };
const renforce = { champ: 'suiviRenforce', valeurs: ['oui'] };

function type(id: string, groupe: string, libelle: string, calcul: Calcul, source: string,
  reste: Partial<TypeEcheance> = {}): TypeEcheance {
  return { id, groupe, libelle, calcul, conditions: [], repetition: jamais, alertes: [30, 7], actions: [],
    source, verifieeLe: '2026-12-23', versionModele: 1, ...reste };
}

export const CATALOGUE: readonly TypeEcheance[] = [
  type('essai-cdi', 'Contrat', 'Fin de période d’essai CDI', { type: 'essai-cdi' }, 'Code du travail, art. L1221-19 à L1221-25',
    { prioritaire: true, conditions: [{ champ: 'contrat', valeurs: ['CDI'] }],
      actions: ['Recueillir l’avis du responsable', 'Informer la personne de la décision'] }),
  type('essai-cdd', 'Contrat', 'Fin de période d’essai CDD', { type: 'essai-cdd' }, 'Code du travail, art. L1242-10 et L1221-25',
    { prioritaire: true, conditions: [cdd],
      actions: ['Recueillir l’avis du responsable', 'Informer la personne de la décision'] }),
  type('remise-cdd', 'Contrat', 'Remise du contrat CDD', apresEntree(n(2, 'ouvrables')), 'Code du travail, art. L1242-13',
    { conditions: [cdd], alertes: [], actions: ['Remettre le contrat signé'] }),
  type('fin-cdd', 'Contrat', 'Fin de CDD', { type: 'decalage', depart: 'dateFinContrat', decalage: n(0, 'jours'), sens: 'apres' },
    'Date de fin prévue au contrat', { conditions: [cdd], alertes: [60, 30],
      actions: ['Décider de la suite avec le responsable', 'Préparer les documents de fin de contrat'] }),
  type('visite', 'Santé au travail', 'Visite d’information et de prévention', apresEntree(n(3, 'mois')),
    'Code du travail, art. R4624-10 et R4624-16', { conditions: [{ ...renforce, sauf: true }],
      repetition: { type: 'apres-realisation', intervalle: n(5, 'annees') },
      actions: ['Prendre rendez-vous', 'Classer l’attestation de suivi'] }),
  type('renforce', 'Santé au travail', 'Suivi médical renforcé', apresEntree(n(4, 'annees')), 'Code du travail, art. R4624-28',
    { conditions: [renforce], repetition: { type: 'apres-realisation', intervalle: n(4, 'annees') }, alertes: [60, 30],
      actions: ['Prendre rendez-vous avec le médecin du travail', 'Classer l’avis'] }),
  type('intermediaire', 'Santé au travail', 'Visite intermédiaire du suivi renforcé',
    { type: 'apres-autre', regleId: 'renforce', decalage: n(2, 'annees') }, 'Code du travail, art. R4624-28',
    { conditions: [renforce], alertes: [30], actions: ['Prendre rendez-vous'] }),
  type('mi-carriere', 'Santé au travail', 'Visite de mi-carrière', { type: 'fin-annee-age', depart: 'dateNaissance', age: 45 },
    'Code du travail, art. L4624-2-2', { alertes: [90, 30], actions: ['Prendre rendez-vous'] }),
  type('entretien', 'Parcours professionnel', 'Entretien de parcours professionnel', apresEntree(n(1, 'annees')),
    'Code du travail, art. L6315-1', { repetition: { type: 'apres-realisation', intervalle: n(4, 'annees') }, alertes: [60, 30],
      actions: ['Convoquer la personne', 'Remettre une copie du compte rendu'] }),
  type('entretien-mi-carriere', 'Parcours professionnel', 'Entretien après la visite de mi-carrière',
    { type: 'apres-autre', regleId: 'mi-carriere', decalage: n(2, 'mois') }, 'Code du travail, art. L6315-1, IV',
    { alertes: [30], actions: ['Convoquer la personne', 'Remettre une copie du compte rendu'] }),
  type('etat-des-lieux', 'Parcours professionnel', 'État des lieux récapitulatif', apresEntree(n(8, 'annees')),
    'Code du travail, art. L6315-1, II', { repetition: { type: 'fixe', intervalle: n(8, 'annees') }, alertes: [90, 30],
      actions: ['Vérifier les entretiens et les formations', 'Remettre une copie du document'] }),
  type('autorisation', 'Titres et habilitations', 'Renouvellement d’autorisation de travail',
    { type: 'decalage', depart: 'finAutorisation', decalage: n(2, 'mois'), sens: 'avant' }, 'Code du travail, art. R5221-32',
    { actions: ['Réunir les pièces', 'Déposer la demande'] }),
];
