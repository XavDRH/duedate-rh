# DueDate RH, lot 3 : règles et réglages — plan de construction

> **Exécution :** Codex réalise une tâche à la fois (`task --write`), sans `git` ni `npm install`. Claude relit le diff, relance les tests, ajoute des cas inédits, contrôle l'écran, puis enregistre.

**Goal:** Un RH active, adapte ou crée ses règles sans aide, et suit aussi les salariés déjà en poste.

**Architecture:** Les modèles fournis vivent dans le code (`catalogue.ts`). Le suivi n'enregistre que les écarts : règles modifiées, créées ou désactivées. Une mise à jour du catalogue profite donc à tous sans jamais toucher à une règle adaptée. Le format passe en version 2, avec conversion automatique.

**Tech Stack:** inchangée. Aucun nouveau paquet.

**Spec:** `../../../CAHIER-DES-CHARGES.md` (PER-3, ECH-1 à 8, REG-1 à 4, § 5, § 6), `../../../PRD.md` (§ 6) et la maquette `../../maquettes/lot-3.html`, **référence visuelle**.

## Global Constraints

- Celles du lot 2 restent valables (aucun réseau, aucun paquet ajouté, textes simples, clavier, contrastes, 375 px).
- Aucune réponse sur la santé n'est enregistrée, ni dans le suivi, ni dans le journal, ni dans la copie.
- Une échéance traitée, reportée ou ajustée à la main n'est jamais modifiée par un changement de règle.
- Les règles d'essai se règlent dans « Mon entreprise », pas dans l'éditeur. Elles restent prioritaires et ne peuvent pas être désactivées sans confirmation.
- Chaque modèle affiche sa source et sa date de vérification. Les règles restent « à faire relire » avant diffusion.

## Review Focus

1. Suivi du lot 2 ouvert après mise à jour : tout est conservé, une copie de sécurité est faite avant conversion (tâche 2).
2. Salarié ancien dont le dernier entretien date de 6 ans : c'est un **vrai retard**, il doit apparaître (tâche 3).
3. Règle modifiée par l'utilisateur puis changée dans le catalogue : la sienne reste, la nouveauté est signalée (tâche 2).
4. Rubrique supprimée alors qu'une règle s'en sert : refus expliqué, en nommant la règle (tâche 3).
5. Fichier de configuration d'un collègue : il ne contient aucun nom et n'efface aucune personne (tâche 6).

---

### Task 1: Moteur

**Files:** Modify `src/moteur/regles.ts`, `src/moteur/suivi.ts` ; Test `tests/regles.test.ts`, `tests/suivi.test.ts` (ajouts)

**Interfaces — Produces:**

```ts
// Calcul reçoit un cas de plus :
| { type: 'apres-autre'; regleId: string; decalage: Decalage } // calculé quand l'autre échéance est faite
// Une condition peut exclure :
conditions: { champ: string; valeurs: string[]; sauf?: boolean }[]
export function premiereOccurrence(regle: Regle, fiche: Fiche, cal: Calendrier, aujourdhui: DateIso, derniere?: DateIso): DateIso | null;
```

`premiereOccurrence` décide de la première date à suivre :

| Cas | Résultat |
|---|---|
| Date calculée à venir ou du jour | cette date |
| Passée, sans répétition | `null` |
| Passée, répétition fixe | première occurrence à partir d'aujourd'hui, depuis l'origine |
| Passée, répétition après réalisation, sans `derniere` | `null` |
| `derniere` connue, répétition après réalisation | `derniere` + intervalle, **même si la date est passée** |
| `apres-autre` | `null` (créée par l'action) |

- [x] **Step 1: Écrire les tests**, aujourd'hui = `2026-12-23` : visite entrée `2026-10-06` → `2027-01-06` ; état des lieux à 8 ans, entrée `2015-03-02` → `2031-03-02` ; entretien, entrée `2015-03-02` → `null`, avec `derniere` `2024-03-14` → `2028-03-14`, avec `2020-05-04` → `2024-05-04` ; condition `sauf` vraie et fausse, et rubrique absente avec `sauf` : la règle s'applique
- [x] **Step 2: échec vérifié**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: première occurrence et règles liées`

### Task 2: Format 2 et catalogue

**Files:** Modify `src/donnees/modele.ts`, `src/application/magasin.svelte.ts` ; Create `src/donnees/catalogue.ts` ; Delete `src/donnees/regles-depart.ts` ; Test `tests/modele.test.ts`

**Interfaces — Produces:**

```ts
export const VERSION = 2;
export interface TypeEcheance extends Regle {
  groupe: string; alertes: number[]; actions: string[];
  source?: string; verifieeLe?: DateIso;
  versionModele?: number;                        // présent si issu du catalogue
}
export interface Rubrique { id: string; nom: string; type: 'texte' | 'date' | 'nombre' | 'liste' | 'oui-non'; choix?: string[]; masquee: boolean }
export interface Reglages { mode: 'simple' | 'complet'; organisation: string; logo?: string; alsaceMoselle: boolean; joursNonTravailles: number[] }
// Donnees   + types: Record<string, TypeEcheance>; desactives: string[]; rubriques: Rubrique[]; reglages: Reglages; demonstration?: true
// Personne  + rubriques: Record<string, string>; dernieres: Record<string, DateIso>
// Echeance  + actions: { texte: string; faite: boolean }[]
export const CATALOGUE: readonly TypeEcheance[];
export function typesActifs(d: Donnees): TypeEcheance[];                 // catalogue, remplacé par les écarts, sans les désactivés
export function nouveauteDisponible(d: Donnees, id: string): boolean;    // versionModele de l'écart < catalogue
```

- `lireDonnees` convertit la version 1 : valeurs par défaut, mode `simple`, identifiants des quatre règles du lot 2 conservés. Le magasin garde l'original dans les copies de sécurité avant d'écrire. Les copies chiffrées de version 1 s'ouvrent aussi.
- La version du fichier chiffré ne change pas ; celle des données, à l'intérieur, si.

**Catalogue** (sources vérifiées le 23/12/2026, cahier des charges § 5) :

| Groupe | Règle | Calcul | Répétition | Alertes | Active |
|---|---|---|---|---|---|
| Contrat | Fin d'essai CDI, fin d'essai CDD | lot 2 | non | 30, 7 | oui |
| Contrat | Remise du contrat CDD | 2 jours ouvrables après l'entrée, CDD | non | — | oui |
| Contrat | Fin de CDD | à la fin de contrat, CDD | non | 60, 30 | oui |
| Santé au travail | Visite d'information et de prévention | 3 mois après l'entrée, sauf suivi renforcé | 5 ans après réalisation | 30, 7 | oui |
| Santé au travail | Suivi renforcé | 4 ans après la dernière visite, si suivi renforcé | 4 ans après réalisation | 60, 30 | oui |
| Santé au travail | Visite intermédiaire | 2 ans après « Suivi renforcé » | non | 30 | oui |
| Santé au travail | Visite de mi-carrière | 31/12 de l'année des 45 ans | non | 90, 30 | oui |
| Parcours professionnel | Entretien de parcours | 1 an après l'entrée | 4 ans après réalisation | 60, 30 | oui |
| Parcours professionnel | Entretien après la mi-carrière | 2 mois après « Visite de mi-carrière » | non | 30 | oui |
| Parcours professionnel | État des lieux récapitulatif | 8 ans après l'entrée | 8 ans, fixe | 90, 30 | oui |
| Titres et habilitations | Renouvellement d'autorisation de travail | 2 mois avant la fin d'autorisation | non | 30, 7 | oui |

Rubriques fournies : « Fin d'autorisation de travail » (date) et « Suivi médical renforcé » (oui-non, lié au poste, sans autre précision). Elles sont masquées tant qu'elles ne servent pas.

- [x] **Step 1: Écrire les tests** : un suivi de version 1 réel (produit par les fonctions du lot 2 et figé dans le test) s'ouvre sans perte ; règle modifiée conservée quand le catalogue avance, nouveauté signalée ; règle désactivée absente de `typesActifs` ; identifiants du catalogue uniques et chaque `apres-autre` pointe vers une règle existante ; version 3 : `plus-recent`
- [x] **Step 2: échec vérifié**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: catalogue de règles et format 2`

### Task 3: Actions

**Files:** Modify `src/donnees/actions.ts` ; Create `src/donnees/reglages.ts` ; Test `tests/actions.test.ts` (ajouts), `tests/reglages.test.ts`

**Interfaces — Produces:** `Contexte` perd `regles` et `cal`, tous deux tirés du suivi.

```ts
export interface Effet { creees: number; recalculees: number; retirees: number }
export function enregistrerType(d: Donnees, t: TypeEcheance, c: Contexte): Donnees;
export function activerType(d: Donnees, id: string, actif: boolean, c: Contexte): Donnees;
export function retablirType(d: Donnees, id: string, c: Contexte): Donnees;      // retour au catalogue
export function supprimerType(d: Donnees, id: string, c: Contexte): Donnees;     // règles créées seulement
export function mesurerEffet(avant: Donnees, apres: Donnees): Effet;             // affiché avant de valider
export function verifierType(t: TypeEcheance, d: Donnees): Record<string, string>;
export function cocherAction(d: Donnees, echeanceId: string, index: number, faite: boolean, c: Contexte): Donnees;
export function enregistrerRubriques(d: Donnees, r: Rubrique[], c: Contexte): Donnees;
export function modifierReglages(d: Donnees, r: Reglages, c: Contexte): Donnees;
export function visiteRepriseRequise(s: { maternite: boolean; maladiePro: boolean; accident30: boolean; autre60: boolean; dispense: boolean }): boolean;
export function creerRetour(d: Donnees, personneId: string, s: { reprise: DateIso; visite: boolean; entretien: boolean }, c: Contexte): Donnees;
```

**Comportement**

- Changer, activer ou désactiver une règle suit `premiereOccurrence` et ne touche que les échéances « à faire » non ajustées.
- `dernieres[regleId]` se saisit sur la fiche, pour les règles répétées après réalisation. La date est comprise entre l'entrée et aujourd'hui.
- Marquer comme faite une échéance crée aussi celles qui en dépendent (`apres-autre`), une seule fois.
- Les actions à cocher sont copiées dans l'échéance à sa création. Changer la règle ne modifie pas une liste déjà commencée.
- `creerRetour` : visite 8 jours calendaires après la reprise ; entretien à la date de reprise, sauf entretien connu dans les 12 mois précédents. Le journal dit « Échéance ajoutée. », sans motif.
- Dispense de visite : seulement si la visite de préreprise date de moins de 30 jours et n'a demandé aucun aménagement.

- [x] **Step 1: Écrire les tests** :

| Test | Attendu |
|---|---|
| Visite passée de 3 à 2 mois, 3 personnes dont une traitée et une ajustée | 1 recalculée, 2 inchangées, `Effet` exact |
| Règle désactivée puis réactivée | échéances à faire retirées puis recréées ; traitées conservées |
| Dernier entretien `2020-05-04` | échéance au `2024-05-04`, en retard |
| Dernière date future ou antérieure à l'entrée | refus en français |
| Mi-carrière faite le `2027-03-10` | entretien au `2027-05-10`, une seule fois |
| Suivi renforcé coché | visite d'information retirée, suivi renforcé appliqué |
| Rubrique utilisée par une règle supprimée | refus nommant la règle |
| Rubrique passée de texte à date avec valeurs saisies | refus, valeurs intactes |
| Chaque situation de reprise, plus la dispense | conforme à l'art. R4624-31 |
| `creerRetour` | aucun mot de la situation dans le suivi sérialisé |
| Alsace-Moselle activée | échéances en jours ouvrables recalculées |

- [x] **Step 2: échec vérifié**, **Step 3: écrire**, **Step 4: tests et types passent**
- [x] **Step 5: Commit** : `feat: gestion des règles et retour d'absence`

### Task 4: Écran « Règles »

**Files:** Create `src/interface/Regles.svelte`, `EditeurRegle.svelte` ; Modify `App.svelte`, `styles.css`, `textes.ts` ; Test `tests/textes.test.ts`

**Interfaces — Produces:** `phraseRegle(t: TypeEcheance, d: Donnees): string`.

- Liste par groupe, interrupteur, phrase de résumé, étiquettes « Prioritaire », « Modifiée », « Créée par vous », « Nouvelle version », nombre d'échéances à traiter.
- Éditeur en **phrase à trous**, avec exemple recalculé en direct sur une personne réelle concernée (sinon un exemple fictif annoncé comme tel). Départ possible : dates de la fiche et rubriques de type date.
- « Pour qui ? », « Me prévenir », « À faire », « Source ». Aucun contrat coché : refus expliqué.
- Avant d'enregistrer : « 8 échéances à recalculer. Celles déjà traitées et les dates que vous avez modifiées ne bougeront pas. », d'après `mesurerEffet`.
- « Nouvelle version » : les deux phrases côte à côte, « Garder la mienne » ou « Prendre la nouvelle ».
- Boutons « Dupliquer », « Revenir à la règle d'origine » (règle modifiée), « Supprimer » (règle créée, avec confirmation du nombre d'échéances retirées).
- Règle d'essai : pas d'éditeur, lien vers « Mon entreprise ».

- [x] **Step 1: Tester `phraseRegle`** : « 3 mois après la date d'entrée, puis tous les 5 ans » ; « 1 an après la date d'entrée, puis tous les 4 ans » ; « 2 jours ouvrables après la date d'entrée, pour les CDD » ; « À la fin de contrat, pour les CDD » ; « 2 mois avant la fin d'autorisation de travail »
- [x] **Step 2: Écrire les écrans**, **Step 3: tests, types et construction passent**
- [x] **Step 4: Contrôle de Claude** : fidélité à la maquette, clavier, création complète d'une règle « Permis » avec sa rubrique, 375 px
- [x] **Step 5: Commit** : `feat: écran des règles`

### Task 5: Personnes et suivi

**Files:** Modify `FichePersonne.svelte`, `Personnes.svelte`, `Volet.svelte`, `Echeances.svelte`, `textes.ts` ; Create `RetourAbsence.svelte`, `Rubriques.svelte`

- **Fiche** : rubriques visibles, puis « Dernières dates connues » avec les prochaines échéances calculées en direct. La section s'ouvre seule si l'entrée date de plus d'un an.
- **Rubriques** (depuis Personnes) : ajouter, renommer, ordonner, masquer, supprimer. Avertissement permanent : « N'enregistrez aucune information de santé. » Les rubriques visibles peuvent s'afficher en colonnes.
- **Retour après une absence** : depuis la fiche, comme dans la maquette, avec « Vos réponses ne sont pas enregistrées ». Rappel : les arrêts délivrés avant le 14/06/2026 suivent l'ancienne règle.
- **Volet d'une échéance** : liste « À faire » à cocher, comme dans la première maquette.
- **Tableau de bord** : étiquette « À préparer » dès la première alerte d'une échéance lointaine ; elle rejoint alors le groupe « Dans les 30 jours », renommé « À préparer » si elle est au-delà.
- `explication` s'appuie sur `phraseRegle` pour toutes les règles, au lieu de cas particuliers.

- [x] **Step 1: Écrire**, **Step 2: tests, types et construction passent**
- [x] **Step 3: Contrôle de Claude** : salarié de 2019 complété, reprise dans chaque situation, recherche du motif dans la mémoire et dans la copie (absent), cases conservées après réouverture
- [x] **Step 4: Commit** : `feat: salariés en poste, rubriques et retour d'absence`

### Task 6: Réglages, configuration et démonstration

**Files:** Modify `Entreprise.svelte`, `Accueil.svelte`, `App.svelte` ; Create `src/donnees/configuration.ts`, `src/donnees/demonstration.ts` ; Test `tests/configuration.test.ts`

**Interfaces — Produces:** `exporterConfiguration(d: Donnees): string` ; `lireConfiguration(texte: string): Configuration` ; `appliquerConfiguration(d: Donnees, k: Configuration, c: Contexte): Donnees` ; `suiviDemonstration(aujourdhui: DateIso): Donnees`.

- **Mon entreprise** : nom, logo (image réduite à 200 Ko au plus, jamais un SVG), Alsace-Moselle, jours non travaillés (au moins un jour travaillé), affichage **simple** ou **complet**. En simple, l'onglet « Règles » et les rubriques sont masqués, rien n'est perdu.
- **Partager ma configuration** : fichier lisible contenant règles, rubriques, réglages et convention. Exclus : personnes, échéances, journal, nom et logo de l'organisation. À l'ouverture : résumé, effet mesuré, confirmation, copie de sécurité.
- **Démonstration** : depuis l'accueil, dix personnes fictives, bandeau permanent « Démonstration » avec « Effacer et commencer ». Aucune copie automatique dans ce mode, et rien n'est repris dans le vrai suivi.

- [x] **Step 1: Écrire les tests** : aller-retour identique ; aucun nom, prénom, date de naissance ni matricule dans l'export d'un suivi rempli ; personnes et échéances traitées intactes après application ; copie chiffrée, fichier quelconque ou règle invalide refusés ; démonstration valide pour `lireDonnees` à trois dates différentes
- [x] **Step 2: échec vérifié**, **Step 3: écrire**, **Step 4: tests, types et construction passent**
- [x] **Step 5: Contrôle de Claude** à l'écran, **Step 6: Commit** : `feat: réglages, partage de configuration et démonstration`

---

## Contrôle final

- [x] **Claude** : suivi du lot 2 ouvert dans la nouvelle version ; volume de 20 000 échéances avec changement de règle ; recherche de données personnelles et d'appels externes ; alertes `npm audit` examinées
- [ ] **Vous** : créer une règle propre à votre entreprise sans aide. Si une étape vous arrête, c'est l'écran qu'il faut revoir

## À faire relire par un juriste (s'ajoute aux lots 1 et 2)

- Première date de l'état des lieux pour les salariés en poste avant la loi du 24 octobre 2025, et effet des anciens entretiens tous les deux ans.
- Entretien prévu dans les deux années précédant les 60 ans (art. L6315-1, V) : contenu particulier, non suivi par une règle séparée.
- Point de départ des 8 jours de la visite de reprise.

## Réalisation (23/12/2026)

- Tâche 1 par Codex. Tâches 2 à 6 par Claude, à la demande de l'utilisateur, Codex ayant atteint sa limite d'utilisation. **Une relecture par Codex reste à faire** : le code des tâches 2 à 6 n'a pas été relu par un autre que son auteur.
- Écarts : groupe « À préparer » séparé sur le tableau de bord (au lieu d'un groupe renommé) ; rubriques non affichées en colonnes ; une nouvelle date se crée directement depuis l'éditeur de règle.
- `npm audit` : 4 alertes modérées dans `glob` et `minimatch`, utilisés à la fabrication par `vite-plugin-pwa`, absents de l'application livrée. À revoir avant la mise en ligne.
