import { beforeAll, expect, test } from 'vitest';
import { creerCle, chiffrer, dechiffrer, lireEntete, MotDePasseIncorrect } from '../src/donnees/chiffrement';
import { donneesVides } from '../src/donnees/modele';

const motDePasse = 'Clé de démonstration';
const sel = crypto.getRandomValues(new Uint8Array(16));
const suivi = donneesVides('jeu-1');
suivi.revision = 42;
suivi.personnes.push({ id: 'p1', nom: 'Lévêque', prenom: 'Élodie', contrat: 'CDI', dateEntree: '2026-02-01', archivee: false, rubriques: {}, dernieres: {} });
let cle: CryptoKey;
let texte: string;

beforeAll(async () => {
  cle = await creerCle(motDePasse, sel);
  texte = await chiffrer(suivi, cle, sel);
});

test('la copie conserve les accents et ne révèle pas les noms', async () => {
  expect(cle.extractable).toBe(false);
  expect(cle.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });
  expect(texte).not.toMatch(/Lévêque|Élodie/);
  expect(lireEntete(texte)).toEqual({ jeu: 'jeu-1', revision: 42 });
  expect(await dechiffrer(texte, motDePasse)).toEqual(suivi);
});
test('un mauvais mot de passe est refusé', async () => {
  await expect(dechiffrer(texte, 'autre')).rejects.toBeInstanceOf(MotDePasseIncorrect);
});
test('modifier le jeu ou la révision invalide la copie', async () => {
  for (const changement of [{ jeu: 'jeu-2' }, { revision: 43 }]) {
    const modifie = JSON.stringify({ ...JSON.parse(texte), ...changement });
    await expect(dechiffrer(modifie, motDePasse)).rejects.toThrow();
  }
});
test('deux écritures renouvellent le vecteur de 12 octets et le contenu chiffré', async () => {
  const a = JSON.parse(texte);
  const b = JSON.parse(await chiffrer(suivi, cle, sel));
  expect(a).toMatchObject({ format: 'duedate-rh', version: 1 });
  expect(atob(a.iv)).toHaveLength(12);
  expect(a.iv).not.toBe(b.iv);
  expect(a.contenu).not.toBe(b.contenu);
});
test('un texte étranger ou incomplet ne fournit pas d’en-tête', () => {
  for (const valeur of ['bonjour', '{}', 'null', '{"format":"duedate-rh","version":1,"jeu":"a","revision":0}'])
    expect(lireEntete(valeur)).toBeNull();
});
test('aller-retour de 20 000 échéances', async () => {
  const volume = structuredClone(suivi);
  const date = '2027-01-01';
  for (let i = 0; i < 20000; i++) {
    volume.echeances.push({ id: 'e' + i, personneId: 'p1', libelle: 'Échéance', date, origine: date,
      regleId: null, dateCalculee: null, decisionAvant: null, statut: 'a-faire', ajusteeManuellement: false, actions: [] });
  }
  const copie = await chiffrer(volume, cle, sel);
  expect(await dechiffrer(copie, motDePasse)).toEqual(volume);
});

test('les deux écritures Unicode du même mot de passe ouvrent la copie', async () => {
  expect(await dechiffrer(texte, motDePasse.normalize('NFD'))).toEqual(suivi);
});

test('une version future reste identifiable même si son contenu a changé de format', async () => {
  const future = JSON.stringify({ format: 'duedate-rh', version: 2, jeu: 'équipe', revision: 7 });
  expect(lireEntete(future)).toEqual({ jeu: 'équipe', revision: 7 });
  await expect(dechiffrer(future, motDePasse)).rejects.toMatchObject({ raison: 'plus-recent' });
  const incomplete = JSON.stringify({ format: 'duedate-rh', version: 3 });
  expect(lireEntete(incomplete)).toBeNull();
  await expect(dechiffrer(incomplete, motDePasse)).rejects.toMatchObject({ raison: 'plus-recent' });
});
