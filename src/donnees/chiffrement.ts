import { ErreurFormat, lireDonnees, type Donnees } from './modele';

export class MotDePasseIncorrect extends Error {
  constructor() {
    super('Le mot de passe est incorrect ou la copie a été modifiée.');
  }
}

const encodeur = new TextEncoder();
const entete = (jeu: string, revision: number) => encodeur.encode(JSON.stringify({ jeu, revision }));

function base64(octets: Uint8Array): string {
  let texte = '';
  for (let i = 0; i < octets.length; i += 8192) {
    texte += String.fromCharCode(...octets.subarray(i, i + 8192));
  }
  return btoa(texte);
}

function octets(texte: string) {
  const binaire = atob(texte);
  const resultat = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) resultat[i] = binaire.charCodeAt(i);
  return resultat;
}

export async function creerCle(motDePasse: string, sel: Uint8Array): Promise<CryptoKey> {
  const source = await crypto.subtle.importKey('raw', encodeur.encode(motDePasse.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600_000, salt: new Uint8Array(sel) },
    source, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

export async function chiffrer(d: Donnees, cle: CryptoKey, sel: Uint8Array): Promise<string> {
  const { jeu, revision } = d;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const contenu = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: entete(jeu, revision) }, cle, encodeur.encode(JSON.stringify(d)),
  );
  return JSON.stringify({ format: 'duedate-rh', version: 1, jeu, revision,
    sel: base64(sel), iv: base64(iv), contenu: base64(new Uint8Array(contenu)) });
}

function lireCopie(texte: string) {
  try {
    const { format, version, jeu, revision, sel, iv, contenu } = JSON.parse(texte);
    if (format !== 'duedate-rh') return null;
    if (typeof version === 'number' && version > 1) return { plusRecente: true, jeu, revision } as const;
    if (version !== 1 || typeof sel !== 'string' || !sel
      || typeof iv !== 'string' || atob(iv).length !== 12 || typeof contenu !== 'string' || !contenu) return null;
    return { plusRecente: false, jeu, revision, sel, iv, contenu } as const;
  } catch {
    return null;
  }
}

function enteteValide(jeu: unknown, revision: unknown) {
  return typeof jeu === 'string' && jeu.trim().length > 0
    && typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0;
}

export function lireEntete(texte: string): { jeu: string; revision: number } | null {
  const copie = lireCopie(texte);
  if (!copie || !enteteValide(copie.jeu, copie.revision)) return null;
  return { jeu: copie.jeu, revision: copie.revision };
}

export async function dechiffrer(texte: string, motDePasse: string): Promise<Donnees> {
  const copie = lireCopie(texte);
  if (!copie) throw new ErreurFormat('illisible');
  if (copie.plusRecente) throw new ErreurFormat('plus-recent');
  if (!enteteValide(copie.jeu, copie.revision)) throw new ErreurFormat('illisible');
  const { jeu, revision, sel, iv, contenu } = copie;
  let brut: unknown;
  try {
    const cle = await creerCle(motDePasse, octets(sel));
    const clair = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: octets(iv), additionalData: entete(jeu, revision) }, cle, octets(contenu),
    );
    brut = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(clair));
  } catch (erreur) {
    if (erreur instanceof Error && erreur.name === 'OperationError') throw new MotDePasseIncorrect();
    throw new ErreurFormat('illisible');
  }
  const d = lireDonnees(brut);
  if (d.jeu !== jeu || d.revision !== revision) throw new ErreurFormat('illisible');
  return d;
}
