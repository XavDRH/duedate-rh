import { chiffrer, dechiffrer, lireEntete } from './chiffrement';
import type { LienCopie } from './memoire';
import type { Donnees } from './modele';

declare global {
  interface FileSystemFileHandle {
    queryPermission(options: { mode: 'readwrite' }): Promise<PermissionState>;
  }
}

export type EtatCopie =
  | { type: 'aucune' }
  | { type: 'a-jour'; quand: string }
  | { type: 'interrompue'; raison: 'autorisation' | 'introuvable' | 'modifiee-ailleurs' | 'echec' };

export async function examinerFichier(f: FileSystemFileHandle): Promise<'vide' | 'copie' | 'autre'> {
  const fichier = await f.getFile();
  if (fichier.size === 0) return 'vide';
  return lireEntete(await fichier.text()) ? 'copie' : 'autre';
}

export async function lireCopie(f: File, motDePasse: string): Promise<Donnees> {
  return dechiffrer(await f.text(), motDePasse);
}

function empreinte(texte: string): string | null {
  try {
    const copie = JSON.parse(texte);
    return copie.format === 'duedate-rh' && copie.version === 1 ? copie.iv : null;
  } catch {
    return null;
  }
}

export async function ecrireCopie(d: Donnees, lien: LienCopie): Promise<{ etat: EtatCopie; lien: LienCopie }> {
  const { fichier, cle, sel, modifieLe } = lien;
  let flux: FileSystemWritableFileStream | undefined;
  try {
    if (await fichier.queryPermission({ mode: 'readwrite' }) !== 'granted')
      return { etat: { type: 'interrompue', raison: 'autorisation' }, lien };

    const texte = await chiffrer(d, cle, sel);
    const avant = await fichier.getFile();
    if (modifieLe === null ? avant.size !== 0 : avant.lastModified !== modifieLe
      && (!lien.empreinte || empreinte(await avant.text()) !== lien.empreinte))
      return { etat: { type: 'interrompue', raison: 'modifiee-ailleurs' }, lien };

    flux = await fichier.createWritable();
    await flux.write(texte);
    await flux.close();
    flux = undefined;
    const { lastModified } = await fichier.getFile();
    return { etat: { type: 'a-jour', quand: new Date(lastModified).toISOString() },
      lien: { ...lien, modifieLe: lastModified, empreinte: empreinte(texte) } };
  } catch (erreur) {
    try { await flux?.abort(); } catch { /* Le navigateur a déjà pu fermer le flux. */ }
    const nom = erreur instanceof Error ? erreur.name : '';
    const raison = nom === 'NotFoundError' ? 'introuvable'
      : nom === 'NotAllowedError' || nom === 'SecurityError' ? 'autorisation' : 'echec';
    return { etat: { type: 'interrompue', raison }, lien };
  }
}
