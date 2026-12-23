# DueDate RH

**Chaque échéance RH, à temps. Gratuitement, sur votre PC.**

Indiquez une date d'entrée : DueDate RH calcule la suite et vous dit quoi faire, et quand. Périodes d'essai, visites médicales, entretiens, fins de CDD, autorisations de travail.

![Tableau de bord de DueDate RH](public/aide/images/tableau-de-bord.png)

### [Ouvrir DueDate RH](https://xavdrh.github.io/duedate-rh/) · [L'installer en 5 étapes](https://xavdrh.github.io/duedate-rh/aide/installation.html) · [Le guide](https://xavdrh.github.io/duedate-rh/aide/utilisation.html)

*Pour l'essayer sans rien saisir : « Voir une démonstration » sur l'écran d'accueil.*

## Un don à la communauté RH

Les grandes entreprises ont un SIRH. Beaucoup de PME ont un tableur, un agenda et une personne qui porte tout de mémoire. DueDate RH est pour elles : gratuit, sans abonnement, sans compte, sans version payante cachée.

- **Les périodes d'essai d'abord**, avec le dernier jour pour décider, délai de prévenance compris.
- **Douze règles prêtes à l'emploi**, [chacune avec sa source](docs/REGLES.md), à adapter à votre convention.
- **Vos propres règles**, écrites comme une phrase à trous.
- **Import par copier-coller depuis Excel**, rappels dans Outlook, export et impression.
- **Vos données restent sur votre PC**, avec une copie chiffrée. Aucune statistique d'usage. [Fiche RGPD à compléter](docs/FICHE-RGPD.md).

## Ce qu'il faut savoir

- DueDate RH aide au suivi. **Il ne remplace pas un conseil juridique**, et ses règles n'ont pas encore été relues par un juriste.
- Fermé, il ne peut pas vous prévenir : confiez les rappels à votre calendrier.
- Il est prévu pour une personne à la fois, sous Windows, avec Edge ou Chrome. Avec Firefox ou Safari, la copie se fait à la main.
- Mot de passe de la copie perdu : elle est illisible, sans recours.

## Limite de responsabilité

DueDate RH est un outil gratuit, fourni en l'état et sans garantie. Il est utilisé sous la seule responsabilité de son utilisateur, à qui il revient de vérifier les dates et les règles avant toute décision.

Dans les limites permises par la loi, Xavier Massy ne pourra en aucun cas être tenu responsable d'une erreur générée par cet outil, ni de ses conséquences : date fausse, échéance manquée, règle inexacte ou dépassée, perte de données.

## Donner son avis

Une règle fausse, un écran peu clair, une idée ? Écrivez à [linkedXav@gmail.com](mailto:linkedXav@gmail.com?subject=Mon%20avis%20sur%20DueDate%20RH) ou [ouvrez un sujet](https://github.com/XavDRH/duedate-rh/issues), sans jamais citer de salarié.

## Pour les développeurs

Svelte 5, TypeScript et Vite. Aucun serveur, aucune dépendance à l'exécution.

```
npm install
npm run dev      # développement
npm test         # tests
npm run types    # vérification des types
npm run build    # construction dans dist/
```

| Dossier | Contenu |
|---|---|
| `src/moteur` | Calcul des dates, sans interface ni horloge |
| `src/donnees` | Modèle, règles, mémoire, chiffrement, import et export |
| `src/application` | État partagé et enregistrement |
| `src/interface` | Écrans |
| `public/aide` | Guides, disponibles hors ligne |

Une règle fournie se modifie dans `src/donnees/catalogue.ts` : augmentez son `versionModele`, citez l'article et la date de vérification.

## Licence

[MIT](LICENSE). Composants tiers : [licences](public/licences.txt).
