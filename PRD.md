---
title: "PRD : DueDate RH"
date: "23 décembre 2026 — version 0.3, à valider"
lang: fr-FR
---

# 1. Le problème

Les services RH suivent de nombreuses échéances (fin de période d'essai, entretiens, visites médicales, fins de CDD, titres de séjour, habilitations) dans des tableurs, des agendas et des mémoires individuelles. Une échéance manquée a un coût : essai devenu définitif, contrat requalifié, abondement du CPF, salarié sans autorisation de travail.

## Ce que disent les études, et ce qu'elles ne disent pas

- Les baromètres Tissot / PayFit « Les RH au quotidien » décrivent une fonction freinée par l'administratif ; l'édition 2024 place la paie en tête du temps passé ; les éditions 2021 et 2022 citent le souhait d'alléger la saisie et la ressaisie.
- **Aucun chiffre trouvé ne mesure les échéances oubliées.** Ces données viennent d'extraits de recherche, les rapports complets n'ont pas été lus.
- L'intérêt de ce produit est donc une **hypothèse à confirmer** auprès de 5 à 8 praticiens RH avant d'aller au-delà de la première version.

# 2. La proposition

**DueDate RH**, produit **gratuit**. Signature : « Chaque échéance RH, à temps. »

Une application web qui s'installe en un clic depuis Edge ou Chrome (icône sur le bureau, fenêtre propre), sans compte ni base de données en ligne. Elle garde en mémoire, sur le poste, les personnes, les échéances et leur historique. Elle calcule les échéances à partir de quelques dates, les signale à temps et se paramètre sans informaticien.

> « Je saisis la date d'embauche une fois ; l'outil me dit quoi faire, et quand. »

# 3. Utilisateurs

Cible prioritaire : les PME avec un RH ou un service RH qui manque d'outils pour suivre ses échéances.

| Persona | Contexte | Attente |
|---|---|---|
| Assistant·e ou chargé·e RH (principal) | PME de 20 à 300 salariés, suit tout dans Excel | Ne rien oublier, sans ressaisir |
| RRH de proximité (référent) | Fixe les règles, rend compte | Adapter à la convention collective, voir les retards |
| Informatique ou prestataire (occasionnel) | Contrôle les installations | Rien à déployer, aucune donnée RH qui sort du poste |

# 4. Objectifs et mesures de réussite

| Objectif | Mesure |
|---|---|
| Démarrage sans aide | Installation puis première échéance en moins de 10 minutes (chronométré en recette, puis retours) |
| Pas de ressaisie | 100 salariés importés depuis Excel en moins de 15 minutes |
| Paramétrage autonome | Créer un type d'échéance personnalisé sans documentation |
| Fiabilité | Aucune erreur de calcul sur les cas de recette |
| Utilité | Les retours d'adoptants disent l'ouvrir au moins chaque semaine |

Il n'y aura **pas de pilote**. Sans télémétrie, l'usage n'est connu que par les retours volontaires : ces mesures restent indicatives.

# 5. Périmètre

## Version 1 (indispensable)

1. **Tableau de bord** : en retard, cette semaine, ce mois, plus tard.
2. **Personnes** : liste à rubriques personnalisables, import CSV ou collage depuis Excel.
3. **Types d'échéances** : modèles fournis, modifiables, et création libre.
4. **Calcul automatique** à partir des dates de la fiche, avec ajustement manuel tracé.
5. **Traiter une échéance** : fait, reportée, sans objet, avec note et liste d'actions.
6. **Rappels** : export vers le calendrier (fichier `.ics`), alertes à l'ouverture, pastille sur l'icône.
7. **Réglages** : rubriques, listes, délais d'alerte, mode simple ou complet, nom et logo.
8. **Mémoire durable** : données conservées d'une ouverture à l'autre, copie automatique dans un fichier du poste, sauvegarde et restauration chiffrées, **partage de la configuration** sans données personnelles.
9. **Export** de la liste des échéances (CSV, impression).
10. **Donner mon avis** : un bouton qui prépare un e-mail de retour, sans aucune donnée de salarié.

## Version 2 (après retours)

Modèles de courriers, préparation d'e-mails, vue calendrier, lecture directe des fichiers `.xlsx`.

## Hors périmètre

Paie, gestion des congés et des temps, partage multi-utilisateur en temps réel, stockage des données en ligne, application mobile, IA, conseil juridique.

# 6. Parcours principaux

**Premier lancement.** L'utilisateur ouvre le lien et clique sur « Installer ». Trois écrans : choisir l'emplacement de la copie automatique, choisir les modèles d'échéances utiles, importer ou saisir les personnes. Un jeu de démonstration effaçable est proposé.

**Matin type.** L'utilisateur ouvre l'outil, traite les retards, coche les actions faites.

**Nouvelle embauche.** Il saisit la fiche (nom, date d'entrée, contrat, catégorie) : essai, visite d'information et entretien de parcours apparaissent seuls.

**Adaptation.** Le référent duplique un modèle, change la durée selon sa convention collective, exporte la configuration ; un collègue l'importe.

# 7. Principes produit

- **Utile sans paramétrage**, adaptable ensuite.
- **L'outil propose, le RH décide** : chaque date est modifiable et chaque règle affiche sa source.
- **Les données restent sur le poste.**
- **Pas de donnée de santé** : ni motif d'arrêt, ni diagnostic, ni avis médical.

# 8. Risques

| Risque | Réponse |
|---|---|
| Une règle change ou la convention collective diffère | Règles modifiables, source et date de vérification affichées |
| L'utilisateur se croit alerté alors que l'outil est fermé | Rappels portés par le calendrier (`.ics`), message explicite |
| Données du navigateur effacées (nettoyage, règle d'entreprise) | Copie automatique dans un fichier, état de la copie toujours visible, restauration en un clic |
| Installation d'applications web bloquée par l'informatique | L'outil fonctionne aussi dans un simple onglet |
| Poste perdu ou en panne | Rappel de sauvegarde, sauvegarde chiffrée hors du poste |
| Une seule personne détient l'information | Assumé en V1 ; restauration possible sur un autre poste |
| Besoin mal estimé (aucun pilote) | V1 réduite, bouton d'avis, décision sur la V2 d'après les retours |
| Peu ou pas de retours | Invitation discrète après 30 jours d'usage, affichée une seule fois |

# 9. Décisions prises et points ouverts

| Sujet | Décision du 23/12/2026 |
|---|---|
| Nom | DueDate RH |
| Prix | Gratuit |
| Cible | PME avec un RH ou un service RH peu outillé |
| Pilote | Aucun ; retours demandés aux adoptants |
| Forme | Application web installable, sans `.exe` ni signature |
| Mémoire | Obligatoire, pour assurer le suivi dans le temps |
| Esprit | Un don à la communauté RH |
| Code | Dépôt GitHub ouvert |
| Accompagnement | Guide d'installation et guide utilisateur pour un public non technique |

Points ouverts : adresse qui reçoit les retours ; adresse web et hébergement ; licence du code ; vérification du nom (marques INPI, nom de domaine).
