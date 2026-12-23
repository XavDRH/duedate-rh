import { beforeEach, expect, test } from 'vitest';
import {
  ajouterPersonne, ajusterDate, cocherAction, marquerFaite, mesurerEffet, modifierPersonne, rafraichir, reporter, type SaisiePersonne,
} from '../src/donnees/actions';
import { donneesVides, lireDonnees, typeDe, type Donnees, type TypeEcheance } from '../src/donnees/modele';
import {
  activerType, creerRetour, enregistrerRubriques, enregistrerType, modifierReglages, retablirType, supprimerType,
  verifierType, visiteRepriseRequise,
} from '../src/donnees/reglages';

let n = 0;
const c = { aujourdhui: '2026-12-23', maintenant: '2026-12-23T12:00:00Z', nouvelId: () => 'x' + ++n };
const base: SaisiePersonne = { nom: 'Durand', prenom: 'Lina', contrat: 'Autre', dateEntree: '2026-12-01' };
const avec = (...saisies: Partial<SaisiePersonne>[]) =>
  saisies.reduce<Donnees>((d, s) => ajouterPersonne(d, { ...base, ...s }, c), donneesVides('jeu'));
const dates = (d: Donnees, regleId: string) => d.echeances.filter(e => e.regleId === regleId).map(e => e.date);
const modifiee = (d: Donnees, id: string, reste: Partial<TypeEcheance>) => ({ ...typeDe(d, id)!, ...reste });
const visite = (valeur: number) => ({ type: 'decalage', depart: 'dateEntree', decalage: { valeur, unite: 'mois' }, sens: 'apres' }) as const;
beforeEach(() => { n = 0; });

test('changer une règle ne recalcule que les échéances à faire non ajustées', () => {
  let d = avec({}, { nom: 'B' }, { nom: 'C' }, { nom: 'D' });
  const v = d.echeances.filter(e => e.regleId === 'visite');
  d = marquerFaite(d, v[0]!.id, '2026-12-20', c);
  d = ajusterDate(d, v[1]!.id, '2027-02-10', c);
  d = reporter(d, v[2]!.id, '2027-04-01', 'Absence', c);
  const suite = enregistrerType(d, modifiee(d, 'visite', { calcul: visite(2) }), c);
  expect(mesurerEffet(d, suite)).toEqual({ creees: 0, recalculees: 1, retirees: 0 });
  expect(dates(suite, 'visite').sort()).toEqual(['2027-02-01', '2027-02-10', '2027-03-01', '2027-04-01', '2031-12-20']);
  expect(suite.echeances.find(e => e.id === v[1]!.id)?.dateCalculee).toBe('2027-02-01');
  expect(dates(retablirType(suite, 'visite', c), 'visite')).toContain('2027-03-01');
  lireDonnees(JSON.parse(JSON.stringify(suite)));
});
test('un nouvel intervalle déplace l’échéance née de la précédente', () => {
  let d = avec({});
  d = marquerFaite(d, d.echeances.find(e => e.regleId === 'entretien')!.id, '2026-12-22', c);
  const suite = enregistrerType(d, modifiee(d, 'entretien', { repetition: { type: 'apres-realisation', intervalle: { valeur: 2, unite: 'annees' } } }), c);
  expect(dates(suite, 'entretien')).toEqual(['2027-12-01', '2028-12-22']);
});
test('désactiver puis réactiver une règle', () => {
  const d = avec({}, { nom: 'B' });
  const faite = marquerFaite(d, d.echeances.find(e => e.regleId === 'visite')!.id, c.aujourdhui, c);
  const sans = activerType(faite, 'visite', false, c);
  expect(dates(sans, 'visite')).toEqual(['2027-03-01']); // l’échéance traitée reste
  expect(dates(activerType(sans, 'visite', true, c), 'visite').sort()).toEqual(['2027-03-01', '2027-03-01', '2031-12-23']);
});
test('salarié en poste : la dernière date connue crée un vrai retard', () => {
  let d = avec({ dateEntree: '2015-03-02', dernieres: { entretien: '2020-05-04', visite: '2023-05-02' } });
  expect(dates(d, 'entretien')).toEqual(['2024-05-04']);
  expect(dates(d, 'visite')).toEqual(['2028-05-02']);
  expect(dates(d, 'etat-des-lieux')).toEqual(['2031-03-02']);
  const id = d.personnes[0]!.id;
  d = modifierPersonne(d, id, { ...base, dateEntree: '2015-03-02', dernieres: { entretien: '2024-03-14' } }, c);
  expect(dates(d, 'entretien')).toEqual(['2028-03-14']);
  d = modifierPersonne(d, id, { ...base, dateEntree: '2015-03-02', dernieres: {} }, c);
  expect(dates(d, 'entretien')).toEqual([]);
});
test('une dernière date impossible est refusée', () => {
  expect(() => avec({ dernieres: { entretien: '2027-01-01' } })).toThrow('futur');
  expect(() => avec({ dernieres: { entretien: '2020-01-01' } })).toThrow('entrée');
});
test('l’état des lieux en retard reste suivi quand la fiche est modifiée', () => {
  const d = avec({ dateEntree: '2018-12-30' });
  expect(dates(d, 'etat-des-lieux')).toEqual(['2026-12-30']);
  const plusTard = { ...c, aujourdhui: '2027-02-01' };
  const s = { ...base, dateEntree: '2018-12-30', service: 'Atelier' };
  expect(dates(modifierPersonne(d, d.personnes[0]!.id, s, plusTard), 'etat-des-lieux')).toEqual(['2026-12-30']);
  expect(dates(modifierPersonne(d, d.personnes[0]!.id, { ...s, dateEntree: '2019-01-15' }, plusTard), 'etat-des-lieux')).toEqual(['2027-01-15']);
});
test('l’entretien suit la visite de mi-carrière, une seule fois', () => {
  let d = avec({ dateNaissance: '1982-05-10', dateEntree: '2015-03-02' });
  const v = d.echeances.find(e => e.regleId === 'mi-carriere')!;
  expect(v.date).toBe('2027-12-31');
  d = marquerFaite(d, v.id, '2027-03-10', { ...c, aujourdhui: '2027-03-10' });
  expect(dates(d, 'entretien-mi-carriere')).toEqual(['2027-05-10']);
  expect(dates(rafraichir(d, c), 'entretien-mi-carriere')).toEqual(['2027-05-10']);
});
test('le suivi renforcé remplace la visite d’information', () => {
  let d = avec({});
  d = modifierPersonne(d, d.personnes[0]!.id, { ...base, rubriques: { suiviRenforce: 'oui' } }, c);
  expect(dates(d, 'visite')).toEqual([]);
  expect(dates(d, 'renforce')).toEqual(['2030-12-01']);
  d = modifierPersonne(d, d.personnes[0]!.id, { ...base, dateEntree: '2020-01-06', rubriques: { suiviRenforce: 'oui' }, dernieres: { renforce: '2025-06-10' } }, c);
  expect(dates(d, 'renforce')).toEqual(['2029-06-10']);
  expect(dates(d, 'intermediaire')).toEqual(['2027-06-10']);
});
test('règle et rubrique créées par l’utilisateur', () => {
  let d = enregistrerRubriques(avec({}), [...donneesVides('x').rubriques, { id: 'permis', nom: 'Fin du permis', type: 'date', masquee: false }], c);
  d = modifierPersonne(d, d.personnes[0]!.id, { ...base, rubriques: { permis: '2027-09-30' } }, c);
  const permis: TypeEcheance = { id: 'r1', groupe: 'Mes règles', libelle: 'Permis', conditions: [], repetition: { type: 'aucune' }, alertes: [30],
    actions: ['Demander une copie'], calcul: { type: 'decalage', depart: 'permis', decalage: { valeur: 3, unite: 'mois' }, sens: 'avant' } };
  d = enregistrerType(d, permis, c);
  expect(dates(d, 'r1')).toEqual(['2027-06-30']);
  expect(d.echeances.at(-1)?.actions).toEqual([{ texte: 'Demander une copie', faite: false }]);
  const sansPermis = d.rubriques.filter(r => r.id !== 'permis');
  expect(() => enregistrerRubriques(d, sansPermis, c)).toThrow('« Permis »');
  expect(() => enregistrerRubriques(d, [...sansPermis, { id: 'permis', nom: 'Fin du permis', type: 'texte', masquee: false }], c)).toThrow('« Permis »');
  const faite = marquerFaite(d, d.echeances.find(e => e.regleId === 'r1')!.id, c.aujourdhui, c);
  const sans = supprimerType(faite, 'r1', c);
  expect(dates(sans, 'r1')).toEqual(['2027-06-30']);
  expect(enregistrerRubriques(sans, sansPermis, c).personnes[0]!.rubriques).toEqual({});
  lireDonnees(JSON.parse(JSON.stringify(sans)));
  expect(() => supprimerType(d, 'visite', c)).toThrow('désactive');
});
test('changer le type d’une rubrique remplie est refusé sans perte', () => {
  const texte = { id: 'badge', nom: 'Badge', type: 'texte', masquee: false } as const;
  let d = enregistrerRubriques(avec({}), [...donneesVides('x').rubriques, texte], c);
  d = modifierPersonne(d, d.personnes[0]!.id, { ...base, rubriques: { badge: 'A12' } }, c);
  expect(() => enregistrerRubriques(d, [...donneesVides('x').rubriques, { ...texte, type: 'date' }], c)).toThrow('Badge');
  expect(d.personnes[0]!.rubriques.badge).toBe('A12');
});
test('règles refusées avec une explication', () => {
  const d = avec({});
  expect(verifierType(modifiee(d, 'fin-cdd', { conditions: [{ champ: 'contrat', valeurs: [] }] }), d)).toHaveProperty('contrat');
  expect(verifierType(modifiee(d, 'visite', { libelle: 'fin de cdd' }), d)).toHaveProperty('libelle');
  expect(verifierType(modifiee(d, 'visite', { calcul: visite(1.5) }), d)).toHaveProperty('calcul');
  expect(() => enregistrerType(d, modifiee(d, 'essai-cdi', { calcul: visite(1) }), c)).toThrow('Mon entreprise');
});
test('les situations de reprise suivent l’article R4624-31', () => {
  const non = { maternite: false, maladiePro: false, accident30: false, autre60: false, dispense: false };
  expect(visiteRepriseRequise(non)).toBe(false);
  for (const cas of ['maternite', 'maladiePro', 'accident30', 'autre60']) {
    expect(visiteRepriseRequise({ ...non, [cas]: true })).toBe(true);
    expect(visiteRepriseRequise({ ...non, [cas]: true, dispense: true })).toBe(false);
  }
});
test('le retour d’absence n’enregistre aucun motif', () => {
  const d = avec({ dateEntree: '2020-01-06', dernieres: { entretien: '2024-03-14' } });
  const id = d.personnes[0]!.id;
  const suite = creerRetour(d, id, { reprise: '2027-01-11', visite: true, entretien: true }, c);
  expect(suite.echeances.slice(-2).map(e => [e.libelle, e.date])).toEqual([['Visite de reprise', '2027-01-19'], ['Entretien au retour d’absence', '2027-01-11']]);
  expect(JSON.stringify(suite)).not.toMatch(/matern|maladie|accident/i);
  const recent = modifierPersonne(d, id, { ...base, dateEntree: '2020-01-06', dernieres: { entretien: '2026-06-01' } }, c);
  expect(() => creerRetour(recent, id, { reprise: '2027-01-11', visite: false, entretien: true }, c)).toThrow('Aucune échéance');
});
test('les fériés d’Alsace-Moselle recalculent les jours ouvrables', () => {
  const d = avec({ contrat: 'CDD', dateEntree: '2026-12-24', dateFinContrat: '2027-06-30' });
  expect(dates(d, 'remise-cdd')).toEqual(['2026-12-28']); // 25 férié, 26 samedi, 27 dimanche
  const suite = modifierReglages(d, { ...d.reglages, alsaceMoselle: true }, c);
  expect(dates(suite, 'remise-cdd')).toEqual(['2026-12-29']);
  expect(() => modifierReglages(d, { ...d.reglages, joursNonTravailles: [0, 1, 2, 3, 4, 5, 6] }, c)).toThrow('au moins un jour');
});
test('rafraîchir ne change rien deux fois de suite', () => {
  const d = avec({ contrat: 'CDD', dateFinContrat: '2027-06-30' }, { dateEntree: '2015-03-02', dernieres: { entretien: '2020-05-04' } });
  expect(rafraichir(d, c)).toBe(d);
  const lot2 = { ...d, echeances: d.echeances.filter(e => e.regleId !== 'etat-des-lieux') };
  const suite = rafraichir(lot2, c);
  expect(mesurerEffet(lot2, suite)).toEqual({ creees: 2, recalculees: 0, retirees: 0 });
  expect(rafraichir(suite, c)).toBe(suite);
});
test('les actions cochées restent quand la règle change', () => {
  let d = avec({});
  const id = d.echeances.find(e => e.regleId === 'visite')!.id;
  d = cocherAction(d, id, 0, true, c);
  d = enregistrerType(d, modifiee(d, 'visite', { actions: ['Autre'], calcul: visite(2) }), c);
  expect(d.echeances.find(e => e.id === id)?.actions.map(a => a.faite)).toEqual([true, false]);
  expect(d.journal.at(-1)?.texte).toBe('Action faite : Prendre rendez-vous.');
});
test('corriger une année d’entrée ne crée pas un retard de plusieurs années', () => {
  const d = avec({ dateEntree: '2026-01-12' }), id = d.personnes[0]!.id;
  expect(dates(modifierPersonne(d, id, { ...base, dateEntree: '2019-01-12' }, c), 'visite')).toEqual([]);
  const suivie = ajouterPersonne(donneesVides('jeu'), { ...base, dateEntree: '2026-08-10' }, { ...c, aujourdhui: '2026-08-10' });
  expect(dates(modifierPersonne(suivie, suivie.personnes[0]!.id, { ...base, dateEntree: '2026-08-03' }, c), 'visite')).toEqual(['2026-11-03']); // vrai retard gardé
  expect(dates(modifierPersonne(suivie, suivie.personnes[0]!.id, { ...base, dateEntree: '2019-08-10' }, c), 'visite')).toEqual([]);
});
