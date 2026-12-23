import { lireDonnees, type Donnees } from './modele';

export interface LienCopie {
  fichier: FileSystemFileHandle; cle: CryptoKey; sel: Uint8Array; modifieLe: number | null;
  empreinte?: string | null; // Absente des liens enregistrés avant la prise en charge de OneDrive.
}

export interface Memoire {
  lire(): Promise<Donnees | null>;
  ecrire(d: Donnees): Promise<void>;
  effacer(): Promise<void>;
  lireLien(): Promise<LienCopie | null>;
  ecrireLien(l: LienCopie | null): Promise<void>;
  securite(): Promise<Donnees[]>;
  garderSecurite(d: unknown): Promise<void>;
}

export async function ouvrirMemoire(nom = 'duedate-rh'): Promise<Memoire> {
  const base = await new Promise<IDBDatabase>((resoudre, refuser) => {
    const ouverture = indexedDB.open(nom, 1);
    ouverture.onupgradeneeded = () => ouverture.result.createObjectStore('memoire');
    ouverture.onerror = () => refuser(ouverture.error);
    ouverture.onsuccess = () => resoudre(ouverture.result);
  });
  base.onversionchange = () => base.close();

  function lire(cle: string): Promise<unknown[]> {
    return new Promise((resoudre, refuser) => {
      const transaction = base.transaction('memoire', 'readonly');
      const requete = transaction.objectStore('memoire').getAll(cle);
      transaction.oncomplete = () => resoudre(requete.result);
      transaction.onabort = () => refuser(transaction.error);
    });
  }

  function ecrire(action: (table: IDBObjectStore) => void): Promise<void> {
    return new Promise((resoudre, refuser) => {
      const transaction = base.transaction('memoire', 'readwrite', { durability: 'strict' });
      transaction.oncomplete = () => resoudre();
      transaction.onabort = () => refuser(transaction.error);
      action(transaction.objectStore('memoire'));
    });
  }

  return {
    async lire() {
      const valeurs = await lire('suivi');
      return valeurs.length ? lireDonnees(valeurs[0]) : null;
    },
    // ponytail: tout le suivi est réécrit à chaque modification ; passer à une table par type si l'enregistrement dépasse 100 ms.
    ecrire: d => ecrire(table => table.put(d, 'suivi')),
    effacer: () => ecrire(table => table.delete('suivi')),
    async lireLien() {
      const lien = (await lire('lien'))[0] as LienCopie | undefined;
      return lien ? { ...lien, empreinte: lien.empreinte ?? null } : null;
    },
    ecrireLien: lien => ecrire(table => lien ? table.put(lien, 'lien') : table.delete('lien')),
    async securite() {
      return (await lire('securite'))[0] as Donnees[] ?? [];
    },
    garderSecurite: d => ecrire(table => {
      const lecture = table.get('securite');
      lecture.onsuccess = () => table.put([d, ...(lecture.result ?? []).slice(0, 2)], 'securite');
    }),
  };
}
