import { expect, test } from 'vitest';
import { CALENDRIER_OUVRABLE as cal } from '../src/moteur/feries';
import { calculerEcheance, type Calcul, type Regle } from '../src/moteur/regles';

const regle = (calcul: Calcul, conditions: Regle['conditions'] = []): Regle =>
  ({ id: 'r', libelle: 'Test', calcul, conditions, repetition: { type: 'aucune' } });
const apres = (valeur: number, unite: 'jours' | 'ouvrables' | 'mois' | 'annees'): Calcul =>
  ({ type: 'decalage', depart: 'dateEntree', decalage: { valeur, unite }, sens: 'apres' });

test('décalage après et avant', () => {
  expect(calculerEcheance(regle(apres(3, 'mois')), { dateEntree: '2026-09-01' }, cal)).toBe('2026-12-01');
  expect(calculerEcheance(regle(apres(2, 'ouvrables')), { dateEntree: '2027-03-26' }, cal)).toBe('2027-03-30');
  const titre: Calcul = { type: 'decalage', depart: 'finTitre', decalage: { valeur: 2, unite: 'mois' }, sens: 'avant' };
  expect(calculerEcheance(regle(titre), { finTitre: '2027-06-30' }, cal)).toBe('2027-04-30');
});
test('calculs dédiés', () => {
  expect(calculerEcheance(regle({ type: 'essai-cdi' }), { dateEntree: '2026-09-01', categorie: 'cadre' }, cal)).toBe('2026-12-31');
  expect(calculerEcheance(regle({ type: 'essai-cdd' }), { dateEntree: '2027-01-04', dateFinContrat: '2027-03-14' }, cal)).toBe('2027-01-13');
  expect(calculerEcheance(regle({ type: 'fin-annee-age', depart: 'dateNaissance', age: 45 }), { dateNaissance: '1982-05-10' }, cal)).toBe('2027-12-31');
});
test('conditions', () => {
  const r = regle(apres(3, 'mois'), [{ champ: 'contrat', valeurs: ['CDI'] }]);
  expect(calculerEcheance(r, { dateEntree: '2026-09-01', contrat: 'CDD' }, cal)).toBeNull();
  expect(calculerEcheance(r, { dateEntree: '2026-09-01', contrat: 'CDI' }, cal)).toBe('2026-12-01');
});
test('information manquante : pas d’échéance', () => {
  expect(calculerEcheance(regle(apres(3, 'mois')), {}, cal)).toBeNull();
  expect(calculerEcheance(regle(apres(3, 'mois')), { dateEntree: '' }, cal)).toBeNull();
  expect(calculerEcheance(regle({ type: 'essai-cdi' }), { dateEntree: '2026-09-01' }, cal)).toBeNull();
});

test('essai selon la convention et le contrat', () => {
  const essai = regle({ type: 'essai-cdi' });
  const cadre = { dateEntree: '2026-09-01', categorie: 'cadre' };
  expect(calculerEcheance(essai, { ...cadre, essaiConvention: '3 mois' }, cal)).toBe('2026-11-30');
  expect(calculerEcheance(essai, { ...cadre, essaiContrat: '0 jours' }, cal)).toBeNull();
  expect(() => calculerEcheance(essai, { ...cadre, essaiConvention: 'trois' }, cal)).toThrow();
});

test('sauf exclut les valeurs indiquées et accepte une rubrique absente', () => {
  const visite = regle(apres(3, 'mois'), [{ champ: 'renforce', valeurs: ['oui'], sauf: true }]);
  const fiche = { dateEntree: '2026-10-06' };
  expect(calculerEcheance(visite, { ...fiche, renforce: 'oui' }, cal)).toBeNull();
  expect(calculerEcheance(visite, { ...fiche, renforce: 'non' }, cal)).toBe('2027-01-06');
  expect(calculerEcheance(visite, fiche, cal)).toBe('2027-01-06');
});

test('une règle liée attend la réalisation de l’autre échéance', () => {
  const liee = regle({ type: 'apres-autre', regleId: 'visite', decalage: { valeur: 2, unite: 'mois' } });
  expect(calculerEcheance(liee, { dateEntree: '2026-10-06' }, cal)).toBeNull();
});
