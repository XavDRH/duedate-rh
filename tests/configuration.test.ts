import { expect, test } from 'vitest';
import { ajouterPersonne, marquerFaite, modifierEntreprise } from '../src/donnees/actions';
import { appliquerConfiguration, exporterConfiguration, lireConfiguration } from '../src/donnees/configuration';
import { suiviDemonstration } from '../src/donnees/demonstration';
import { donneesVides, lireDonnees, typeDe, type Donnees } from '../src/donnees/modele';
import { activerType, enregistrerRubriques, enregistrerType, modifierReglages } from '../src/donnees/reglages';

let n = 0;
const c = { aujourdhui: '2026-12-23', maintenant: '2026-12-23T12:00:00Z', nouvelId: () => 'y' + ++n };
const permis = (d: Donnees, id: string, champ: string, mois: number) => enregistrerType(
  enregistrerRubriques(d, [...d.rubriques, { id: champ, nom: 'Fin du permis', type: 'date', masquee: false }], c),
  { id, groupe: 'Mes règles', libelle: 'Permis', conditions: [], repetition: { type: 'aucune' }, alertes: [30], actions: [],
    calcul: { type: 'decalage', depart: champ, decalage: { valeur: mois, unite: 'mois' }, sens: 'avant' } }, c);
function rempli(): Donnees {
  let d = permis(donneesVides('a'), 'r1', 'permis-a', 3);
  d = modifierEntreprise(d, { idcc: '1486', essais: { cadre: { duree: { valeur: 3, unite: 'mois' } } } }, c);
  d = enregistrerType(d, { ...typeDe(d, 'visite')!, calcul: { type: 'decalage', depart: 'dateEntree', decalage: { valeur: 2, unite: 'mois' }, sens: 'apres' } }, c);
  d = activerType(d, 'mi-carriere', false, c);
  d = modifierReglages(d, { ...d.reglages, organisation: 'Zorglub SARL', logo: 'data:image/png;base64,AAAA', mode: 'complet' }, c);
  return ajouterPersonne(d, { nom: 'Xylophon', prenom: 'Wilhelmine', matricule: 'MAT-777', dateNaissance: '1983-04-05', contrat: 'CDI', categorie: 'cadre',
    service: 'Quincaillerie', responsable: 'Vercingétorix', dateEntree: '2026-12-01', rubriques: { 'permis-a': '2027-09-30' } }, c);
}

test('l’export ne contient rien de personnel et se relit à l’identique', () => {
  const d = rempli(), texte = exporterConfiguration(d);
  expect(texte).not.toMatch(/Xylophon|Wilhelmine|MAT-777|1983-04-05|Quincaillerie|Vercing|2027-09-30|Zorglub|base64/);
  const k = lireConfiguration(texte);
  expect(k).toMatchObject({ types: d.types, desactives: d.desactives, rubriques: d.rubriques, entreprise: d.entreprise });
});
test('appliquer la configuration d’un collègue ne perd rien', () => {
  let d = permis(donneesVides('b'), 'r2', 'permis-b', 1);
  d = modifierReglages(d, { ...d.reglages, organisation: 'Ma société' }, c);
  d = ajouterPersonne(d, { nom: 'Petit', prenom: 'Max', contrat: 'CDI', dateEntree: '2026-12-10', rubriques: { 'permis-b': '2027-08-31' } }, c);
  const faite = d.echeances.find(e => e.regleId === 'entretien')!.id;
  d = marquerFaite(d, faite, c.aujourdhui, c);
  const suite = appliquerConfiguration(d, lireConfiguration(exporterConfiguration(rempli())), c);
  lireDonnees(JSON.parse(JSON.stringify(suite)));
  expect(suite.personnes).toEqual(d.personnes);
  expect(suite.echeances.find(e => e.id === faite)).toEqual(d.echeances.find(e => e.id === faite));
  expect(suite.reglages).toMatchObject({ organisation: 'Ma société', mode: 'complet' });
  expect(suite.rubriques.filter(r => r.nom.startsWith('Fin du permis'))).toHaveLength(1); // même rubrique, reconnue par son nom
  expect(suite.echeances.filter(e => e.libelle.startsWith('Permis')).map(e => [e.libelle, e.date]))
    .toEqual([['Permis', '2027-07-31'], ['Permis (importée)', '2027-05-31']]);
  expect(suite.echeances.find(e => e.regleId === 'visite')?.date).toBe('2027-02-10');
  expect(suite.desactives).toEqual(['mi-carriere']);
});
test('une règle désactivée par la configuration retire ses échéances à faire', () => {
  const d = suiviDemonstration('2026-12-23');
  const k = { ...lireConfiguration(exporterConfiguration(d)), desactives: ['etat-des-lieux'] };
  const suite = appliquerConfiguration(d, k, c);
  expect(d.echeances.some(e => e.regleId === 'etat-des-lieux')).toBe(true);
  expect(suite.echeances.some(e => e.regleId === 'etat-des-lieux')).toBe(false);
  expect(suite.echeances).toHaveLength(d.echeances.filter(e => e.regleId !== 'etat-des-lieux').length);
});
test('les fichiers inadaptés sont refusés clairement', () => {
  expect(() => lireConfiguration('bonjour')).toThrow('n’est pas une configuration');
  expect(() => lireConfiguration('null')).toThrow('n’est pas une configuration');
  expect(() => lireConfiguration('{"format":"duedate-rh"}')).toThrow('Ouvrir ma copie');
  const k = JSON.parse(exporterConfiguration(rempli()));
  expect(() => lireConfiguration(JSON.stringify({ ...k, version: 2 }))).toThrow('plus récente');
  k.types.visite.calcul.depart = '';
  expect(() => lireConfiguration(JSON.stringify(k))).toThrow('abîmée');
});
test('la démonstration est valide à toute date et montre chaque situation', () => {
  for (const jour of ['2026-12-23', '2027-03-31', '2028-02-29', '2027-07-14']) {
    const d = suiviDemonstration(jour);
    expect(lireDonnees(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(d.personnes).toHaveLength(10);
    const ouvertes = d.echeances.filter(e => e.statut === 'a-faire');
    expect(ouvertes.some(e => !e.decisionAvant && e.date < jour)).toBe(true);
    expect(ouvertes.filter(e => e.decisionAvant).length).toBeGreaterThanOrEqual(3);
    expect(new Set(ouvertes.map(e => e.regleId)).size).toBeGreaterThanOrEqual(8);
  }
});
