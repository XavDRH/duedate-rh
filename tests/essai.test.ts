import { expect, test } from 'vitest';
import { finEssaiCdd, finEssaiCdi } from '../src/moteur/essai';

test('CDI par catégorie', () => {
  expect(finEssaiCdi('2026-09-01', 'ouvrier-employe')).toBe('2026-10-31');
  expect(finEssaiCdi('2026-09-01', 'technicien-maitrise')).toBe('2026-11-30');
  expect(finEssaiCdi('2026-09-01', 'cadre')).toBe('2026-12-31');
});
test('CDI commencé en fin de mois', () => {
  expect(finEssaiCdi('2026-12-31', 'ouvrier-employe')).toBe('2027-02-28');
});
test('CDD', () => {
  expect(finEssaiCdd('2027-01-04', '2027-03-14')).toBe('2027-01-13'); // 10 semaines : 10 jours
  expect(finEssaiCdd('2027-01-04', '2027-07-03')).toBe('2027-01-17'); // 6 mois : 14 jours
  expect(finEssaiCdd('2027-01-04', '2028-01-03')).toBe('2027-02-03'); // 1 an : 1 mois
});
test('CDD trop court ou incohérent', () => {
  expect(finEssaiCdd('2027-01-04', '2027-01-08')).toBeNull();
  expect(() => finEssaiCdd('2027-01-04', '2027-01-01')).toThrow();
});

import { dateLimiteDecision } from '../src/moteur/essai';

test('date limite de décision', () => {
  expect(dateLimiteDecision('2026-09-01', '2026-10-31')).toBe('2026-10-17'); // 2 mois : 14 jours
  expect(dateLimiteDecision('2026-12-01', '2027-03-31')).toBe('2027-02-28'); // 4 mois : 1 mois dès 3 mois de présence
  expect(dateLimiteDecision('2026-11-30', '2026-12-29')).toBe('2026-12-27'); // CDD : 2 jours
  expect(dateLimiteDecision('2027-01-04', '2027-01-13')).toBe('2027-01-11'); // moins de 8 jours : 1 jour
  expect(dateLimiteDecision('2027-01-04', '2027-01-06')).toBe('2027-01-06'); // essai très court
  expect(() => dateLimiteDecision('2027-01-04', '2027-01-01')).toThrow();
});

import { calculerEssai } from '../src/moteur/essai';

test('la durée la plus courte s’applique', () => {
  const base = { debut: '2026-09-01', contrat: 'CDI', categorie: 'cadre' } as const;
  expect(calculerEssai(base)).toEqual({ fin: '2026-12-31', base: 'loi', finLegale: '2026-12-31' });
  expect(calculerEssai({ ...base, convention: { valeur: 3, unite: 'mois' } })).toEqual({ fin: '2026-11-30', base: 'convention', finLegale: '2026-12-31' });
  expect(calculerEssai({ ...base, convention: { valeur: 6, unite: 'mois' } })?.base).toBe('loi'); // plus long : sans effet
  expect(calculerEssai({ ...base, convention: { valeur: 3, unite: 'mois' }, auContrat: { valeur: 45, unite: 'jours' } })).toMatchObject({ fin: '2026-10-15', base: 'contrat' });
  expect(calculerEssai({ ...base, auContrat: { valeur: 0, unite: 'jours' } })).toBeNull();
  expect(calculerEssai({ ...base, suspension: 10 })?.fin).toBe('2027-01-10');
  expect(() => calculerEssai({ ...base, suspension: -1 })).toThrow();
});
test('CDD raccourci par le contrat', () => {
  const cdd = { debut: '2027-01-04', contrat: 'CDD', finContrat: '2027-07-03' } as const;
  expect(calculerEssai(cdd)?.fin).toBe('2027-01-17');
  expect(calculerEssai({ ...cdd, auContrat: { valeur: 7, unite: 'jours' } })).toMatchObject({ fin: '2027-01-10', base: 'contrat' });
});
