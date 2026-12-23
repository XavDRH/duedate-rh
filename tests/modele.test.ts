import { expect, test } from 'vitest';
import {
  configurationValide, configurationVide, ErreurFormat, lireDonnees, nouveauteDisponible, typeDe, typesActifs,
} from '../src/donnees/modele';
import { CATALOGUE } from '../src/donnees/catalogue';

// Suivi produit avec les actions du lot 2 avant le passage au format 2.
const version1 = {
  version: 1,
  jeu: "suivi-lot-2",
  revision: 9,
  entreprise: {"idcc":"1486","convention":"Bureaux d’études","essais":{"cadre":{"duree":{"valeur":3,"unite":"mois"},"renouvellement":{"valeur":3,"unite":"mois"}}}},
  personnes: [
    {"nom":"Durand","prenom":"Lina","contrat":"CDI","categorie":"cadre","dateEntree":"2026-12-01","dateNaissance":"1982-05-10","matricule":"M1","service":"Études","responsable":"Noé","suspension":2,"id":"n1","archivee":false},
    {"nom":"Morel","prenom":"Émile","contrat":"CDD","dateEntree":"2026-12-23","dateFinContrat":"2027-06-22","essaiContrat":{"valeur":7,"unite":"jours"},"id":"n5","archivee":false},
  ],
  echeances: [
    {"id":"n2","personneId":"n1","libelle":"Fin de période d’essai CDI","date":"2027-05-31","origine":"2027-03-02","statut":"a-faire","ajusteeManuellement":false,"regleId":"essai-cdi","dateCalculee":"2027-05-31","decisionAvant":"2027-04-30","essaiRenouvele":true},
    {"id":"n3","personneId":"n1","libelle":"Visite d’information et de prévention","date":"2027-04-10","origine":"2027-03-01","statut":"reporte","ajusteeManuellement":false,"regleId":"visite","dateCalculee":"2027-03-01","decisionAvant":null,"motif":"Indisponibilité"},
    {"id":"n4","personneId":"n1","libelle":"Entretien de parcours professionnel","date":"2027-11-25","origine":"2027-12-01","statut":"a-faire","ajusteeManuellement":true,"regleId":"entretien","dateCalculee":"2027-12-01","decisionAvant":null},
    {"id":"n6","personneId":"n5","libelle":"Fin de période d’essai CDD","date":"2026-12-29","origine":"2026-12-29","statut":"fait","ajusteeManuellement":false,"regleId":"essai-cdd","dateCalculee":"2026-12-29","decisionAvant":"2026-12-28","realiseeLe":"2026-12-23"},
    {"id":"n7","personneId":"n5","libelle":"Visite d’information et de prévention","date":"2027-03-23","origine":"2027-03-23","statut":"fait","ajusteeManuellement":false,"regleId":"visite","dateCalculee":"2027-03-23","decisionAvant":null,"realiseeLe":"2026-12-23"},
    {"id":"n8","personneId":"n5","libelle":"Entretien de parcours professionnel","date":"2027-12-23","origine":"2027-12-23","statut":"a-faire","ajusteeManuellement":false,"regleId":"entretien","dateCalculee":"2027-12-23","decisionAvant":null},
    {"id":"n9","personneId":"n5","libelle":"Dossier","date":"2027-01-08","origine":"2027-01-08","statut":"a-faire","ajusteeManuellement":false,"regleId":null,"dateCalculee":null,"decisionAvant":null,"note":"Vérifier la signature."},
  ],
  journal: [
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n2","texte":"Période d’essai renouvelée jusqu’au 31/05/2027."},
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n3","texte":"Échéance reportée au 10/04/2027. Indisponibilité"},
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n4","texte":"Date ajustée au 25/11/2027."},
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n6","texte":"Embauche confirmée le 23/12/2026."},
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n7","texte":"Échéance réalisée le 23/12/2026."},
    {"quand":"2026-12-23T09:00:00Z","echeanceId":"n9","texte":"Échéance ajoutée."},
  ],
};

test('la conversion du suivi du lot 2 conserve les données et ne change pas les échéances', () => {
  const avant = structuredClone(version1);
  const suivi = lireDonnees(version1);
  expect(suivi.version).toBe(2);
  expect(version1).toEqual(avant);
  expect(suivi).toMatchObject({ ...avant, version: 2 });
  expect(suivi.echeances).toHaveLength(avant.echeances.length);
  expect(lireDonnees(suivi)).toEqual(suivi);
});

const suivi = () => lireDonnees(version1);

test('le catalogue est cohérent', () => {
  const ids = CATALOGUE.map(t => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const t of CATALOGUE) if (t.calcul.type === 'apres-autre') expect(ids).toContain(t.calcul.regleId);
  expect(configurationValide({ ...configurationVide(), types: Object.fromEntries(CATALOGUE.map(t => [t.id, t])) })).toBe(true);
});
test('une règle adaptée survit à une évolution du catalogue, qui est signalée', () => {
  const visite = typeDe(suivi(), 'visite')!;
  const d = { ...suivi(), types: { visite: { ...visite, libelle: 'Visite médicale' } } };
  expect(typeDe(d, 'visite')?.libelle).toBe('Visite médicale');
  expect(nouveauteDisponible(d, 'visite')).toBe(false);
  const futur = CATALOGUE.map(t => t.id === 'visite' ? { ...t, versionModele: 2 } : t);
  expect(nouveauteDisponible(d, 'visite', futur)).toBe(true);
  expect(nouveauteDisponible(suivi(), 'visite', futur)).toBe(false);
});
test('une règle désactivée n’est plus appliquée', () => {
  expect(typesActifs({ ...suivi(), desactives: ['visite'] }).map(t => t.id)).not.toContain('visite');
  expect(typesActifs(suivi())).toHaveLength(CATALOGUE.length);
});
test('les configurations abîmées sont refusées', () => {
  const k = configurationVide();
  const visite = CATALOGUE.find(t => t.id === 'visite')!;
  for (const faux of [
    { ...k, reglages: { ...k.reglages, logo: 'data:image/svg+xml;base64,AAAA' } },
    { ...k, reglages: { ...k.reglages, joursNonTravailles: [0, 1, 2, 3, 4, 5, 6] } },
    { ...k, rubriques: [] },
    { ...k, types: { autre: visite } },
    { ...k, types: { piege: { ...visite, id: 'piege', calcul: { type: 'essai-cdi' } } } },
    { ...k, types: { visite: { ...visite, repetition: { type: 'fixe', intervalle: { valeur: 0, unite: 'mois' } } } } },
  ]) expect(() => lireDonnees({ ...suivi(), ...faux })).toThrow(ErreurFormat);
});
