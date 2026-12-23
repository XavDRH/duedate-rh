import { expect, test } from 'vitest';
import { ajouterAnnees, ajouterJours, ajouterMois, ecartJours, verifierDate } from '../src/moteur/dates';

test('refuse les dates impossibles ou mal formées', () => {
  for (const d of ['2027-02-30', '2027-13-01', '01/09/2026', '']) {
    expect(() => verifierDate(d)).toThrow('Date invalide');
  }
  expect(verifierDate('2028-02-29')).toBe('2028-02-29');
});
test('toute fonction refuse une date invalide', () => {
  expect(() => ajouterJours('2027-02-30', 1)).toThrow('Date invalide');
});
test('décalages', () => {
  expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
  expect(ajouterJours('2027-03-27', 2)).toBe('2027-03-29'); // heure d'été
  expect(ajouterMois('2027-01-31', 1)).toBe('2027-02-28');
  expect(ajouterMois('2027-03-31', -1)).toBe('2027-02-28');
  expect(ajouterMois('2026-11-15', 3)).toBe('2027-02-15');
  expect(ajouterAnnees('2028-02-29', 1)).toBe('2029-02-28');
  expect(ecartJours('2026-12-30', '2027-01-02')).toBe(3);
});
