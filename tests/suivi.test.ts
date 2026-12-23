import { expect, test } from 'vitest';
import { CALENDRIER_OUVRABLE as cal } from '../src/moteur/feries';
import { classer, prochaineOccurrence, recalculer, type Echeance } from '../src/moteur/suivi';

const quatreAns = { valeur: 4, unite: 'annees' } as const;

test('répétition', () => {
  expect(prochaineOccurrence({ type: 'aucune' }, '2026-09-01', '2026-10-15', cal)).toBeNull();
  expect(prochaineOccurrence({ type: 'fixe', intervalle: quatreAns }, '2026-09-01', '2026-10-15', cal)).toBe('2030-09-01');
  expect(prochaineOccurrence({ type: 'apres-realisation', intervalle: quatreAns }, '2026-09-01', '2026-10-15', cal)).toBe('2030-10-15');
});
test('le recalcul ne touche que les échéances à faire non ajustées', () => {
  const base: Echeance = { date: '2026-12-01', statut: 'a-faire', ajusteeManuellement: false };
  expect(recalculer(base, '2027-01-01').date).toBe('2027-01-01');
  expect(recalculer({ ...base, ajusteeManuellement: true }, '2027-01-01').date).toBe('2026-12-01');
  for (const statut of ['fait', 'reporte', 'sans-objet'] as const) {
    expect(recalculer({ ...base, statut }, '2027-01-01').date).toBe('2026-12-01');
  }
  expect(base.date).toBe('2026-12-01'); // l'objet reçu n'est pas modifié
});
test('classement', () => {
  const j = '2026-12-23';
  expect(classer('2026-12-22', j)).toBe('retard');
  expect(classer('2026-12-23', j)).toBe('7-jours');
  expect(classer('2026-12-30', j)).toBe('7-jours');
  expect(classer('2026-12-31', j)).toBe('30-jours');
  expect(classer('2027-01-22', j)).toBe('30-jours');
  expect(classer('2027-01-23', j)).toBe('plus-tard');
});

test('répétition mensuelle à partir d’un 31, sans dérive', () => {
  const rep = { type: 'fixe', intervalle: { valeur: 1, unite: 'mois' } } as const;
  expect(prochaineOccurrence(rep, '2027-01-31', '2027-01-31', cal, '2027-01-31')).toBe('2027-02-28');
  expect(prochaineOccurrence(rep, '2027-02-28', '2027-02-28', cal, '2027-01-31')).toBe('2027-03-31');
});
test('intervalle nul refusé', () => {
  const rep = { type: 'fixe', intervalle: { valeur: 0, unite: 'mois' } } as const;
  expect(() => prochaineOccurrence(rep, '2027-01-31', '2027-01-31', cal)).toThrow();
});

import type { Regle } from '../src/moteur/regles';
import { premiereOccurrence } from '../src/moteur/suivi';

const aujourdhui = '2026-12-23';
const ancienne = { dateEntree: '2015-03-02' };
const visite: Regle = {
  id: 'visite', libelle: 'Visite', conditions: [], repetition: { type: 'aucune' },
  calcul: { type: 'decalage', depart: 'dateEntree', sens: 'apres', decalage: { valeur: 3, unite: 'mois' } },
};

test('une échéance ponctuelle est suivie à partir du jour même', () => {
  expect(premiereOccurrence(visite, { dateEntree: '2026-10-06' }, cal, aujourdhui)).toBe('2027-01-06');
  expect(premiereOccurrence(visite, { dateEntree: '2026-09-23' }, cal, aujourdhui)).toBe(aujourdhui);
  expect(premiereOccurrence(visite, ancienne, cal, aujourdhui)).toBeNull();
});

test('l’état des lieux suit les multiples de huit ans, aujourd’hui inclus', () => {
  const huitAns = { valeur: 8, unite: 'annees' } as const;
  const bilan: Regle = {
    ...visite, calcul: { type: 'decalage', depart: 'dateEntree', sens: 'apres', decalage: huitAns },
    repetition: { type: 'fixe', intervalle: huitAns },
  };
  expect(premiereOccurrence(bilan, ancienne, cal, aujourdhui)).toBe('2031-03-02');
  expect(premiereOccurrence(bilan, { dateEntree: '2010-12-23' }, cal, aujourdhui)).toBe(aujourdhui);
});

test('seul un dernier entretien connu peut créer un retard', () => {
  const entretien: Regle = {
    ...visite, repetition: { type: 'apres-realisation', intervalle: quatreAns },
    calcul: { type: 'decalage', depart: 'dateEntree', sens: 'apres', decalage: { valeur: 1, unite: 'annees' } },
  };
  expect(premiereOccurrence(entretien, ancienne, cal, aujourdhui)).toBeNull();
  expect(premiereOccurrence(entretien, ancienne, cal, aujourdhui, '2024-03-14')).toBe('2028-03-14');
  expect(premiereOccurrence(entretien, ancienne, cal, aujourdhui, '2020-05-04')).toBe('2024-05-04');
  entretien.conditions = [{ champ: 'contrat', valeurs: ['CDI'] }];
  expect(premiereOccurrence(entretien, ancienne, cal, aujourdhui, '2020-05-04')).toBeNull();
});

test('une règle liée ne démarre pas depuis la fiche', () => {
  const calcul = { type: 'apres-autre', regleId: 'visite', decalage: quatreAns } as const;
  expect(premiereOccurrence({ ...visite, calcul }, ancienne, cal, aujourdhui)).toBeNull();
});
