import { expect, test } from 'vitest';
import { dateFr, delaiEnMots, horodatage, jourEtDate, jourJournal, effetEnMots, phraseDuJour, phraseRegle, semaines } from '../src/interface/textes';
import { CATALOGUE } from '../src/donnees/catalogue';
import { donneesVides } from '../src/donnees/modele';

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
  expect(dateFr('2027-01-01')).toBe('01/01/2027');
  expect(jourEtDate('2026-12-23')).toBe('Mercredi 23/12/2026');
  expect(horodatage(new Date(2027, 0, 1, 0, 5))).toBe('01-01-2027 00h05');
});

test('le journal affiche le jour local, même autour de minuit', () => {
  for (const heure of [0, 23]) {
    const instant = new Date(2027, 0, 1, heure, 30);
    expect(jourJournal(instant.toISOString())).toBe('01/01/2027');
  }
});

test('les règles se lisent en français', () => {
  const d = donneesVides('jeu');
  const phrase = (id: string) => phraseRegle(CATALOGUE.find(t => t.id === id)!, d).replaceAll('’', "'");
  expect(phrase('visite')).toBe("3 mois après la date d'entrée, puis tous les 5 ans, hors suivi renforcé");
  expect(phrase('entretien')).toBe("1 an après la date d'entrée, puis tous les 4 ans");
  expect(phrase('remise-cdd')).toBe("2 jours ouvrables après la date d'entrée, pour les CDD");
  expect(phrase('fin-cdd')).toBe('À la fin de contrat, pour les CDD');
  expect(phrase('autorisation')).toBe("2 mois avant la fin d'autorisation de travail");
  expect(phrase('intermediaire')).toBe('2 ans après « Suivi médical renforcé », en suivi renforcé');
  expect(phrase('mi-carriere')).toBe("Avant la fin de l'année des 45 ans");
});
test('l’effet d’un changement se lit en français', () => {
  expect(effetEnMots({ creees: 2, recalculees: 8, retirees: 1 })).toBe('2 échéances à ajouter, 8 à recalculer, 1 à retirer');
  expect(effetEnMots({ creees: 0, recalculees: 1, retirees: 0 })).toBe('1 échéance à recalculer');
  expect(effetEnMots({ creees: 0, recalculees: 0, retirees: 0 })).toBe('');
});

// Aucun écran ne doit reconstruire une date à sa façon.
test('les écrans n’affichent les dates que par dateFr', () => {
  const sources = import.meta.glob('../src/interface/*.svelte', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
  expect(Object.keys(sources).length).toBeGreaterThan(15);
  for (const [fichier, texte] of Object.entries(sources)) expect(texte, fichier).not.toMatch(/janv\.|févr\.|slice\(0, ?4\)|split\('-'\)/);
});
