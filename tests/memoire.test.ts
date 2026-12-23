import 'fake-indexeddb/auto';
import { expect, test, vi } from 'vitest';
import { ouvrirMemoire } from '../src/donnees/memoire';
import { donneesVides, ErreurFormat } from '../src/donnees/modele';

test('première lecture et réouverture du suivi', async () => {
  const memoire = await ouvrirMemoire();
  expect(await memoire.lire()).toBeNull();
  const suivi = donneesVides('équipe');
  await memoire.ecrire(suivi);
  expect(await (await ouvrirMemoire()).lire()).toEqual(suivi);
});

test('la lecture refuse un contenu illisible sans le remplacer', async () => {
  const memoire = await ouvrirMemoire('illisible');
  const ouverture = indexedDB.open('illisible');
  const base = await new Promise<IDBDatabase>(resoudre => {
    ouverture.onsuccess = () => resoudre(ouverture.result);
  });
  const table = base.objectStoreNames[0]!;
  base.transaction(table, 'readwrite').objectStore(table).put({}, 'suivi');
  const transactions = vi.spyOn(IDBDatabase.prototype, 'transaction');
  try {
    await expect(memoire.lire()).rejects.toBeInstanceOf(ErreurFormat);
    expect(transactions.mock.calls.every(([, mode]) => !mode || mode === 'readonly')).toBe(true);
    const requete = base.transaction(table).objectStore(table).get('suivi');
    const brut = await new Promise(resoudre => { requete.onsuccess = () => resoudre(requete.result); });
    expect(brut).toEqual({});
  } finally {
    transactions.mockRestore();
    base.close();
  }
});

test('trois copies de sécurité au maximum, les plus récentes', async () => {
  const memoire = await ouvrirMemoire('copies');
  await Promise.all(['a', 'b', 'c', 'd'].map(jeu => memoire.garderSecurite(donneesVides(jeu))));
  expect((await memoire.securite()).map(d => d.jeu)).toEqual(['d', 'c', 'b']);
});

test('le lien de copie est conservé séparément et peut être retiré', async () => {
  const memoire = await ouvrirMemoire('lien');
  expect(await memoire.lireLien()).toBeNull();
  const cle = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const lien = { fichier: { name: 'copie' } as FileSystemFileHandle, cle, sel: new Uint8Array(16), modifieLe: 123 };
  await memoire.ecrireLien(lien);
  const relu = await (await ouvrirMemoire('lien')).lireLien();
  expect(relu?.fichier.name).toBe('copie');
  expect(relu?.cle.extractable).toBe(false);
  expect(relu?.sel).toEqual(lien.sel);
  expect(relu?.modifieLe).toBe(123);
  await memoire.ecrireLien(null);
  expect(await memoire.lireLien()).toBeNull();
  expect(await memoire.lire()).toBeNull();
});

test('1 000 personnes et 20 000 échéances restent identiques', async () => {
  const suivi = donneesVides('volume');
  const date = '2027-01-01';
  for (let i = 0; i < 1000; i++) {
    suivi.personnes.push({ id: 'p' + i, nom: 'Durand', prenom: 'Lina', contrat: 'CDI', dateEntree: date, archivee: false, rubriques: {}, dernieres: {} });
  }
  for (let i = 0; i < 20000; i++) {
    suivi.echeances.push({ id: 'e' + i, personneId: 'p' + (i % 1000), libelle: 'Bilan', date, origine: date,
      regleId: null, dateCalculee: null, decisionAvant: null, statut: 'a-faire', ajusteeManuellement: false, actions: [] });
  }
  const memoire = await ouvrirMemoire('volume');
  await memoire.ecrire(suivi);
  expect(await memoire.lire()).toEqual(suivi);
});
