import { expect, test } from 'vitest';
import { ajouterJoursOuvrables, CALENDRIER_OUVRABLE, joursFeries } from '../src/moteur/feries';

test('fériés 2027', () => {
  expect(joursFeries(2027, false)).toEqual([
    '2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-08', '2027-05-17',
    '2027-07-14', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25',
  ]);
});
test('Alsace-Moselle ajoute le Vendredi saint et le 26 décembre', () => {
  const f = joursFeries(2027, true);
  expect(f).toHaveLength(13);
  expect(f).toContain('2027-03-26');
  expect(f).toContain('2027-12-26');
});
test('jours ouvrables', () => {
  // vendredi + 2 : samedi compte, dimanche et lundi de Pâques non
  expect(ajouterJoursOuvrables('2027-03-26', 2, CALENDRIER_OUVRABLE)).toBe('2027-03-30');
  expect(ajouterJoursOuvrables('2027-03-30', -2, CALENDRIER_OUVRABLE)).toBe('2027-03-26');
  expect(ajouterJoursOuvrables('2026-12-31', 1, CALENDRIER_OUVRABLE)).toBe('2027-01-02');
});
test('samedi non travaillé', () => {
  const cal = { joursNonTravailles: [0, 6], alsaceMoselle: false };
  expect(ajouterJoursOuvrables('2027-03-26', 2, cal)).toBe('2027-03-31');
});
test('refuse une semaine entière non travaillée', () => {
  const cal = { joursNonTravailles: [0, 1, 2, 3, 4, 5, 6], alsaceMoselle: false };
  expect(() => ajouterJoursOuvrables('2027-03-26', 1, cal)).toThrow();
});
