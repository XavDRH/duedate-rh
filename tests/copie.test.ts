import { beforeAll, expect, test, vi } from 'vitest';
import { creerCle } from '../src/donnees/chiffrement';
import { ecrireCopie, examinerFichier, lireCopie } from '../src/donnees/copie';
import type { LienCopie } from '../src/donnees/memoire';
import { donneesVides } from '../src/donnees/modele';

const d = donneesVides('équipe');
const sel = crypto.getRandomValues(new Uint8Array(16));
let cle: CryptoKey;
beforeAll(async () => { cle = await creerCle('secret', sel); });

function fichierMemoire(contenu = '') {
  let tampon = '';
  const fichier = {
    contenu, date: 100,
    queryPermission: vi.fn(async (): Promise<PermissionState> => 'granted'),
    getFile: vi.fn(async (): Promise<File> => new File([fichier.contenu], 'copie', { lastModified: fichier.date })),
    createWritable: vi.fn(async () => flux),
  };
  const flux = {
    write: vi.fn(async (texte: string) => { tampon = texte; }),
    close: vi.fn(async () => { fichier.contenu = tampon; fichier.date += 123; }),
    abort: vi.fn(async () => { tampon = ''; }),
  };
  const lien: LienCopie = { fichier: fichier as unknown as FileSystemFileHandle, cle, sel, modifieLe: null };
  return { fichier, flux, lien };
}

test('écriture, relecture de la date effective puis mise à jour et ouverture', async () => {
  const { fichier, lien } = fichierMemoire();
  expect(await examinerFichier(lien.fichier)).toBe('vide');
  const premiere = await ecrireCopie(d, lien);
  expect(fichier.queryPermission).toHaveBeenCalledWith({ mode: 'readwrite' });
  expect(premiere.etat.type).toBe('a-jour');
  expect(premiere.lien.modifieLe).toBe(223);
  expect(lien.modifieLe).toBeNull();
  expect(await examinerFichier(lien.fichier)).toBe('copie');
  const suite = { ...d, revision: 1 };
  const seconde = await ecrireCopie(suite, premiere.lien);
  expect(seconde.lien.modifieLe).toBe(346);
  expect(await lireCopie(await fichier.getFile(), 'secret')).toEqual(suite);
});

test('examen d’un fichier étranger et d’une copie plus récente', async () => {
  const { fichier, lien } = fichierMemoire('autre document');
  expect(await examinerFichier(lien.fichier)).toBe('autre');
  fichier.contenu = JSON.stringify({ format: 'duedate-rh', version: 2, jeu: 'suivi', revision: 1 });
  expect(await examinerFichier(lien.fichier)).toBe('copie');
  await expect(lireCopie(await fichier.getFile(), 'secret')).rejects.toMatchObject({ raison: 'plus-recent' });
});

test.each(['prompt', 'denied'] as const)('autorisation %s, aucun accès au fichier', async autorisation => {
  const { fichier, lien } = fichierMemoire('original');
  fichier.queryPermission.mockResolvedValue(autorisation);
  const resultat = await ecrireCopie(d, lien);
  expect(resultat.etat).toEqual({ type: 'interrompue', raison: 'autorisation' });
  expect(fichier.getFile).not.toHaveBeenCalled();
  expect(fichier.contenu).toBe('original');
});

test('fichier supprimé', async () => {
  const { fichier, lien } = fichierMemoire('original');
  fichier.getFile.mockRejectedValue(new DOMException('', 'NotFoundError'));
  expect((await ecrireCopie(d, lien)).etat).toEqual({ type: 'interrompue', raison: 'introuvable' });
  expect(fichier.createWritable).not.toHaveBeenCalled();
  expect(fichier.contenu).toBe('original');
});

test.each([null, 99])('aucun écrasement si le fichier non vide est nouveau ou modifié (%s)', async modifieLe => {
  const { fichier, lien } = fichierMemoire('original');
  const resultat = await ecrireCopie(d, { ...lien, modifieLe });
  expect(resultat.etat).toEqual({ type: 'interrompue', raison: 'modifiee-ailleurs' });
  expect(resultat.lien.modifieLe).toBe(modifieLe);
  expect(fichier.createWritable).not.toHaveBeenCalled();
  expect(fichier.contenu).toBe('original');
});

test.each(['write', 'close'] as const)('abandon du flux après échec de %s', async operation => {
  const { fichier, lien, flux } = fichierMemoire('original');
  flux[operation].mockRejectedValue(new Error('Disque plein'));
  const resultat = await ecrireCopie(d, { ...lien, modifieLe: fichier.date });
  expect(resultat.etat).toEqual({ type: 'interrompue', raison: 'echec' });
  expect(resultat.lien.modifieLe).toBe(100);
  expect(flux.abort).toHaveBeenCalledOnce();
  expect(fichier.contenu).toBe('original');
});

test('OneDrive peut changer la date sans changer la copie', async () => {
  const { fichier, lien } = fichierMemoire();
  const premiere = await ecrireCopie(d, lien);
  expect(premiere.lien.empreinte).toBe(JSON.parse(fichier.contenu).iv);
  fichier.date++;
  const seconde = await ecrireCopie(d, premiere.lien);
  expect(seconde.etat.type).toBe('a-jour');
  expect(seconde.lien.empreinte).toBe(JSON.parse(fichier.contenu).iv);
  expect(seconde.lien.empreinte).not.toBe(premiere.lien.empreinte);
  expect(seconde.lien.modifieLe).toBe(fichier.date);
});

test('une autre copie ou un fichier illisible après changement de date reste intact', async () => {
  const { fichier, lien } = fichierMemoire();
  const premiere = await ecrireCopie(d, lien);
  await ecrireCopie(d, premiere.lien);
  for (const contenu of [fichier.contenu, 'inconnu', '']) {
    fichier.contenu = contenu;
    const resultat = await ecrireCopie(d, premiere.lien);
    expect(resultat.etat).toEqual({ type: 'interrompue', raison: 'modifiee-ailleurs' });
    expect(fichier.contenu).toBe(contenu);
  }
  expect(fichier.createWritable).toHaveBeenCalledTimes(2);
});
