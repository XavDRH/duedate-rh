---
title: "Cahier des charges : DueDate RH"
date: "23 décembre 2026 — version 0.3, à valider"
lang: fr-FR
---

Le « pourquoi » et le périmètre sont dans le PRD. Ce document fixe le « quoi » et le « comment ». Priorités : **P1** indispensable en V1, **P2** souhaitable.

# 1. Environnement cible et contraintes

- Windows 11 ou 10, avec Edge ou Chrome à jour (Edge est fourni avec Windows).
- Rien à installer d'autre : ni `.exe`, ni Python, ni script, ni droits administrateur.
- Internet nécessaire à la première ouverture, puis **fonctionnement complet hors ligne**.
- Interface en français, dates au format JJ/MM/AAAA.
- Écran de référence 1366 × 768, mise à l'échelle Windows jusqu'à 150 %.
- Volume visé : 1 000 personnes, 20 000 échéances.
- Firefox et Safari : usage possible, sans copie automatique dans un fichier.

# 2. Choix techniques

## Approches étudiées

| Approche | Pour | Contre |
|---|---|---|
| **Application web installable, PWA (retenue)** | Un lien, un clic, pas de signature à payer, mises à jour automatiques | Mémoire liée au navigateur, à doubler par un fichier ; pas de rappel quand elle est fermée |
| Logiciel `.exe` (Tauri) | Fichiers et notifications Windows | Signature payante, sinon blocages de Windows |
| Fichier HTML unique | Aucun hébergement | Mémoire fragile, mises à jour à la main |

Le `.exe` reste possible plus tard : le moteur et l'interface seraient réutilisés.

## Pile

- Svelte + TypeScript + Vite, manifeste et service worker.
- IndexedDB pour la mémoire, avec schéma versionné.
- Moteur de calcul des échéances en TypeScript pur, indépendant de l'interface, couvert par des tests.
- Dépendances limitées au nécessaire ; aucune télémétrie, aucune ressource tierce.

# 3. Installation, hébergement et mises à jour

| Réf. | Exigence | Prio |
|---|---|---|
| INS-1 | Bouton « Installer DueDate RH » dans la page ; icône et fenêtre propres | P1 |
| INS-2 | Utilisable dans un onglet si l'installation est refusée | P1 |
| INS-3 | Hébergement de fichiers statiques en HTTPS ; aucun traitement côté serveur | P1 |
| INS-4 | Mise à jour proposée à l'ouverture, jamais imposée pendant une saisie ; données conservées | P1 |
| INS-5 | Politique de sécurité du contenu interdisant tout envoi vers un autre site | P1 |

L'adresse web doit être **définitive avant la diffusion** : la mémoire du navigateur est attachée à l'adresse, en changer obligerait chacun à restaurer sa sauvegarde.

# 4. Exigences fonctionnelles

## 4.1 Personnes et rubriques

| Réf. | Exigence | Prio |
|---|---|---|
| PER-1 | Créer, modifier, archiver, supprimer une personne | P1 |
| PER-2 | Champs de base : nom, prénom, matricule, date d'entrée, contrat, fin de contrat, catégorie, service, responsable, date de naissance (facultative) | P1 |
| PER-3 | Ajouter des rubriques (texte, date, nombre, liste, oui/non) ; renommer, ordonner, masquer | P1 |
| PER-4 | Import CSV ou collage depuis Excel : correspondance des colonnes, aperçu, erreurs ligne par ligne, rien n'est écrit avant confirmation | P1 |
| PER-5 | Un nouvel import met à jour sans doublon (clé : matricule, sinon nom + prénom + date d'entrée avec confirmation) | P1 |

## 4.2 Types d'échéances et règles

| Réf. | Exigence | Prio |
|---|---|---|
| ECH-1 | Règle = date de départ (rubrique) + décalage (jours, jours ouvrables, mois, années) + avant ou après + condition (contrat, catégorie) | P1 |
| ECH-2 | Répétition : aucune, fixe, ou relancée à partir de la date de réalisation | P1 |
| ECH-3 | Délais d'alerte par type (ex. 30, 15, 7 jours) | P1 |
| ECH-4 | Liste d'actions à cocher par type | P1 |
| ECH-5 | Créer, dupliquer, désactiver un type ; revenir au modèle d'origine | P1 |
| ECH-6 | Échéance ponctuelle saisie à la main, avec ou sans personne | P1 |
| ECH-7 | Si une date de départ change, recalcul des échéances à faire ; les échéances traitées et les dates ajustées à la main restent | P1 |
| ECH-8 | Une mise à jour de l'application n'écrase jamais un type modifié ; elle signale la nouveauté | P1 |

## 4.3 Suivi et rappels

| Réf. | Exigence | Prio |
|---|---|---|
| SUI-1 | Tableau de bord : en retard, 7 jours, 30 jours, plus tard ; filtres par type, service, responsable | P1 |
| SUI-8 | **Périodes d'essai prioritaires** : bloc à part en tête du tableau de bord, avec la date limite de décision tenant compte du délai de prévenance ; décisions « embauche confirmée », « essai renouvelé », « essai rompu » | P1 |
| SUI-2 | Statuts : à faire, fait (date), reporté (date et motif court), sans objet | P1 |
| SUI-3 | Historique des modifications de chaque échéance | P1 |
| SUI-4 | À l'ouverture, synthèse des retards et des échéances proches ; pastille sur l'icône | P1 |
| SUI-5 | Aide pour activer l'ouverture automatique à la connexion, si le navigateur la propose | P2 |
| SUI-6 | Export `.ics` d'une ou plusieurs échéances avec alarmes, libellé anonymisable | P1 |
| SUI-7 | Export CSV et impression de la liste filtrée | P1 |

Fermée, l'application ne peut pas notifier : c'est le calendrier de l'utilisateur (Outlook ou autre) qui porte les rappels. L'écran des rappels le dit clairement.

## 4.4 Réglages

| Réf. | Exigence | Prio |
|---|---|---|
| REG-1 | Mode **simple** (tableau de bord et personnes) ou **complet** (règles, rubriques, historique) | P1 |
| REG-4 | **Convention collective** indiquée une fois pour l'entreprise ; durées d'essai et de renouvellement par statut. La plus courte entre loi, convention et contrat s'applique, et l'écran dit laquelle. Durées recopiées par l'utilisateur en V1 ; conventions préremplies seulement après relecture juridique | P1 |
| REG-2 | Nom de l'organisation, logo, jours fériés (option Alsace-Moselle), jours non travaillés | P1 |
| REG-3 | Export et import de la configuration, sans aucune donnée personnelle | P1 |

## 4.5 Mémoire et sauvegarde

| Réf. | Exigence | Prio |
|---|---|---|
| MEM-1 | Tout est enregistré au fil de la saisie et retrouvé à la réouverture, y compris l'historique | P1 |
| MEM-2 | Demander au navigateur un stockage persistant et afficher la réponse | P1 |
| MEM-3 | **Copie automatique** dans un fichier choisi par l'utilisateur (Documents ou dossier réseau), après chaque modification | P1 |
| MEM-4 | État toujours visible : « Copie à jour à 14:32 » ou « Copie interrompue », avec un bouton pour la rétablir | P1 |
| MEM-5 | Mémoire vide au démarrage : proposer d'abord de rouvrir la copie existante | P1 |
| MEM-6 | Une seule fenêtre peut écrire à la fois ; les autres passent en lecture | P1 |
| SAV-1 | Copies et sauvegardes chiffrées par mot de passe (AES-GCM), demandé à la création et à la restauration ; avertissement : mot de passe perdu = copie illisible | P1 |
| SAV-2 | Restauration avec aperçu et copie de sécurité préalable | P1 |
| SAV-3 | Sans copie automatique, rappel de sauvegarde tous les 7 jours (réglable) | P1 |
| SAV-4 | Copie de sécurité avant toute évolution du schéma | P1 |

La mémoire est propre à un poste, une session Windows et un navigateur. Pour changer de poste, on restaure la copie. Le fichier n'est pas un outil de partage : deux personnes ne doivent pas l'utiliser en même temps.

## 4.6 Retours des utilisateurs

| Réf. | Exigence | Prio |
|---|---|---|
| AVI-1 | Bouton « Donner mon avis » : ouvre la messagerie avec un message prérempli (version de l'application, trois questions), modifiable, envoyé par l'utilisateur lui-même | P1 |
| AVI-2 | Aucune donnée de salarié ni envoi automatique ; sans messagerie, le texte et l'adresse peuvent être copiés | P1 |
| AVI-3 | Une invitation après 30 jours d'usage, affichée une seule fois | P2 |

# 5. Modèles d'échéances livrés

Ce sont des **aides au suivi**, pas un avis juridique. La convention collective, un accord ou le contrat peuvent prévoir autre chose. Chaque modèle affiche sa source et sa date de vérification.

| Modèle | Règle par défaut | Source (consultée le 23/12/2026) |
|---|---|---|
| Fin de période d'essai CDI | Ouvriers et employés 2 mois, techniciens et agents de maîtrise 3 mois, cadres 4 mois ; durée plus courte ou renouvellement saisis à la main | [service-public, période d'essai](https://entreprendre.service-public.gouv.fr/vosdroits/F1643) |
| Fin de période d'essai CDD | 1 jour par semaine, au plus 2 semaines (CDD de 6 mois ou moins) ou 1 mois (au-delà) | même source |
| Délai de prévenance (rupture par l'employeur, essai d'au moins 1 semaine) | 24 h, 48 h, 2 semaines ou 1 mois selon la présence | même source |
| Transmission du contrat CDD | 2 jours ouvrables après l'embauche | art. L1242-13 |
| Visite d'information et de prévention | Au plus 3 mois après la prise de poste (certains cas : avant l'affectation) ; renouvellement au plus tous les 5 ans | art. R4624-10 et R4624-16 |
| Suivi individuel renforcé | Renouvellement au plus tous les 4 ans, visite intermédiaire au plus 2 ans après ; examen d'embauche saisi à part | art. R4624-28 |
| Visite de mi-carrière | Année civile des 45 ans, sauf accord de branche | art. L4624-2-2 |
| Visite de reprise | Le jour de la reprise, au plus tard 8 jours après | art. R4624-31 |
| Entretien de parcours professionnel | Dans la 1re année, puis tous les 4 ans (accord possible, jamais plus de 4 ans) | art. L6315-1 |
| État des lieux récapitulatif | Tous les 8 ans d'ancienneté (le premier peut avoir lieu 7 ans après le premier entretien) | art. L6315-1, II |
| Entretien au retour d'absence | À proposer après les absences listées par la loi, sauf entretien dans les 12 mois précédents | art. L6315-1, I |
| Entretien après la mi-carrière | Dans les 2 mois de la visite de mi-carrière | art. L6315-1, IV |
| Renouvellement d'autorisation de travail | À demander dans le courant du 2e mois précédant l'expiration | art. R5221-32 |
| Modèles libres | Habilitations, permis, fin de CDD, médaille du travail | à renseigner par l'utilisateur |

**Visite de reprise et santé.** Un assistant pose les questions (congé maternité ; maladie professionnelle ; accident du travail d'au moins 30 jours ; maladie ou accident non professionnel d'au moins 60 jours ; dispense après préreprise) puis crée l'échéance **sans enregistrer les réponses**. La rédaction en vigueur depuis le 15/06/2026 s'applique aux arrêts délivrés après la publication du décret n° 2026-503 ; les arrêts antérieurs sont à traiter à la main.

**À vérifier avant diffusion** : calcul exact du terme de la période d'essai, de la date limite de décision et effet des suspensions ; accords antérieurs sur la périodicité des entretiens ; suivi adapté (travail de nuit, handicap, jeunes) ; vérification du titre de travail avant embauche. Une relecture par un juriste en droit social est requise.

# 6. Données et protection

Tables principales : `personne`, `rubrique`, `valeur`, `type_echeance`, `echeance`, `journal`, `reglage`.

- Données RH stockées dans le navigateur, sur le poste, et dans la copie choisie par l'utilisateur ; aucune n'est transmise. L'hébergeur ne voit que les visites de la page (adresse IP).
- La mémoire du navigateur n'est pas chiffrée par l'application en V1 (les copies le sont) : la protection repose sur la session Windows et le chiffrement du disque. L'écran d'accueil le recommande.
- Suppression réelle d'une personne et de son historique sur demande ; archivage avec durée de conservation réglable et rappel de purge.
- Aucune rubrique de santé fournie ; avertissement à la création d'une rubrique libre.
- L'employeur reste responsable du traitement : l'application fournit un modèle de fiche pour le registre RGPD.

# 7. Exigences de qualité

- Démarrage en moins de 3 secondes, tableau de bord en moins de 1 seconde au volume visé.
- Utilisable au clavier, contrastes conformes WCAG 2.1 AA.
- Messages en français courant, sans code d'erreur brut ; toute suppression est confirmée.
- Écritures en transaction : une coupure ne laisse pas la base incohérente.

# 8. Recette

| Cas | Résultat attendu |
|---|---|
| Installation depuis Edge, compte Windows standard | Icône créée, application lancée |
| Coupure d'internet, puis réouverture | Tout fonctionne |
| Fermeture, redémarrage du PC, réouverture | Personnes, échéances et historique intacts |
| Effacement des données du navigateur | Copie rouverte, contenu identique |
| Deux fenêtres ouvertes | Une seule écrit, l'autre est en lecture |
| Mise à jour de l'application | Données intactes |
| Cadre embauché en CDI le 01/09/2026 | Fin d'essai : 31/12/2026 |
| Un mois à partir du 31/01/2027 | 28/02/2027, sans débordement sur mars |
| Délai en jours ouvrables à cheval sur un férié mobile | Férié exclu |
| CDD de 10 semaines | Essai : 10 jours |
| Import de 100 lignes dont 3 fautives | 97 proposées, 3 expliquées |
| Date d'entrée corrigée après traitement d'une échéance | L'échéance traitée ne bouge pas |
| Sauvegarde puis restauration sur un autre poste | Contenu identique ; mauvais mot de passe refusé |
| Export de la configuration | Aucune donnée personnelle dans le fichier |

Les dates attendues des cas juridiques sont à confirmer par le relecteur avant d'être figées en tests.

# 9. Lots et livrables

1. **Moteur de dates** et ses tests (essai, jours ouvrables, répétitions).
2. **Socle** : application installable, mémoire et copie automatique, personnes, tableau de bord.
3. **Règles, réglages et modèles** fournis.
4. **Import, calendrier, exports, bouton d'avis.**
5. **Guides, dépôt ouvert, mise en ligne, recette et diffusion**, puis collecte des retours.

Livrables : application en ligne, code source, tests, fiche RGPD type, liste des règles avec sources, et les quatre documents ci-dessous.

| Livrable | Contenu et critère d'acceptation |
|---|---|
| **Guide d'installation** | 2 pages au plus : une action par étape, une capture par étape, aucun terme technique. Couvre l'installation, le choix du fichier de copie et « si ça ne marche pas ». Une personne non technique réussit seule en le suivant |
| **Guide utilisateur** | Organisé par besoin (« ajouter un salarié », « adapter une règle », « changer de PC »), avec captures. Chapitre obligatoire « **Modifier une date** » : cliquer sur le nom, puis sur « modifier la date » ; revenir à la date calculée ; retrouver le changement dans l'historique ; différence avec « Reporter » ; pour une seule personne, sinon adapter la règle. Guide accessible aussi depuis l'application, hors ligne |
| **Dépôt GitHub ouvert** | Code, licence libre, page d'accueil (`README`) en français reprenant les guides et le lien vers l'application. Aucune donnée personnelle, ni dans les fichiers ni dans l'historique |

Les guides sont écrits à la fin, sur l'application réelle. Les captures utilisent uniquement le jeu de démonstration.

# 10. Décisions à prendre

Décidé : application web installable, avec mémoire sur le poste ; produit **gratuit**, sans pilote, retours demandés aux adoptants.

Restent à décider :

1. Adresse web définitive et hébergeur (GitHub Pages, lié au dépôt ouvert, est la piste la plus simple).
2. Adresse de réception des retours, qui sera publique, et licence libre du code.
3. Qui relit les règles juridiques, et à quel rythme.
