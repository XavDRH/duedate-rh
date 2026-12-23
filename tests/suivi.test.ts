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
