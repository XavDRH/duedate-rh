# DueDate RH, lot 1 : moteur de dates — plan de construction

> **Exécution :** Codex réalise les tâches dans l'ordre (`task --write`), Claude relit le diff et relance les tests après chacune. Cocher les étapes (`- [ ]`) au fur et à mesure.

**Goal:** Une bibliothèque TypeScript testée qui calcule, répète, recalcule et classe les échéances RH.

**Architecture:** Fonctions pures, sans interface, base ni horloge : la date du jour est toujours un paramètre. Les dates sont des chaînes `AAAA-MM-JJ`, calculées en UTC pour éviter les décalages d'heure d'été. Les lots suivants (application web installable, mémoire IndexedDB) importeront `src/moteur/`.

**Tech Stack:** TypeScript strict, Vitest, Node 24 (présent sur le PC).

**Spec:** `../../../CAHIER-DES-CHARGES.md` (§ 4.2, 4.3, 5 et 8) et `../../../PRD.md`

## Feuille de route

Un plan par lot, écrit quand le précédent est vérifié.

| Lot | Contenu | Dépend de |
|---|---|---|
| **1 (ce plan)** | Moteur de dates | rien |
| 2 | Application installable, mémoire et copie automatique, personnes, tableau de bord | 1 |
| 3 | Règles, réglages, modèles fournis, délai de prévenance, assistant de reprise | 2 |
| 4 | Import, calendrier, exports, bouton d'avis | 3 |
| 5 | Guides, dépôt GitHub ouvert, mise en ligne, recette, diffusion | 4, adresse web définitive |

## Global Constraints

- Aucune dépendance d'exécution ; en développement, seulement `typescript` et `vitest`.
- Aucun appel réseau, aucune télémétrie.
- Aucun appel à `Date.now()` ni à `new Date()` sans argument dans `src/moteur/`.
- Noms de fonctions et messages en français.
- « Jours ouvrables » = tous les jours sauf le dimanche et les fériés ; les jours non travaillés sont réglables.
- Le dépôt sera public : aucune donnée personnelle dans les fichiers, et commits signés avec l'adresse `noreply` de GitHub, réglée pour ce dépôt seulement avant le premier commit.
- Ne modifier ni `PRD.*` ni `CAHIER-DES-CHARGES.*`.

## Review Focus

1. Date impossible (`2027-02-30`) ou mal formée : erreur claire, jamais de report silencieux (tâche 1).
2. Embauche un 29, 30 ou 31 : le mois d'arrivée peut être plus court (tâches 1 et 3).
3. CDD de moins d'une semaine : pas de durée inventée, `null` (tâche 3).
4. Date de départ absente de la fiche : pas d'échéance, pas d'erreur (tâche 4).
5. Réalisation en retard d'une échéance à répétition fixe : l'occurrence suivante garde le rythme d'origine (tâche 5).

## Fichiers

| Fichier | Rôle |
|---|---|
| `package.json`, `tsconfig.json`, `.gitignore` | Outillage |
| `src/moteur/dates.ts` | Validation et décalages simples |
| `src/moteur/feries.ts` | Fériés français et jours ouvrables |
| `src/moteur/essai.ts` | Fin de période d'essai |
| `src/moteur/regles.ts` | Calcul d'une échéance à partir d'une règle |
| `src/moteur/suivi.ts` | Répétition, recalcul, classement |
| `tests/*.test.ts` | Un fichier de tests par module |

---

### Task 1: Outillage et dates simples

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `src/moteur/dates.ts`
- Test: `tests/dates.test.ts`

**Interfaces:**
- Consumes: rien
- Produces:
  - `type DateIso = string`
  - `verifierDate(d: string): DateIso` (lève `Error("Date invalide : …")`)
  - `ajouterJours(d: DateIso, n: number): DateIso`
  - `ajouterMois(d: DateIso, n: number): DateIso` (ramène au dernier jour si le mois est plus court ; `n` peut être négatif)
  - `ajouterAnnees(d: DateIso, n: number): DateIso`
  - `ecartJours(de: DateIso, a: DateIso): number` (`a` moins `de`)

- [ ] **Step 1: Initialiser** : `git init` dans `echeancier-rh`, `git config user.email` avec l'adresse `noreply` fournie par Claude, `package.json` privé avec les scripts `test` (`vitest run`) et `types` (`tsc --noEmit`), TypeScript `strict`, `.gitignore` contenant `node_modules/`. Installer `typescript` et `vitest` en développement.

- [ ] **Step 2: Écrire les tests**

```ts
import { expect, test } from 'vitest';
import { ajouterAnnees, ajouterJours, ajouterMois, ecartJours, verifierDate } from '../src/moteur/dates';

test('refuse les dates impossibles ou mal formées', () => {
  for (const d of ['2027-02-30', '2027-13-01', '01/09/2026', '']) {
    expect(() => verifierDate(d)).toThrow('Date invalide');
  }
  expect(verifierDate('2028-02-29')).toBe('2028-02-29');
});
test('toute fonction refuse une date invalide', () => {
  expect(() => ajouterJours('2027-02-30', 1)).toThrow('Date invalide');
});
test('décalages', () => {
  expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
  expect(ajouterJours('2027-03-27', 2)).toBe('2027-03-29'); // heure d'été
  expect(ajouterMois('2027-01-31', 1)).toBe('2027-02-28');
  expect(ajouterMois('2027-03-31', -1)).toBe('2027-02-28');
  expect(ajouterMois('2026-11-15', 3)).toBe('2027-02-15');
  expect(ajouterAnnees('2028-02-29', 1)).toBe('2029-02-28');
  expect(ecartJours('2026-12-30', '2027-01-02')).toBe(3);
});
```

- [ ] **Step 3: Vérifier l'échec** : `npm test`, attendu : échec, module introuvable.
- [ ] **Step 4: Écrire `dates.ts`** avec les signatures ci-dessus, en `Date.UTC`.
- [ ] **Step 5: Vérifier** : `npm test` et `npm run types`, attendu : tout passe.
- [ ] **Step 6: Commit** : `feat: dates simples du moteur`

### Task 2: Fériés et jours ouvrables

**Files:**
- Create: `src/moteur/feries.ts`
- Test: `tests/feries.test.ts`

**Interfaces:**
- Consumes: `DateIso`, `ajouterJours` (tâche 1)
- Produces:
  - `interface Calendrier { joursNonTravailles: number[]; alsaceMoselle: boolean }` (0 = dimanche)
  - `const CALENDRIER_OUVRABLE: Calendrier` = `{ joursNonTravailles: [0], alsaceMoselle: false }`
  - `joursFeries(annee: number, alsaceMoselle: boolean): DateIso[]`, trié
  - `ajouterJoursOuvrables(d: DateIso, n: number, cal: Calendrier): DateIso` (le jour de départ ne compte pas ; `n` peut être négatif ; lève une erreur si les 7 jours sont non travaillés)

- [ ] **Step 1: Écrire les tests**

```ts
import { expect, test } from 'vitest';
import { ajouterJoursOuvrables, CALENDRIER_OUVRABLE, joursFeries } from '../src/moteur/feries';

test('fériés 2027', () => {
  expect(joursFeries(2027, false)).toEqual([
    '2027-01-01', '2027-03-29', '2027-05-01', '2027-05-06', '2027-05-08', '2027-05-17',
    '2027-07-14', '2027-08-15', '2027-11-01', '2027-11-11', '2027-12-25',
  ]);
});
test('Alsace-Moselle ajoute le Vendredi saint et le 26 décembre', () => {
  const f = joursFeries(2027, true);
  expect(f).toHaveLength(13);
  expect(f).toContain('2027-03-26');
  expect(f).toContain('2027-12-26');
});
test('jours ouvrables', () => {
  // vendredi + 2 : samedi compte, dimanche et lundi de Pâques non
  expect(ajouterJoursOuvrables('2027-03-26', 2, CALENDRIER_OUVRABLE)).toBe('2027-03-30');
  expect(ajouterJoursOuvrables('2027-03-30', -2, CALENDRIER_OUVRABLE)).toBe('2027-03-26');
  expect(ajouterJoursOuvrables('2026-12-31', 1, CALENDRIER_OUVRABLE)).toBe('2027-01-02');
});
test('samedi non travaillé', () => {
  const cal = { joursNonTravailles: [0, 6], alsaceMoselle: false };
  expect(ajouterJoursOuvrables('2027-03-26', 2, cal)).toBe('2027-03-31');
});
test('refuse une semaine entière non travaillée', () => {
  const cal = { joursNonTravailles: [0, 1, 2, 3, 4, 5, 6], alsaceMoselle: false };
  expect(() => ajouterJoursOuvrables('2027-03-26', 1, cal)).toThrow();
});
```

- [ ] **Step 2: Vérifier l'échec** : `npm test`, attendu : `feries` introuvable.
- [ ] **Step 3: Écrire `feries.ts`** : dimanche de Pâques par l'algorithme grégorien de Meeus ; lundi de Pâques +1, Ascension +39, lundi de Pentecôte +50, Vendredi saint -2.
- [ ] **Step 4: Vérifier** : `npm test` et `npm run types`, attendu : tout passe.
- [ ] **Step 5: Commit** : `feat: fériés et jours ouvrables`

### Task 3: Fin de période d'essai

**Files:**
- Create: `src/moteur/essai.ts`
- Test: `tests/essai.test.ts`

**Interfaces:**
- Consumes: `ajouterJours`, `ajouterMois`, `ecartJours` (tâche 1)
- Produces:
  - `type Categorie = 'ouvrier-employe' | 'technicien-maitrise' | 'cadre'`
  - `finEssaiCdi(debut: DateIso, categorie: Categorie): DateIso` (2, 3 ou 4 mois)
  - `finEssaiCdd(debut: DateIso, finContrat: DateIso): DateIso | null`

**Convention, à confirmer par le juriste :** dernier jour inclus, donc date d'arrivée moins un jour. Si le mois d'arrivée n'a pas le jour de départ, le terme est le dernier jour de ce mois, sans retirer un jour. CDD : un jour calendaire par semaine entière de contrat, plafonné à 14 jours jusqu'à 6 mois de contrat, à un mois au-delà.

- [ ] **Step 1: Écrire les tests**

```ts
import { expect, test } from 'vitest';
import { finEssaiCdd, finEssaiCdi } from '../src/moteur/essai';

test('CDI par catégorie', () => {
  expect(finEssaiCdi('2026-09-01', 'ouvrier-employe')).toBe('2026-10-31');
  expect(finEssaiCdi('2026-09-01', 'technicien-maitrise')).toBe('2026-11-30');
  expect(finEssaiCdi('2026-09-01', 'cadre')).toBe('2026-12-31');
});
test('CDI commencé en fin de mois', () => {
  expect(finEssaiCdi('2026-12-31', 'ouvrier-employe')).toBe('2027-02-28');
});
test('CDD', () => {
  expect(finEssaiCdd('2027-01-04', '2027-03-14')).toBe('2027-01-13'); // 10 semaines : 10 jours
  expect(finEssaiCdd('2027-01-04', '2027-07-03')).toBe('2027-01-17'); // 6 mois : 14 jours
  expect(finEssaiCdd('2027-01-04', '2028-01-03')).toBe('2027-02-03'); // 1 an : 1 mois
});
test('CDD trop court ou incohérent', () => {
  expect(finEssaiCdd('2027-01-04', '2027-01-08')).toBeNull();
  expect(() => finEssaiCdd('2027-01-04', '2027-01-01')).toThrow();
});
```

- [ ] **Step 2: Vérifier l'échec** : `npm test`, attendu : `essai` introuvable.
- [ ] **Step 3: Écrire `essai.ts`** avec, en commentaire de tête, la convention ci-dessus et la mention « à confirmer par un juriste ».
- [ ] **Step 4: Vérifier** : `npm test` et `npm run types`, attendu : tout passe.
- [ ] **Step 5: Commit** : `feat: fin de période d'essai`

### Task 4: Règles d'échéance

**Files:**
- Create: `src/moteur/regles.ts`
- Test: `tests/regles.test.ts`

**Interfaces:**
- Consumes: tâches 1, 2 et 3
- Produces:

```ts
export type Fiche = Record<string, string | undefined>;
export interface Decalage { valeur: number; unite: 'jours' | 'ouvrables' | 'mois' | 'annees' }
export type Calcul =
  | { type: 'decalage'; depart: string; decalage: Decalage; sens: 'avant' | 'apres' }
  | { type: 'essai-cdi' }                                   // dateEntree, categorie
  | { type: 'essai-cdd' }                                   // dateEntree, dateFinContrat
  | { type: 'fin-annee-age'; depart: string; age: number }; // 31/12 de l'année des N ans
export type Repetition =
  | { type: 'aucune' }
  | { type: 'fixe' | 'apres-realisation'; intervalle: Decalage };
export interface Regle {
  id: string;
  libelle: string;
  calcul: Calcul;
  conditions: { champ: string; valeurs: string[] }[];       // toutes doivent être vraies
  repetition: Repetition;
}
export function appliquerDecalage(d: DateIso, dec: Decalage, sens: 'avant' | 'apres', cal: Calendrier): DateIso;
export function calculerEcheance(regle: Regle, fiche: Fiche, cal: Calendrier): DateIso | null;
```

- [ ] **Step 1: Écrire les tests**

```ts
import { expect, test } from 'vitest';
import { CALENDRIER_OUVRABLE as cal } from '../src/moteur/feries';
import { calculerEcheance, type Calcul, type Regle } from '../src/moteur/regles';

const regle = (calcul: Calcul, conditions: Regle['conditions'] = []): Regle =>
  ({ id: 'r', libelle: 'Test', calcul, conditions, repetition: { type: 'aucune' } });
const apres = (valeur: number, unite: 'jours' | 'ouvrables' | 'mois' | 'annees'): Calcul =>
  ({ type: 'decalage', depart: 'dateEntree', decalage: { valeur, unite }, sens: 'apres' });

test('décalage après et avant', () => {
  expect(calculerEcheance(regle(apres(3, 'mois')), { dateEntree: '2026-09-01' }, cal)).toBe('2026-12-01');
  expect(calculerEcheance(regle(apres(2, 'ouvrables')), { dateEntree: '2027-03-26' }, cal)).toBe('2027-03-30');
  const titre: Calcul = { type: 'decalage', depart: 'finTitre', decalage: { valeur: 2, unite: 'mois' }, sens: 'avant' };
  expect(calculerEcheance(regle(titre), { finTitre: '2027-06-30' }, cal)).toBe('2027-04-30');
});
test('calculs dédiés', () => {
  expect(calculerEcheance(regle({ type: 'essai-cdi' }), { dateEntree: '2026-09-01', categorie: 'cadre' }, cal)).toBe('2026-12-31');
  expect(calculerEcheance(regle({ type: 'essai-cdd' }), { dateEntree: '2027-01-04', dateFinContrat: '2027-03-14' }, cal)).toBe('2027-01-13');
  expect(calculerEcheance(regle({ type: 'fin-annee-age', depart: 'dateNaissance', age: 45 }), { dateNaissance: '1982-05-10' }, cal)).toBe('2027-12-31');
});
test('conditions', () => {
  const r = regle(apres(3, 'mois'), [{ champ: 'contrat', valeurs: ['CDI'] }]);
  expect(calculerEcheance(r, { dateEntree: '2026-09-01', contrat: 'CDD' }, cal)).toBeNull();
  expect(calculerEcheance(r, { dateEntree: '2026-09-01', contrat: 'CDI' }, cal)).toBe('2026-12-01');
});
test('information manquante : pas d’échéance', () => {
  expect(calculerEcheance(regle(apres(3, 'mois')), {}, cal)).toBeNull();
  expect(calculerEcheance(regle(apres(3, 'mois')), { dateEntree: '' }, cal)).toBeNull();
  expect(calculerEcheance(regle({ type: 'essai-cdi' }), { dateEntree: '2026-09-01' }, cal)).toBeNull();
});
```

- [ ] **Step 2: Vérifier l'échec** : `npm test`, attendu : `regles` introuvable.
- [ ] **Step 3: Écrire `regles.ts`**. Une catégorie inconnue renvoie `null` ; une date présente mais invalide lève l'erreur de `verifierDate`.
- [ ] **Step 4: Vérifier** : `npm test` et `npm run types`, attendu : tout passe.
- [ ] **Step 5: Commit** : `feat: règles d'échéance`

### Task 5: Répétition, recalcul et classement

**Files:**
- Create: `src/moteur/suivi.ts`
- Test: `tests/suivi.test.ts`

**Interfaces:**
- Consumes: `Repetition`, `appliquerDecalage` (tâche 4), `ecartJours` (tâche 1)
- Produces:

```ts
export interface Echeance {
  date: DateIso;
  statut: 'a-faire' | 'fait' | 'reporte' | 'sans-objet';
  ajusteeManuellement: boolean;
}
export function prochaineOccurrence(rep: Repetition, prevue: DateIso, realisee: DateIso, cal: Calendrier): DateIso | null;
export function recalculer(e: Echeance, nouvelleDate: DateIso): Echeance;
export function classer(date: DateIso, aujourdhui: DateIso): 'retard' | '7-jours' | '30-jours' | 'plus-tard';
```

- [ ] **Step 1: Écrire les tests**

```ts
import { expect, test } from 'vitest';
import { CALENDRIER_OUVRABLE as cal } from '../src/moteur/feries';
import { classer, prochaineOccurrence, recalculer, type Echeance } from '../src/moteur/suivi';

const quatreAns = { valeur: 4, unite: 'annees' } as const;

test('répétition', () => {
  expect(prochaineOccurrence({ type: 'aucune' }, '2026-09-01', '2026-10-15', cal)).toBeNull();
  expect(prochaineOccurrence({ type: 'fixe', intervalle: quatreAns }, '2026-09-01', '2026-10-15', cal)).toBe('2030-09-01');
  expect(prochaineOccurrence({ type: 'apres-realisation', intervalle: quatreAns }, '2026-09-01', '2026-10-15', cal)).toBe('2030-10-15');
});
test('le recalcul ne touche que les échéances à faire non ajustées', () => {
  const base: Echeance = { date: '2026-12-01', statut: 'a-faire', ajusteeManuellement: false };
  expect(recalculer(base, '2027-01-01').date).toBe('2027-01-01');
  expect(recalculer({ ...base, ajusteeManuellement: true }, '2027-01-01').date).toBe('2026-12-01');
  for (const statut of ['fait', 'reporte', 'sans-objet'] as const) {
    expect(recalculer({ ...base, statut }, '2027-01-01').date).toBe('2026-12-01');
  }
  expect(base.date).toBe('2026-12-01'); // l'objet reçu n'est pas modifié
});
test('classement', () => {
  const j = '2026-12-23';
  expect(classer('2026-12-22', j)).toBe('retard');
  expect(classer('2026-12-23', j)).toBe('7-jours');
  expect(classer('2026-12-30', j)).toBe('7-jours');
  expect(classer('2026-12-31', j)).toBe('30-jours');
  expect(classer('2027-01-22', j)).toBe('30-jours');
  expect(classer('2027-01-23', j)).toBe('plus-tard');
});
```

- [ ] **Step 2: Vérifier l'échec** : `npm test`, attendu : `suivi` introuvable.
- [ ] **Step 3: Écrire `suivi.ts`** avec les signatures ci-dessus.
- [ ] **Step 4: Vérifier** : `npm test` et `npm run types`, attendu : tout passe.
- [ ] **Step 5: Commit** : `feat: répétition, recalcul et classement`

---

## Contrôle final par Claude

- [ ] Relire le diff complet ; vérifier qu'aucune dépendance d'exécution n'a été ajoutée.
- [ ] Relancer `npm test` et `npm run types`.
- [ ] Essayer des cas absents du plan : fériés 2028, embauche le 29/02/2028, CDD d'exactement 7 jours, CDD de 6 mois et 1 jour.
- [ ] Renvoyer les écarts à Codex, puis écrire le plan du lot 2.
