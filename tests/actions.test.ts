import { beforeEach, expect, test } from 'vitest';
import { dateLimiteDecision } from '../src/moteur/essai';
import { donneesVides as suiviVide, lireDonnees, ErreurFormat, type Donnees } from '../src/donnees/modele';
import { CATALOGUE } from '../src/donnees/catalogue';
import {
  ajouterPersonne, modifierPersonne, archiverPersonne, supprimerPersonne, verifierPersonne,
  ajouterEcheance, marquerFaite, ajusterDate, retablirDate, reporter, classerSansObjet,
  decider, renouvelerEssai, essaisADecider, aTraiter, modifierEntreprise, essaiDe,
} from '../src/donnees/actions';

let numero = 0;
const c = { aujourdhui: '2026-12-23', maintenant: '2026-12-23T12:00:00Z',
  nouvelId: () => 'n' + ++numero };
// Ces scénarios du lot 2 portent sur ses quatre règles : les suivantes sont désactivées.
const donneesVides = (jeu: string): Donnees => ({ ...suiviVide(jeu),
  desactives: CATALOGUE.map(t => t.id).filter(id => !['essai-cdi', 'essai-cdd', 'visite', 'entretien'].includes(id)) });
const cadre = { nom: 'Durand', prenom: 'Lina', contrat: 'CDI', categorie: 'cadre', dateEntree: '2026-12-01' } as const;
const corrigee = { ...cadre, dateEntree: '2026-12-15' };
const cdd = { ...cadre, contrat: 'CDD', dateEntree: '2026-12-23', dateFinContrat: '2027-06-22' } as const;
const convention = { essais: { cadre: { duree: { valeur: 3, unite: 'mois' } } } } as const;
let d: Donnees;
const parId = (suivi: Donnees, id: string) => suivi.echeances.find(e => e.id === id)!;
beforeEach(() => {
  numero = 0;
  d = ajouterPersonne(donneesVides('jeu'), cadre, c);
});

test('les quatre règles donnent trois échéances pour un cadre en CDI', () => {
  expect(d.echeances.map(e => e.date)).toEqual(['2027-03-31', '2027-03-01', '2027-12-01']);
  expect(d.echeances[0]?.decisionAvant).toBe('2027-02-28');
  expect(aTraiter(d).map(e => e.id)).toEqual(['n3', 'n2', 'n4']);
});
test('une entrée ancienne ne crée aucun retard', () => {
  expect(ajouterPersonne(donneesVides('jeu'), { ...cadre, dateEntree: '2015-03-02' }, c).echeances).toEqual([]);
});
test('corriger l’entrée conserve l’essai fait et décale la visite', () => {
  const fait = marquerFaite(d, 'n2', c.aujourdhui, c);
  const suite = modifierPersonne(fait, 'n1', corrigee, c);
  expect(parId(suite, 'n2')).toEqual(parId(fait, 'n2'));
  expect(parId(suite, 'n3').date).toBe('2027-03-15');
});
test('le passage en CDD remplace l’essai CDI et ignore la convention CDI', () => {
  const suite = modifierPersonne(modifierEntreprise(d, convention, c), 'n1', cdd, c);
  expect(parId(suite, 'n2')).toBeUndefined();
  expect(suite.echeances.find(e => e.decisionAvant)).toMatchObject({ date: '2027-01-05', regleId: 'essai-cdd' });
});
test('un changement de contrat crée l’essai devenu applicable sans recréer les anciens retards', () => {
  const suite = modifierPersonne(d, 'n1', { ...cdd, dateEntree: '2026-12-15', dateFinContrat: '2027-05-31' }, c);
  expect(parId(suite, 'n2')).toBeUndefined();
  expect(suite.echeances.find(e => e.regleId === 'essai-cdd')?.date).toBe('2026-12-28');
  const passe = modifierPersonne(d, 'n1', { ...cdd, dateEntree: cadre.dateEntree, dateFinContrat: '2027-05-31' }, c);
  expect(passe.echeances.filter(e => e.regleId === 'essai-cdi' || e.regleId === 'essai-cdd')).toEqual([]);
  const ancienne = { ...cadre, dateEntree: '2015-03-02' };
  const suivi = ajouterPersonne(donneesVides('jeu'), ancienne, c);
  expect(modifierPersonne(suivi, suivi.personnes[0]!.id, { ...ancienne, service: 'Paie' }, c).echeances).toEqual([]);
});
test('un entretien fait ne crée qu’une fois le suivant', () => {
  const fait = marquerFaite(d, 'n4', '2027-11-20', c);
  expect(parId(fait, 'n5').date).toBe('2031-11-20');
  expect(marquerFaite(fait, 'n4', '2027-11-20', c)).toEqual(fait);
});
test('un report reste à traiter à sa nouvelle date', () => {
  const suite = modifierPersonne(reporter(d, 'n3', '2027-04-10', 'Indisponibilité', c), 'n1', corrigee, c);
  expect(aTraiter(suite).find(e => e.id === 'n3')).toMatchObject({ date: '2027-04-10', statut: 'reporte' });
});
test('un ajustement conserve la date choisie et actualise la date calculée', () => {
  const suite = modifierPersonne(ajusterDate(d, 'n3', '2027-02-20', c), 'n1', corrigee, c);
  expect(parId(suite, 'n3')).toMatchObject({ date: '2027-02-20', statut: 'a-faire', dateCalculee: '2027-03-15' });
});
test('rétablir reprend la dernière date calculée et laisse deux lignes au journal', () => {
  const suite = modifierPersonne(ajusterDate(d, 'n3', '2027-02-20', c), 'n1', corrigee, c);
  const resultat = retablirDate(suite, 'n3', c);
  expect(parId(resultat, 'n3')).toMatchObject({ date: '2027-03-15', ajusteeManuellement: false });
  expect(resultat.journal).toHaveLength(2);
});
test('corriger l’entrée ne déplace pas l’entretien suivant', () => {
  const fait = marquerFaite(d, 'n4', '2027-11-20', c);
  expect(parId(modifierPersonne(fait, 'n1', corrigee, c), 'n5')).toEqual(parId(fait, 'n5'));
});
test('les décisions en retard et sous trente jours sont triées', () => {
  let suivi = donneesVides('jeu');
  for (const dateEntree of ['2026-11-02', '2026-11-22', '2026-11-01']) {
    suivi = ajouterPersonne(suivi, { ...cadre, dateEntree }, c);
  }
  const fins = ['2027-01-10', '2027-03-15', '2026-12-31'];
  suivi.echeances.filter(e => e.decisionAvant).forEach((e, i) => {
    suivi = ajusterDate(suivi, e.id, fins[i]!, c);
  });
  expect(essaisADecider(suivi, c.aujourdhui).map(e => e.decisionAvant)).toEqual(['2026-12-17', '2026-12-27']);
});
test('ajuster ou renouveler un essai recalcule la limite de décision', () => {
  const ajuste = ajusterDate(d, 'n2', '2027-02-20', c);
  expect(parId(ajuste, 'n2').decisionAvant).toBe('2027-02-06');
  const suite = renouvelerEssai(d, 'n2', '2027-07-31', c);
  expect(parId(suite, 'n2').decisionAvant).toBe(dateLimiteDecision(cadre.dateEntree, '2027-07-31'));
});
test('après renouvellement, une entrée corrigée peut changer le délai de prévenance', () => {
  const court = modifierPersonne(d, 'n1', { ...cadre, essaiContrat: { valeur: 1, unite: 'mois' } }, c);
  const suite = renouvelerEssai(court, 'n2', '2027-01-20', c);
  const modifie = modifierPersonne(suite, 'n1', { ...cadre, dateEntree: '2026-12-23' }, c);
  expect(parId(modifie, 'n2')).toMatchObject({ date: '2027-01-20', decisionAvant: '2027-01-18' });
});
test('refus de renouvellement explicites', () => {
  const court = modifierPersonne(d, 'n1', cdd, c);
  expect(() => renouvelerEssai(court, 'n5', '2027-02-01', c)).toThrow(/CDD|CDI/);
  const suite = renouvelerEssai(d, 'n2', '2027-05-31', c);
  expect(() => renouvelerEssai(lireDonnees(JSON.parse(JSON.stringify(suite))), 'n2', '2027-06-30', c)).toThrow(/déjà/);
  expect(() => renouvelerEssai(d, 'n2', '2027-08-01', c)).toThrow(/légal/);
  expect(() => renouvelerEssai(d, 'n2', '2027-03-31', c)).toThrow(/après|postérieure/);
  for (const renouvellement of ['non', { valeur: 1, unite: 'mois' }] as const) {
    const limite = modifierEntreprise(d, { essais: { cadre: { renouvellement } } }, c);
    expect(() => renouvelerEssai(limite, 'n2', '2027-05-01', c)).toThrow(/convention/);
  }
});
test('la convention recalcule seulement les essais encore automatiques', () => {
  const suite = modifierEntreprise(d, convention, c);
  expect(parId(suite, 'n2').date).toBe('2027-02-28');
  expect(essaiDe(suite, suite.personnes[0]!)?.base).toBe('convention');
  const fait = decider(d, 'n2', 'confirmee', c.aujourdhui, c);
  expect(parId(modifierEntreprise(fait, convention, c), 'n2')).toEqual(parId(fait, 'n2'));
  const ajuste = ajusterDate(d, 'n2', '2027-02-20', c);
  expect(parId(modifierEntreprise(ajuste, convention, c), 'n2').date).toBe('2027-02-20');
});
test('archiver masque les échéances et supprimer efface aussi le journal', () => {
  const archive = archiverPersonne(ajusterDate(d, 'n3', '2027-02-20', c), 'n1', true, c);
  expect(aTraiter(archive)).toEqual([]);
  const suite = supprimerPersonne(archive, 'n1');
  expect([suite.personnes, suite.echeances, suite.journal]).toEqual([[], [], []]);
});
test('chaque action préserve son entrée, avance la révision et journalise les interventions', () => {
  function verifier(avant: Donnees, action: () => Donnees, lignes = 0) {
    const copie = structuredClone(avant);
    const apres = action();
    expect(avant).toStrictEqual(copie);
    expect(apres).not.toBe(avant);
    expect(apres.revision).toBe(avant.revision + 1);
    expect(apres.journal).toHaveLength(avant.journal.length + lignes);
    expect(lireDonnees(JSON.parse(JSON.stringify(apres)))).toEqual(apres);
  }
  verifier(d, () => ajouterPersonne(d, cadre, c));
  verifier(d, () => modifierPersonne(d, 'n1', corrigee, c));
  verifier(d, () => modifierEntreprise(d, convention, c));
  verifier(d, () => archiverPersonne(d, 'n1', true, c));
  verifier(d, () => supprimerPersonne(d, 'n1'));
  verifier(d, () => ajouterEcheance(d, { personneId: null, libelle: 'Bilan', date: c.aujourdhui }, c), 1);
  verifier(d, () => classerSansObjet(d, 'n3', 'Dispense', c), 1);
  verifier(d, () => reporter(d, 'n3', '2027-04-10', 'Congé', c), 1);
  verifier(d, () => marquerFaite(d, 'n4', c.aujourdhui, c), 1);
  verifier(d, () => decider(d, 'n2', 'rompue', c.aujourdhui, c), 1);
  verifier(d, () => renouvelerEssai(d, 'n2', '2027-05-31', c), 1);
  verifier(d, () => ajusterDate(d, 'n3', '2027-02-20', c), 1);
  const ajuste = ajusterDate(d, 'n3', '2027-02-20', c);
  verifier(ajuste, () => retablirDate(ajuste, 'n3', c), 1);
});
test('une erreur par champ fautif', () => {
  expect(verifierPersonne(cadre)).toEqual({});
  expect(Object.keys(verifierPersonne({ ...cdd, nom: ' ', prenom: '', dateEntree: '', dateFinContrat: '' })).sort())
    .toEqual(['dateEntree', 'dateFinContrat', 'nom', 'prenom']);
  expect(verifierPersonne({ ...cdd, dateFinContrat: cdd.dateEntree, dateNaissance: cdd.dateEntree }))
    .toMatchObject({ dateFinContrat: expect.any(String), dateNaissance: expect.any(String) });
  expect(() => ajouterPersonne(d, { ...cadre, nom: '' }, c)).toThrow(/nom/);
});
test('lecture JSON, versions et données illisibles', () => {
  const suivi = decider(d, 'n2', 'confirmee', c.aujourdhui, c);
  expect(lireDonnees(JSON.parse(JSON.stringify(suivi)))).toEqual(suivi);
  expect(() => lireDonnees({ version: 3 })).toThrow(new ErreurFormat('plus-recent'));
  const personne = suivi.personnes[0]!;
  const essai = suivi.echeances[0]!;
  for (const brut of [null, {}, { ...suivi, revision: '1' }, { ...suivi, personnes: [personne, personne] },
    { ...suivi, personnes: [{ ...personne, dateEntree: '2026-02-30' }] },
    { ...suivi, entreprise: { essais: { cadre: { duree: -1 } } } },
    { ...suivi, journal: [{ ...suivi.journal[0], echeanceId: 'absente' }] },
    ...[{ statut: 'fini' }, { date: '2027-02-29' }, { personneId: 'absente' }, { regleId: 'inconnue' },
      { ajusteeManuellement: 1 }].map(champs => ({ ...suivi, echeances: [{ ...essai, ...champs }] })),
  ]) {
    expect(() => lireDonnees(brut)).toThrow(new ErreurFormat('illisible'));
  }
});

test('ajouter une catégorie tardivement ne crée pas d’essai passé', () => {
  const ancienne = { ...cadre, dateEntree: '2015-03-02' };
  const suivi = ajouterPersonne(donneesVides('jeu'), { ...ancienne, categorie: undefined }, c);
  expect(modifierPersonne(suivi, suivi.personnes[0]!.id, ancienne, c).echeances).toEqual([]);
});

test('les trois mois de renouvellement commencent le lendemain du 28 février', () => {
  const technicien = modifierPersonne(d, 'n1', { ...cadre, categorie: 'technicien-maitrise' }, c);
  const suivi = modifierEntreprise(technicien, {
    essais: { 'technicien-maitrise': { renouvellement: { valeur: 3, unite: 'mois' } } },
  }, c);
  expect(parId(suivi, 'n2').date).toBe('2027-02-28');
  expect(parId(renouvelerEssai(suivi, 'n2', '2027-05-31', c), 'n2').date).toBe('2027-05-31');
  expect(() => renouvelerEssai(suivi, 'n2', '2027-06-01', c)).toThrow(/convention/);
});

test('une suspension décale l’essai renouvelé de la différence sauf ajustement manuel', () => {
  const suite = renouvelerEssai(d, 'n2', '2027-05-31', c);
  const prolonge = modifierPersonne(suite, 'n1', { ...cadre, suspension: 10 }, c);
  expect(parId(prolonge, 'n2')).toMatchObject({ date: '2027-06-10', decisionAvant: '2027-05-10' });
  const ancien = structuredClone(suite);
  parId(ancien, 'n2').dateCalculee = '2027-03-31';
  expect(parId(modifierPersonne(ancien, 'n1', { ...cadre, suspension: 10 }, c), 'n2').date).toBe('2027-06-10');
  const reduit = modifierPersonne(prolonge, 'n1', { ...cadre, suspension: 3 }, c);
  expect(parId(reduit, 'n2').date).toBe('2027-06-03');
  const ajuste = ajusterDate(reduit, 'n2', '2027-06-01', c);
  expect(parId(modifierPersonne(ajuste, 'n1', cadre, c), 'n2').date).toBe('2027-06-01');
});

test('classer sans objet poursuit la série une seule fois depuis la date prévue', () => {
  const suite = classerSansObjet(d, 'n4', 'Dispense', c);
  expect(parId(suite, 'n5')).toMatchObject({ date: '2031-12-01', statut: 'a-faire' });
  expect(classerSansObjet(suite, 'n4', 'Dispense', c)).toEqual(suite);
});

test('les dates du journal sont affichées en français', () => {
  for (const suite of [
    ajusterDate(d, 'n3', '2027-04-05', c), reporter(d, 'n3', '2027-04-05', 'Congé', c),
    marquerFaite(d, 'n4', '2027-04-05', c), decider(d, 'n2', 'confirmee', '2027-04-05', c),
    renouvelerEssai(d, 'n2', '2027-04-05', c),
  ]) expect(suite.journal[0]?.texte).toContain('05/04/2027');
});

test('après la fin, seule une rupture intervenue au plus tard le dernier jour peut être consignée', () => {
  const apres = { ...c, aujourdhui: '2027-04-01' };
  expect(() => decider(d, 'n2', 'rompue', '2027-04-01', apres)).toThrow(/fin de l’essai/);
  expect(parId(decider(d, 'n2', 'rompue', '2027-03-31', apres), 'n2').statut).toBe('fait');
  expect(parId(decider(d, 'n2', 'confirmee', '2027-04-01', apres), 'n2').statut).toBe('fait');
  expect(() => renouvelerEssai(d, 'n2', '2027-05-31', apres)).toThrow(/terminé/);
  expect(() => renouvelerEssai(d, 'n2', '2027-05-31', { ...c, aujourdhui: '2027-03-31' })).not.toThrow();
});
