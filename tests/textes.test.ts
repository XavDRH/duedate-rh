import { expect, test } from 'vitest';
import { court, delaiEnMots, phraseDuJour, semaines } from '../src/interface/textes';

test.each([
  [-14, '14 jours de retard'], [-1, '1 jour de retard'], [0, "aujourd'hui"], [1, 'demain'], [5, 'dans 5 jours'],
] as const)('délai de %i jours', (jours, texte) => expect(delaiEnMots(jours)).toBe(texte));

test.each([
  [3, 2, 1, "3 périodes d'essai à décider, 2 échéances en retard"],
  [0, 2, 3, '2 échéances en retard, 3 dans les 7 jours'],
  [1, 0, 4, "1 période d'essai à décider"],
  [0, 0, 1, '1 échéance dans les 7 jours'],
  [0, 0, 0, 'Tout est à jour'],
] as const)('phrase pour %i essais, %i retards et %i échéances proches', (essais, retards, proches, texte) => {
  expect(phraseDuJour(essais, retards, proches)).toBe(texte);
});

test('les semaines commencent le lundi et portent le mois du jeudi', () => {
  expect(semaines('2026-12-23', 3)).toEqual([
    { debut: '2026-12-21', mois: 'Décembre' },
    { debut: '2026-12-28', mois: 'Décembre' },
    { debut: '2027-01-04', mois: 'Janvier' },
  ]);
  expect(semaines('2027-01-03', 1)[0]?.debut).toBe('2026-12-28');
  expect(court('2027-01-01')).toBe('1er janv.');
  expect(court('2026-12-24')).toBe('24 déc.');
});

import { jourJournal } from '../src/interface/textes';

test('le journal affiche le jour local, même autour de minuit', () => {
  for (const heure of [0, 23]) {
    const instant = new Date(2027, 0, 1, heure, 30);
    expect(jourJournal(instant.toISOString())).toBe('1er janv.');
  }
});
