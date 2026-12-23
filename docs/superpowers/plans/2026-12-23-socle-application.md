# DueDate RH, lot 2 : socle de l'application — plan de construction

> **Exécution :** Codex réalise une tâche à la fois (`task --write`), sans `git` ni `npm install`. Claude installe les paquets, relit le diff, relance les tests, ajoute des cas inédits, contrôle l'écran dans le navigateur, puis enregistre.

**Goal:** Une application web installable où l'on saisit des personnes, suit leurs échéances et retrouve tout à la réouverture, avec une copie chiffrée tenue à jour dans un fichier.

**Architecture:** Toutes les données tiennent dans un seul objet `Donnees`, modifié par des fonctions pures, enregistré en une écriture atomique dans IndexedDB, puis chiffré vers le fichier de copie. L'interface Svelte ne fait qu'afficher cet objet et appeler ces fonctions.

**Tech Stack:** moteur du lot 1, Svelte 5, Vite 8, vite-plugin-pwa 2, svelte-check, fake-indexeddb (tests), polices `@fontsource-variable/bricolage-grotesque` et `@fontsource-variable/atkinson-hyperlegible-next` (licence OFL).

**Spec:** `../../../CAHIER-DES-CHARGES.md` (§ 3, 4.1, 4.3, 4.5, 6, 7, 8), `../../../PRD.md` (§ 6, 7) et la maquette `../../maquettes/lot-2.html`, **référence visuelle**.

## Périmètre

| Inclus | Reporté |
|---|---|
| INS-1, 2, 4, 5 ; PER-1, 2 ; ECH-2, 6, 7 ; SUI-1 à 4 ; MEM-1 à 6 ; SAV-1 à 4 | Lot 3 : rubriques libres (PER-3), éditeur de règles, liste d'actions, réglages, jeu de démonstration |
| Quatre règles de départ (tâche 2) | Lot 4 : import, `.ics`, CSV, bouton d'avis. Lot 5 : mise en ligne (INS-3) |

## Global Constraints

- Paquets limités à ceux de « Tech Stack », tous en développement : ils sont intégrés à la construction.
- Aucun appel réseau hors des fichiers de l'application, aucune télémétrie, polices fournies avec l'application.
- `src/moteur/` et `src/donnees/` n'importent jamais Svelte ; la date et l'heure leur sont passées en paramètre.
- Une donnée illisible n'est jamais remplacée par une mémoire vide.
- Textes en français courant, sans terme technique ni code d'erreur. Une action garde le même nom partout.
- Clavier complet, focus visible, contrastes WCAG 2.1 AA, `prefers-reduced-motion` respecté, 1366 × 768 en référence et aucun débordement à 375 px.
- Ne modifier ni `PRD.*` ni `CAHIER-DES-CHARGES.*`. Personnes fictives seulement.

## Direction visuelle

Reprendre la maquette, sans la réinterpréter.

| Élément | Décision |
|---|---|
| Couleurs | encre `#1c2742`, encre secondaire `#54607a`, page `#e9f0ee`, trait `#cfdbd7`, classeur `#1a6350`, chemise `#f4c63d`, carmin `#b0213b` |
| Sens | Encre sur fond plein = période d'essai à décider. Carmin = retard ou délai dépassé, et rien d'autre. Jaune = 7 jours. Vert = plus tard et actions |
| Titres, dates | Bricolage Grotesque |
| Texte | Atkinson Hyperlegible Next, 16 px minimum, 13,5 px pour les légendes |
| Signature | La frise de dix semaines, cliquable pour filtrer la liste |
| Mouvement | Coup de tampon à « Marquer comme fait », glissement du volet, rien de plus |

Écarts à corriger par rapport à la maquette : message « Annuler » sur toute la largeur en petit écran ; la couleur est toujours doublée d'un texte.

## Review Focus

1. Le fichier choisi pour la copie contient déjà un suivi : ne jamais l'écraser, proposer de l'ouvrir (tâche 5).
2. La copie a été modifiée depuis un autre PC : arrêter l'écriture et le dire (tâche 5).
3. Personne embauchée il y a des années : ne pas créer une série de faux retards (tâche 2).
4. Deux fenêtres ouvertes : la seconde ne doit rien écrire, puis reprendre la main avec les données à jour (tâche 6).
5. Mémoire illisible ou créée par une version plus récente : message clair, données laissées intactes (tâche 3).

## Fichiers

| Fichier | Rôle |
|---|---|
| `src/moteur/suivi.ts` (modifié) | Répétition sans dérive |
| `src/donnees/modele.ts` | Types, données vides, contrôle et évolution du format |
| `src/donnees/actions.ts`, `regles-depart.ts` | Toutes les modifications, en fonctions pures |
| `src/donnees/memoire.ts` | IndexedDB |
| `src/donnees/chiffrement.ts`, `copie.ts` | Copie chiffrée |
| `src/application/magasin.svelte.ts` | État partagé, enregistrement, verrou de fenêtre |
| `src/interface/*.svelte`, `src/styles.css` | Écrans |
| `index.html`, `vite.config.ts`, `svelte.config.js`, `src/main.ts`, `public/icones/` | Application et installation |

---

### Task 1: Répétition sans dérive

**Files:** Modify `src/moteur/suivi.ts` ; Test `tests/suivi.test.ts` (ajout seulement)

**Interfaces — Produces:** `prochaineOccurrence(rep, prevue, realisee, cal, origine: DateIso = prevue): DateIso | null`. En répétition fixe, renvoie la première date `origine + k × intervalle` (k ≥ 1) strictement après `prevue`. Un intervalle nul ou négatif lève une erreur.

- [x] **Step 1: Ajouter les tests**

```ts
test('répétition mensuelle à partir d’un 31, sans dérive', () => {
  const rep = { type: 'fixe', intervalle: { valeur: 1, unite: 'mois' } } as const;
  expect(prochaineOccurrence(rep, '2027-01-31', '2027-01-31', cal, '2027-01-31')).toBe('2027-02-28');
  expect(prochaineOccurrence(rep, '2027-02-28', '2027-02-28', cal, '2027-01-31')).toBe('2027-03-31');
});
test('intervalle nul refusé', () => {
  const rep = { type: 'fixe', intervalle: { valeur: 0, unite: 'mois' } } as const;
  expect(() => prochaineOccurrence(rep, '2027-01-31', '2027-01-31', cal)).toThrow();
});
```

- [x] **Step 2: Vérifier l'échec**, **Step 3: corriger**, **Step 4: `npm test` et `npm run types` passent**
- [x] **Step 5: Commit** : `fix: répétition fixe sans dérive en fin de mois`

### Task 1 bis: Date limite de décision d'une période d'essai

**Files:** Modify `src/moteur/essai.ts`, `src/moteur/regles.ts` ; Test `tests/essai.test.ts` (ajout seulement)

**Interfaces — Produces:** `dateLimiteDecision(debut: DateIso, finEssai: DateIso): DateIso` ; champ `prioritaire?: boolean` ajouté à `Regle`.

**Convention, à confirmer par le juriste :** dernier jour où l'employeur peut prévenir pour que le délai de prévenance tienne entier dans l'essai. Délai selon la présence au jour où il prévient : moins de 8 jours écoulés, 1 jour ; jusqu'à 1 mois, 2 jours ; à partir de 1 mois, 14 jours ; à partir de 3 mois, 1 mois. Essai de moins de 7 jours : pas de délai, la fonction renvoie `finEssai`. Chercher en reculant depuis `finEssai` la première date `d` telle que `d + délai(d) <= finEssai`, sans descendre sous `debut`. Une fin antérieure au début lève une erreur.

- [x] **Step 1: Ajouter les tests**

```ts
test('date limite de décision', () => {
  expect(dateLimiteDecision('2026-09-01', '2026-10-31')).toBe('2026-10-17'); // 2 mois : 14 jours
  expect(dateLimiteDecision('2026-12-01', '2027-03-31')).toBe('2027-02-28'); // 4 mois : 1 mois dès 3 mois de présence
  expect(dateLimiteDecision('2026-11-30', '2026-12-29')).toBe('2026-12-27'); // CDD : 2 jours
  expect(dateLimiteDecision('2027-01-04', '2027-01-13')).toBe('2027-01-11'); // moins de 8 jours : 1 jour
  expect(dateLimiteDecision('2027-01-04', '2027-01-06')).toBe('2027-01-06'); // essai très court
  expect(() => dateLimiteDecision('2027-01-04', '2027-01-01')).toThrow();
});
```

- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: date limite de décision en période d'essai`

### Task 1 ter: Essai selon la loi, la convention et le contrat

**Files:** Modify `src/moteur/essai.ts`, `src/moteur/regles.ts` ; Test `tests/essai.test.ts`, `tests/regles.test.ts` (ajouts seulement)

**Règle (art. L1221-19, L1221-21, L1221-22, L1242-10) :** la durée légale est un maximum. La convention et le contrat peuvent seulement la raccourcir. **La plus courte s'applique.** Une période de suspension du contrat prolonge l'essai d'autant (jurisprudence, à confirmer par le juriste).

**Interfaces — Produces:**

```ts
// essai.ts
export interface DureeEssai { valeur: number; unite: 'jours' | 'mois' }
export interface SaisieEssai {
  debut: DateIso; contrat: 'CDI' | 'CDD'; categorie?: Categorie; finContrat?: DateIso;
  convention?: DureeEssai; // selon la catégorie, fournie par l'appelant
  auContrat?: DureeEssai;  // valeur 0 = aucun essai prévu
  suspension?: number;     // jours calendaires, 0 par défaut
}
export interface ResultatEssai { fin: DateIso; base: 'loi' | 'convention' | 'contrat'; finLegale: DateIso }
export function calculerEssai(s: SaisieEssai): ResultatEssai | null;
```

- `null` : aucun essai au contrat, catégorie absente en CDI, fin de contrat absente en CDD, ou CDD de moins d'une semaine.
- À durée égale, `base` vaut `loi`. Entre convention et contrat égaux, `convention`. `fin` et `finLegale` comprennent la suspension.
- Durée en jours : dernier jour inclus. Durée négative ou non entière, suspension négative : erreur.
- `calculerEcheance` (calculs `essai-cdi` et `essai-cdd`) passe par `calculerEssai`, avec les rubriques facultatives `essaiConvention` et `essaiContrat` (textes `"3 mois"`, `"45 jours"`, `"0 jours"`) et `suspension` (texte `"12"`). Un texte illisible lève une erreur. Sans elles, les résultats ne changent pas.

- [x] **Step 1: Ajouter les tests**

```ts
test('la durée la plus courte s’applique', () => {
  const base = { debut: '2026-09-01', contrat: 'CDI', categorie: 'cadre' } as const;
  expect(calculerEssai(base)).toEqual({ fin: '2026-12-31', base: 'loi', finLegale: '2026-12-31' });
  expect(calculerEssai({ ...base, convention: { valeur: 3, unite: 'mois' } })).toEqual({ fin: '2026-11-30', base: 'convention', finLegale: '2026-12-31' });
  expect(calculerEssai({ ...base, convention: { valeur: 6, unite: 'mois' } })?.base).toBe('loi'); // plus long : sans effet
  expect(calculerEssai({ ...base, convention: { valeur: 3, unite: 'mois' }, auContrat: { valeur: 45, unite: 'jours' } })).toMatchObject({ fin: '2026-10-15', base: 'contrat' });
  expect(calculerEssai({ ...base, auContrat: { valeur: 0, unite: 'jours' } })).toBeNull();
  expect(calculerEssai({ ...base, suspension: 10 })?.fin).toBe('2027-01-10');
  expect(() => calculerEssai({ ...base, suspension: -1 })).toThrow();
});
test('CDD raccourci par le contrat', () => {
  const cdd = { debut: '2027-01-04', contrat: 'CDD', finContrat: '2027-07-03' } as const;
  expect(calculerEssai(cdd)?.fin).toBe('2027-01-17');
  expect(calculerEssai({ ...cdd, auContrat: { valeur: 7, unite: 'jours' } })).toMatchObject({ fin: '2027-01-10', base: 'contrat' });
});
```

Dans `regles.test.ts` : cadre entré le 2026-09-01 avec `essaiConvention: '3 mois'` → `2026-11-30` ; `essaiContrat: '0 jours'` → `null` ; `essaiConvention: 'trois'` → erreur.

- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: essai selon loi, convention et contrat`

### Task 2: Modèle et actions

**Files:** Create `src/donnees/modele.ts`, `src/donnees/actions.ts`, `src/donnees/regles-depart.ts` ; Test `tests/actions.test.ts`

**Interfaces — Produces:**

```ts
// modele.ts
export const VERSION = 1;
export interface Personne {
  id: string; nom: string; prenom: string; dateEntree: DateIso; contrat: 'CDI' | 'CDD' | 'Autre';
  matricule?: string; dateFinContrat?: DateIso; categorie?: Categorie; service?: string;
  responsable?: string; dateNaissance?: DateIso; archivee: boolean;
  essaiContrat?: DureeEssai; suspension?: number; // jours d'absence prolongeant l'essai, sans motif
}
export interface EcheanceSuivie extends Echeance {
  id: string; personneId: string | null; regleId: string | null; libelle: string;
  dateCalculee: DateIso | null; // null si saisie à la main ; tenue à jour même quand la date est ajustée
  decisionAvant: DateIso | null; // périodes d'essai seulement, recalculée dès que la date ou l'entrée change
  origine: DateIso; realiseeLe?: DateIso; motif?: string; note?: string;
}
export interface Entreprise {
  idcc?: string; convention?: string; // numéro et nom
  essais: Partial<Record<Categorie, { duree?: DureeEssai; renouvellement?: DureeEssai | 'non' }>>; // renouvellement = durée ajoutée
}
export interface Evenement { quand: string; echeanceId: string; texte: string } // quand : ISO avec heure
export interface Donnees {
  version: number; jeu: string; revision: number; // jeu : identifiant du suivi, fixe
  entreprise: Entreprise; personnes: Personne[]; echeances: EcheanceSuivie[]; journal: Evenement[];
}
export function donneesVides(jeu: string): Donnees;
export function lireDonnees(brut: unknown): Donnees; // contrôle et fait évoluer ; lève ErreurFormat
export class ErreurFormat extends Error { constructor(readonly raison: 'illisible' | 'plus-recent') }

// actions.ts : chaque fonction renvoie un nouvel objet, revision + 1
export interface Contexte { aujourdhui: DateIso; maintenant: string; nouvelId: () => string; cal: Calendrier; regles: Regle[] }
export type SaisiePersonne = Omit<Personne, 'id' | 'archivee'>;
export function verifierPersonne(s: SaisiePersonne): Partial<Record<keyof SaisiePersonne, string>>; // vide si tout va bien
export function ajouterPersonne(d: Donnees, s: SaisiePersonne, c: Contexte): Donnees;
export function modifierPersonne(d: Donnees, id: string, s: SaisiePersonne, c: Contexte): Donnees;
export function archiverPersonne(d: Donnees, id: string, archivee: boolean, c: Contexte): Donnees;
export function supprimerPersonne(d: Donnees, id: string): Donnees; // avec échéances et journal
export function ajouterEcheance(d: Donnees, s: { personneId: string | null; libelle: string; date: DateIso; note?: string }, c: Contexte): Donnees;
export function marquerFaite(d: Donnees, id: string, realiseeLe: DateIso, c: Contexte): Donnees;
export function ajusterDate(d: Donnees, id: string, date: DateIso, c: Contexte): Donnees;  // corrige la date, statut inchangé
export function retablirDate(d: Donnees, id: string, c: Contexte): Donnees;               // revient à dateCalculee
export function reporter(d: Donnees, id: string, date: DateIso, motif: string, c: Contexte): Donnees;
export function classerSansObjet(d: Donnees, id: string, motif: string, c: Contexte): Donnees;
export function decider(d: Donnees, id: string, decision: 'confirmee' | 'rompue', le: DateIso, c: Contexte): Donnees; // = faite, décision au journal
export function renouvelerEssai(d: Donnees, id: string, nouvelleFin: DateIso, c: Contexte): Donnees; // CDI, une seule fois
export function essaisADecider(d: Donnees, aujourdhui: DateIso): EcheanceSuivie[]; // decisionAvant dans 30 jours ou dépassée, triés par decisionAvant
export function modifierEntreprise(d: Donnees, e: Entreprise, c: Contexte): Donnees; // recalcule les essais à faire non ajustés
export function essaiDe(d: Donnees, p: Personne): ResultatEssai | null; // pour expliquer la date à l'écran
export function aTraiter(d: Donnees): EcheanceSuivie[]; // triées ; exclut fait, sans objet et personnes archivées
```

**Règles de comportement**

- Règles de départ, avec leur source en commentaire : fin d'essai CDI ; fin d'essai CDD ; visite d'information, 3 mois après l'entrée ; entretien de parcours, 1 an après l'entrée puis tous les 4 ans après réalisation.
- **Les périodes d'essai sont prioritaires** : les deux règles d'essai portent `prioritaire: true` et leurs échéances une `decisionAvant`.
- Les durées de la convention (`entreprise.essais`) ne s'appliquent qu'aux CDI. La fiche du moteur est construite à un seul endroit à partir de `Personne` et `Entreprise`.
- `renouvelerEssai` refuse aussi si la convention indique `'non'`, ou si la date dépasse la fin initiale plus la durée de renouvellement prévue. Il refuse un CDD, un second renouvellement, une date non postérieure ou au-delà du plafond légal (4, 6 ou 8 mois selon la catégorie).
- À la création d'une personne, une date calculée **antérieure à aujourd'hui** ne crée pas d'échéance.
- Une échéance reportée reste à traiter, à sa nouvelle date, et n'est plus recalculée.
- **Ajuster** corrige une date mal calculée (convention collective) ; **reporter** déplace un rendez-vous et demande un motif. Une date ajustée n'est plus écrasée par le calcul. La rétablir la rend de nouveau automatique.
- Une échéance née d'une répétition n'est pas recalculée depuis la date d'entrée.
- Marquer comme faite une échéance répétée crée la suivante, une seule fois.
- Modifier une personne recalcule ses échéances (`recalculer`), en crée si une règle s'applique désormais, et retire celles « à faire » non ajustées dont la règle ne s'applique plus.
- « Annuler » (interface) rétablit l'objet `Donnees` précédent avec une `revision` supérieure : pas de fonction dédiée.
- Contrôles : nom, prénom et date d'entrée obligatoires ; fin de contrat obligatoire en CDD et postérieure à l'entrée ; naissance antérieure à l'entrée.

- [x] **Step 1: Écrire les tests**, avec un contexte au `2026-12-23` et des identifiants `n1`, `n2`… :

| Test | Attendu |
|---|---|
| Cadre en CDI entré le 2026-12-01 | essai `2027-03-31`, visite `2027-03-01`, entretien `2027-12-01` |
| Même personne entrée le 2015-03-02 | aucune échéance |
| Entrée corrigée au 2026-12-15, essai déjà fait | essai inchangé, visite `2027-03-15` |
| Passage de CDI à CDD | essai CDI retiré, essai CDD créé |
| Entretien fait le 2027-11-20 | suivant au `2031-11-20` ; un second appel n'en crée pas d'autre |
| Report au 2027-04-10, puis entrée corrigée | reste au `2027-04-10`, présent dans `aTraiter` |
| Date ajustée au 2027-02-20, puis entrée corrigée | reste au `2027-02-20`, statut `a-faire`, `dateCalculee` mise à jour |
| Date rétablie ensuite | prend la nouvelle `dateCalculee`, redevient automatique, deux lignes au journal |
| Entretien répété, puis entrée corrigée | l'entretien suivant ne bouge pas |
| Essais de trois personnes, limites au 17/12, 27/12 et 15/02 | `essaisADecider` rend les deux premières, dans cet ordre |
| Fin d'essai ajustée ou renouvelée | `decisionAvant` recalculée |
| Renouvellement en CDD, deux fois, ou trop long | refusé avec un message clair |
| Convention renseignée ensuite (cadre, 3 mois) | essais à faire recalculés ; essai déjà décidé ou ajusté inchangé |
| Archivage puis suppression | absente de `aTraiter` ; plus aucune trace dans `echeances` ni `journal` |
| Chaque action | objet reçu inchangé, `revision` + 1, une ligne au journal pour les changements d'échéance |
| `verifierPersonne` | un message par champ fautif, aucun sur une fiche correcte |
| `lireDonnees` | aller-retour JSON identique ; `{}` et `null` : `illisible` ; `version: 2` : `plus-recent` |

- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire les trois fichiers**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: modèle et actions`

### Task 3: Mémoire du poste

**Files:** Create `src/donnees/memoire.ts` ; Test `tests/memoire.test.ts` (`fake-indexeddb/auto`)

**Interfaces — Produces:**

```ts
export interface LienCopie { fichier: FileSystemFileHandle; cle: CryptoKey; sel: Uint8Array; modifieLe: number | null }
export interface Memoire {
  lire(): Promise<Donnees | null>;                 // null = jamais utilisée
  ecrire(d: Donnees): Promise<void>;
  lireLien(): Promise<LienCopie | null>;
  ecrireLien(l: LienCopie | null): Promise<void>;
  securite(): Promise<Donnees[]>;                  // 3 dernières copies de sécurité
  garderSecurite(d: unknown): Promise<void>;
}
export function ouvrirMemoire(nom?: string): Promise<Memoire>; // nom par défaut : 'duedate-rh'
```

IndexedDB sans bibliothèque, une seule table clé-valeur. Avant toute évolution de format, l'ancien contenu passe par `garderSecurite`.

`// ponytail: tout le suivi est réécrit à chaque modification ; passer à une table par type si l'enregistrement dépasse 100 ms.`

- [x] **Step 1: Écrire les tests** : première lecture `null` ; écriture, réouverture, contenu identique ; contenu `{}` : `ErreurFormat` et contenu brut toujours présent ; quatre copies de sécurité : trois gardées, les plus récentes ; 1 000 personnes et 20 000 échéances écrites puis relues à l'identique.
- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: mémoire du poste`

### Task 4: Chiffrement

**Files:** Create `src/donnees/chiffrement.ts` ; Test `tests/chiffrement.test.ts`

**Interfaces — Produces:**

```ts
export function creerCle(motDePasse: string, sel: Uint8Array): Promise<CryptoKey>; // PBKDF2 SHA-256, 600 000 tours, AES-GCM 256, non extractible
export function chiffrer(d: Donnees, cle: CryptoKey, sel: Uint8Array): Promise<string>;
export function dechiffrer(texte: string, motDePasse: string): Promise<Donnees>;
export function lireEntete(texte: string): { jeu: string; revision: number } | null; // null = pas une copie DueDate RH
export class MotDePasseIncorrect extends Error {}
```

Fichier : JSON `{ format: 'duedate-rh', version: 1, jeu, revision, sel, iv, contenu }`, binaires en base64, `iv` de 12 octets renouvelé à chaque écriture. `jeu` et `revision` sont authentifiés (données associées AES-GCM). `crypto.subtle` uniquement.

- [x] **Step 1: Écrire les tests** : aller-retour identique avec accents ; mauvais mot de passe : `MotDePasseIncorrect` ; en-tête modifié à la main : refus ; deux chiffrements du même contenu différents ; aucun nom lisible dans le fichier ; `lireEntete('bonjour')` et `lireEntete('{}')` : `null` ; suivi de 20 000 échéances accepté (pas de `String.fromCharCode(...tout)`).
- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: copies chiffrées`

### Task 5: Copie automatique

**Files:** Create `src/donnees/copie.ts` ; Test `tests/copie.test.ts` (faux fichier en mémoire)

**Interfaces — Produces:**

```ts
export type EtatCopie =
  | { type: 'aucune' }
  | { type: 'a-jour'; quand: string }
  | { type: 'interrompue'; raison: 'autorisation' | 'introuvable' | 'modifiee-ailleurs' | 'echec' };
export function examinerFichier(f: FileSystemFileHandle): Promise<'vide' | 'copie' | 'autre'>;
export function ecrireCopie(d: Donnees, lien: LienCopie): Promise<{ etat: EtatCopie; lien: LienCopie }>;
export function lireCopie(f: File, motDePasse: string): Promise<Donnees>;
```

- `ecrireCopie` contrôle l'autorisation (`queryPermission`, sans la demander), puis compare `lastModified` avec `lien.modifieLe`. S'ils diffèrent, elle n'écrit rien et rend `modifiee-ailleurs`.
- Un fichier `copie` ou `autre` n'est jamais choisi comme destination sans l'écran correspondant (tâche 8).

- [x] **Step 1: Écrire les tests** : écriture puis lecture identique ; autorisation absente, fichier supprimé, fichier modifié ailleurs, écriture en erreur : la bonne raison, et le contenu du fichier inchangé ; `examinerFichier` sur les trois cas.
- [x] **Step 2: Vérifier l'échec**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: copie automatique`

### Task 6: Application installable et état partagé

**Files:** Create `index.html`, `vite.config.ts`, `svelte.config.js`, `src/main.ts`, `src/application/magasin.svelte.ts`, `src/interface/App.svelte`, `src/styles.css`, `public/icones/` ; Modify `package.json` (scripts `dev`, `build`, `apercu`, `types` avec `svelte-check`), `tsconfig.json`

**Interfaces — Produces:**

```ts
export const magasin: {
  readonly donnees: Donnees | null;          // null = premier lancement
  readonly mode: 'chargement' | 'ecriture' | 'lecture' | 'erreur';
  readonly erreur: 'illisible' | 'plus-recent' | null;
  readonly copie: EtatCopie;
  readonly persistant: boolean;              // réponse de navigator.storage.persist()
  readonly aujourdhui: DateIso;              // recalculé au retour sur la fenêtre et à minuit
  appliquer(action: (d: Donnees, c: Contexte) => Donnees, annonce?: string): Promise<void>;
  annuler(): Promise<void>;
};
```

- `appliquer` enregistre d'abord en mémoire, puis lance la copie (regroupée sur 1 seconde). Si l'enregistrement échoue, l'écran revient à l'état précédent et le dit.
- Verrou `navigator.locks` exclusif : sans lui, mode `lecture`. À sa libération, la fenêtre relit la mémoire puis passe en `ecriture`.
- Installation : `vite-plugin-pwa`, `registerType: 'prompt'`, `base: './'`, langue `fr`, nom « DueDate RH ». Icône 192, 512 et masquable : bloc-date vert, chiffre blanc, bandeau jaune.
- Bouton « Installer DueDate RH » dans la barre, affiché seulement si le navigateur le permet (`beforeinstallprompt`) et masqué une fois installée ; sans lui, tout fonctionne dans l'onglet.
- Nouvelle version : bandeau « Une nouvelle version est prête » avec « Mettre à jour » ; jamais de rechargement automatique, et bouton inactif tant qu'un formulaire est ouvert.
- Politique de sécurité dans le HTML construit : `default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'`.
- Pastille sur l'icône (`navigator.setAppBadge`) : retards et essais à décider dans les 7 jours, sans double compte.

- [x] **Step 1: Écrire** l'ossature : barre du haut, deux onglets, état de la copie, couleurs et polices de la maquette
- [x] **Step 2: Vérifier** : `npm test`, `npm run types`, `npm run build` passent
- [x] **Step 3: Contrôle de Claude** : console sans erreur ; aucune requête externe ; rechargement hors ligne ; seconde fenêtre en lecture, qui prend la main à la fermeture de la première
- [x] **Step 4: Commit** : `feat: application installable`

### Task 7: Tableau de bord

**Files:** Create `src/interface/Echeances.svelte`, `Frise.svelte`, `Ligne.svelte`, `Volet.svelte`, `FormulaireEcheance.svelte`, `Annonce.svelte`, `src/interface/textes.ts` ; Test `tests/textes.test.ts`

**Interfaces — Produces:** `delaiEnMots(jours: number): string` ; `phraseDuJour(essais: number, retards: number, septJours: number): string` ; `semaines(aujourdhui: DateIso, n: number): { debut: DateIso; mois: string }[]` (semaines commençant le lundi).

- **« Périodes d'essai à décider »**, avant la frise, seul bloc sombre de l'écran : « Décidez d'ici le … », ou « Délai dépassé ». Ces échéances ne sont pas répétées dans la liste en dessous. Les essais plus lointains restent dans la liste avec l'étiquette « Prioritaire ». Marque haute et sombre sur la frise. La phrase d'accueil commence par elles.
- Volet d'un essai : « Embauche confirmée », « Essai renouvelé » (CDI seulement, avec rappel des conditions : accord de branche, clause au contrat, accord écrit du salarié), « Essai rompu ». Délai dépassé : inviter à vérifier les conséquences, sans affirmer que la rupture est impossible.
- « Pourquoi cette date ? » d'un essai nomme la règle retenue : « Votre convention prévoit 3 mois pour un cadre, moins que les 4 mois de la loi. » Sans convention renseignée : « Durée maximale prévue par la loi. Votre convention peut être plus courte : indiquez-la dans Mon entreprise. »
- Phrase d'accueil, frise, groupes « En retard », « Dans les 7 jours », « Dans les 30 jours », « Plus tard », volet et tampon comme dans la maquette. Filtres par type, service et responsable.
- Volet : « Marquer comme fait » (date modifiable, aujourd'hui par défaut), « Reporter » (date et motif), « Sans objet » (motif), historique. Section « Pourquoi cette date ? » : la phrase se termine par le lien **« modifier la date »**, qui ouvre un calendrier sur place (« Enregistrer la date », « Annuler »). Date ajustée : « Date choisie par vous. Le calcul donnait le … », avec « Modifier la date » et « revenir à la date calculée ».
- Les échéances faites pendant la session restent visibles avec leur tampon ; au-delà, un lien « Voir les échéances traitées ».
- Vide : « Aucune échéance pour l'instant. Ajoutez une personne : ses échéances se calculent toutes seules. »

- [x] **Step 1: Tester `textes.ts`** : `-14` → « 14 jours de retard », `-1` → « 1 jour de retard », `0` → « aujourd'hui », `1` → « demain », `5` → « dans 5 jours » ; `(3, 2, 1)` → « 3 périodes d'essai à décider, 2 échéances en retard », `(0, 2, 3)` → « 2 échéances en retard, 3 dans les 7 jours », `(1, 0, 4)` → « 1 période d'essai à décider », `(0, 0, 1)` → « 1 échéance dans les 7 jours », `(0, 0, 0)` → « Tout est à jour » ; première semaine du 2026-12-23 : `2026-12-21`
- [x] **Step 2: Écrire les écrans**
- [x] **Step 3: Contrôle de Claude** : comparaison avec la maquette à 1366 × 768 et 375 px ; parcours complet au clavier ; « Annuler » ; 20 000 échéances affichées en moins d'une seconde (groupe « Plus tard » replié au-delà de 50)
- [x] **Step 4: Commit** : `feat: tableau de bord`

### Task 8: Personnes, entreprise, premier lancement et copies

**Files:** Create `src/interface/Entreprise.svelte`, `src/donnees/conventions.ts`, `src/interface/Personnes.svelte`, `FichePersonne.svelte`, `Accueil.svelte`, `Copies.svelte`, `Erreur.svelte`

- **Personnes** : tableau de la maquette, recherche sans accents, fiche dans le volet, champs facultatifs repliés, erreurs sous chaque champ. Archiver, ou supprimer après confirmation qui nomme la personne et le nombre d'échéances perdues.
- **Premier lancement** : « Choisir l'emplacement de la copie », puis mot de passe saisi deux fois avec l'avertissement « Mot de passe perdu : copie illisible, personne ne pourra la rouvrir ». Ou « Ouvrir ma copie ». Un lien discret permet de continuer sans copie.
- **Mon entreprise** (proposé au premier lancement, puis dans la barre, facultatif) : choix de la convention par nom ou numéro IDCC (« Le numéro figure en général sur le bulletin de paie »), lien vers Légifrance, puis tableau des durées d'essai et de renouvellement par catégorie, **à recopier depuis la convention**. Une durée plus longue que la loi est signalée comme sans effet. La liste des conventions est fournie avec l'application (données publiques), sans durées préremplies.
- **Fiche personne** : « Période d'essai prévue au contrat » (durée habituelle, durée plus courte, aucune) et « Jours d'absence prolongeant l'essai ».
- **Fichier déjà utilisé** : s'il contient un suivi, « Ce fichier contient déjà un suivi DueDate RH » avec « Ouvrir ce suivi » ou « Choisir un autre fichier ». Autre contenu : seulement « Choisir un autre fichier ».
- **Restauration** : aperçu (personnes, échéances, version), copie de sécurité de l'existant, puis remplacement.
- **Copies** (clic sur l'état) : rétablir, changer de fichier, enregistrer une copie maintenant, réponse du navigateur sur la conservation. `modifiee-ailleurs` : ouvrir la version du fichier, ou garder celle de ce PC dans un nouveau fichier.
- **Sans écriture directe de fichier** (Firefox, Safari) : téléchargement manuel et rappel après 7 jours.
- **Erreur** : `illisible` propose d'ouvrir une copie ou d'enregistrer le contenu brut ; `plus-recent` demande de recharger l'application. Rien n'est effacé.

- [x] **Step 1: Écrire les écrans**
- [x] **Step 2: Vérifier** : `npm test`, `npm run types`, `npm run build` passent
- [x] **Step 3: Contrôle de Claude** : premier lancement, ajout de 5 personnes, fermeture et réouverture, effacement de la mémoire puis restauration, mauvais mot de passe, mémoire illisible
- [x] **Step 4: Commit** : `feat: personnes et copies`

---

## Contrôle final

- [x] **Claude** : tests, types, construction ; relecture du diff complet ; recherche de requêtes externes et de données personnelles ; passage de la recette (§ 8) pour les cas du lot
- [ ] **Vous, dans Edge (10 minutes)** : installer l'application, choisir un fichier dans Documents, redémarrer le PC, vérifier que tout est là. Les fenêtres de choix de fichier et l'installation ne peuvent pas être contrôlées par Claude. Vérifier aussi si Edge redemande l'autorisation d'écrire à chaque ouverture : l'écran le prévoit, mais cela pèse sur le confort
