import { type DateIso } from '../moteur/dates';
import type { Categorie } from '../moteur/essai';
import { ajouterPersonne, modifierPersonne, verifierPersonne, type Contexte, type SaisiePersonne } from './actions';
import { dateValide, typesActifs, valeurValide, type Donnees, type Personne } from './modele';

export const LIMITE = 5000;
const plat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export interface Champ { id: string; titre: string; requis?: boolean; synonymes: string[] }
export function champs(d: Donnees): Champ[] {
  return [
    { id: 'nom', titre: 'Nom', requis: true, synonymes: ['nom', 'nom de famille', 'nom usuel', 'nom d usage'] },
    { id: 'prenom', titre: 'Prénom', requis: true, synonymes: ['prenom', 'prenoms'] },
    { id: 'dateEntree', titre: 'Date d’entrée', requis: true, synonymes: ['date d entree', 'date entree', 'entree', 'date d embauche', 'date embauche', 'embauche', 'date d arrivee', 'debut de contrat', 'date de debut', 'date debut contrat'] },
    { id: 'contrat', titre: 'Contrat', requis: true, synonymes: ['contrat', 'type de contrat', 'type contrat', 'nature du contrat'] },
    { id: 'dateFinContrat', titre: 'Fin de contrat', synonymes: ['fin de contrat', 'date de fin', 'date fin contrat', 'date de fin de contrat', 'fin cdd', 'echeance contrat', 'date de sortie'] },
    { id: 'categorie', titre: 'Catégorie', synonymes: ['categorie', 'statut', 'categorie professionnelle', 'csp', 'qualification', 'college'] },
    { id: 'matricule', titre: 'Matricule', synonymes: ['matricule', 'n matricule', 'numero', 'identifiant', 'id'] },
    { id: 'service', titre: 'Service', synonymes: ['service', 'departement', 'direction', 'equipe'] },
    { id: 'responsable', titre: 'Responsable', synonymes: ['responsable', 'manager', 'n 1', 'superieur', 'responsable hierarchique'] },
    { id: 'dateNaissance', titre: 'Date de naissance', synonymes: ['date de naissance', 'naissance', 'ne le', 'date naissance'] },
    ...typesActifs(d).filter(t => t.repetition.type === 'apres-realisation').map(t => ({ id: 'derniere:' + t.id, titre: 'Dernière date : ' + t.libelle,
      synonymes: [plat('dernière date ' + t.libelle), ...({ entretien: ['dernier entretien', 'dernier entretien professionnel', 'date dernier entretien', 'entretien professionnel'],
        visite: ['derniere visite', 'derniere visite medicale', 'date derniere visite', 'visite medicale'] }[t.id] ?? [])] })),
    ...d.rubriques.map(r => ({ id: 'rubrique:' + r.id, titre: r.nom, synonymes: [plat(r.nom)] })),
  ];
}

/** Associe chaque colonne à un champ d'après son titre ; '' = ignorée. */
export function deviner(entetes: string[], liste: Champ[]): string[] {
  const pris = new Set<string>();
  return entetes.map(e => {
    const champ = liste.find(c => !pris.has(c.id) && (plat(c.titre) === plat(e) || c.synonymes.includes(plat(e))));
    if (champ) pris.add(champ.id);
    return champ?.id ?? '';
  });
}

const MOIS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec'];

/** Dates d'Excel : 01/09/2026, 1-9-26, 2026-09-01, 1 sept. 2026, ou le numéro de jour interne. */
export function lireDate(texte: string, aujourdhui: DateIso): DateIso | null {
  const t = texte.trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?.*$/, '');
  let a: number, m: number, j: number, r: RegExpExecArray | null;
  if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) [a, m, j] = [+r[1]!, +r[2]!, +r[3]!];
  else if ((r = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4}|\d{2})$/.exec(t))) [j, m, a] = [+r[1]!, +r[2]!, +r[3]!];
  else if ((r = /^(\d{1,2})(?:er)?[-/. ]+([a-z]+)[-/. ]+(\d{4}|\d{2})$/.exec(t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()))) {
    m = MOIS.findIndex(x => r![2]!.startsWith(x)) + 1;
    [j, a] = [+r[1]!, +r[3]!];
  } else if (/^\d{5}$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + +t * 86_400_000).toISOString().slice(0, 10);
  else return null;
  if (a < 100) a += a > +aujourdhui.slice(2, 4) + 10 ? 1900 : 2000;
  const date = [a, String(m).padStart(2, '0'), String(j).padStart(2, '0')].join('-');
  return dateValide(date) ? date : null;
}

export function lireContrat(texte: string): Personne['contrat'] | null {
  const t = ' ' + plat(texte) + ' ';
  if (!t.trim()) return null;
  if (/ (cdi|indeterminee?) /.test(t)) return 'CDI';
  if (/ (cdd|determinee?) /.test(t)) return 'CDD';
  return 'Autre';
}

export function lireCategorie(texte: string): Categorie | null {
  const t = ' ' + plat(texte) + ' ';
  if (/ non cadres? /.test(t)) return null;
  if (/ (cadres?|ingenieurs?) /.test(t)) return 'cadre';
  if (/ (techniciens?|technicienne|maitrise|tam) /.test(t)) return 'technicien-maitrise';
  if (/ (ouvriers?|ouvriere|employes?|employee) /.test(t)) return 'ouvrier-employe';
  return null;
}

export interface Ligne {
  numero: number; // dans le fichier, titres compris
  nom: string; etat: 'nouvelle' | 'modifiee' | 'identique' | 'a-confirmer' | 'erreur';
  id?: string; saisie?: SaisiePersonne; erreurs: string[]; remarques: string[];
}

const cle = (nom: string, prenom: string) => plat(nom) + '|' + plat(prenom);

export function preparer(d: Donnees, tableau: string[][], colonnes: string[], aujourdhui: DateIso): Ligne[] {
  const rubriques = new Map(d.rubriques.map(r => [r.id, r]));
  const vues = new Map<string, number>();
  const matricules = new Map(d.personnes.filter(p => p.matricule).map(p => [plat(p.matricule!), p]));
  const noms = new Map<string, Personne[]>();
  for (const p of d.personnes) noms.set(cle(p.nom, p.prenom), [...noms.get(cle(p.nom, p.prenom)) ?? [], p]);

  return tableau.slice(1).map((cellules, i): Ligne => {
    const numero = i + 2, erreurs: string[] = [], remarques: string[] = [];
    const s: Record<string, unknown> = {}, valeurs: Record<string, string> = {}, dernieres: Record<string, string> = {};
    colonnes.forEach((champ, k) => {
      const v = (cellules[k] ?? '').trim();
      if (!champ || !v) return;
      const date = (titre: string) => {
        const lue = lireDate(v, aujourdhui);
        if (!lue) erreurs.push(titre + ' illisible : « ' + v + ' ».');
        return lue;
      };
      if (champ === 'dateEntree' || champ === 'dateFinContrat' || champ === 'dateNaissance') {
        const lue = date({ dateEntree: 'Date d’entrée', dateFinContrat: 'Fin de contrat', dateNaissance: 'Date de naissance' }[champ]);
        if (lue) s[champ] = lue;
      } else if (champ === 'contrat') s.contrat = lireContrat(v);
      else if (champ === 'categorie') {
        const categorie = lireCategorie(v);
        if (categorie) s.categorie = categorie;
        else remarques.push('Catégorie « ' + v + ' » non reconnue, à préciser sur la fiche.');
      } else if (champ.startsWith('derniere:')) {
        const lue = date('Dernière date');
        if (lue && lue > aujourdhui) erreurs.push('Dernière date dans le futur : « ' + v + ' ».');
        else if (lue) dernieres[champ.slice(9)] = lue;
      } else if (champ.startsWith('rubrique:')) {
        const r = rubriques.get(champ.slice(9));
        if (!r) return;
        const lue = r.type === 'date' ? date(r.nom) : r.type === 'nombre' ? v.replace(/\s/g, '').replace(',', '.')
          : r.type === 'oui-non' ? (/^(oui|o|x|1|vrai)$/.test(plat(v)) ? 'oui' : /^(non|n|0|faux)$/.test(plat(v)) ? 'non' : v)
          : r.type === 'liste' ? r.choix?.find(c => plat(c) === plat(v)) ?? v : v;
        if (lue && valeurValide(r, lue)) valeurs[r.id] = lue;
        else if (lue) erreurs.push(r.nom + ' : valeur « ' + v + ' » refusée.');
      } else s[champ] = v;
    });

    const nom = [s.prenom, s.nom].filter(Boolean).join(' ') || 'Ligne ' + numero;
    const homonymes = noms.get(cle(String(s.nom ?? ''), String(s.prenom ?? ''))) ?? [];
    const parMatricule = s.matricule ? matricules.get(plat(String(s.matricule))) : undefined;
    const memeEntree = homonymes.find(p => p.dateEntree === s.dateEntree && (!s.matricule || !p.matricule));
    const existante = parMatricule ?? memeEntree ?? (homonymes.length === 1 && (!s.matricule || !homonymes[0]!.matricule) ? homonymes[0] : undefined);
    const sure = !!(parMatricule ?? memeEntree);
    if (parMatricule && !homonymes.includes(parMatricule) && s.nom)
      remarques.push('Même matricule que ' + parMatricule.prenom + ' ' + parMatricule.nom + ' : le nom sera remplacé.');

    // Une cellule vide n'efface jamais une valeur déjà saisie.
    const { id, archivee: _, ...ancienne } = existante ?? { id: undefined, archivee: false };
    const saisie = { ...ancienne, ...s,
      rubriques: { ...existante?.rubriques, ...valeurs }, dernieres: { ...existante?.dernieres, ...dernieres } } as SaisiePersonne;
    if (saisie.contrat !== 'CDD') {
      if (s.dateFinContrat) remarques.push('Fin de contrat ignorée : le contrat n’est pas un CDD.');
      delete saisie.dateFinContrat;
    }
    if (saisie.contrat !== 'CDI' && !saisie.categorie) delete saisie.categorie;
    const lues = erreurs.join(' ');
    for (const [champ, texte] of Object.entries(verifierPersonne(saisie)))
      if (!(champ.startsWith('date') && lues.includes({ dateEntree: 'Date d’entrée', dateFinContrat: 'Fin de contrat', dateNaissance: 'Date de naissance' }[champ] ?? '§'))) erreurs.push(texte);

    const signature = s.matricule ? 'm|' + plat(String(s.matricule)) : cle(String(s.nom ?? ''), String(s.prenom ?? '')) + '|' + s.dateEntree;
    if (vues.has(signature)) erreurs.push('Déjà présente à la ligne ' + vues.get(signature) + '.');
    else if (!erreurs.length) vues.set(signature, numero);

    if (erreurs.length) return { numero, nom, etat: 'erreur', erreurs, remarques };
    if (saisie.contrat === 'CDI' && !saisie.categorie && !remarques.some(r => r.startsWith('Catégorie'))) remarques.push('Sans catégorie, la fin d’essai ne sera pas calculée.');
    if (!existante) return { numero, nom, etat: 'nouvelle', saisie, erreurs, remarques };
    if (!sure) {
      remarques.unshift('Une personne du même nom existe, entrée le ' + existante.dateEntree.split('-').reverse().join('/') + '.');
      return { numero, nom, etat: 'a-confirmer', id, saisie, erreurs, remarques };
    }
    const trier = (v: object) => JSON.stringify(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, typeof x === 'object' ? Object.entries(x as object).sort() : x]).sort());
    return { numero, nom, etat: trier(saisie) === trier(ancienne) ? 'identique' : 'modifiee', id, saisie, erreurs, remarques };
  });
}

export type Choix = 'mettre-a-jour' | 'ajouter' | 'ignorer';
export function importer(d: Donnees, lignes: Ligne[], choix: Record<number, Choix>, c: Contexte): Donnees {
  let suite = d;
  for (const l of lignes) {
    if (!l.saisie || l.etat === 'erreur' || l.etat === 'identique') continue;
    const decision = l.etat === 'nouvelle' ? 'ajouter' : l.etat === 'modifiee' ? 'mettre-a-jour' : choix[l.numero] ?? 'ignorer';
    if (decision === 'ajouter') suite = ajouterPersonne(suite, l.saisie, c);
    else if (decision === 'mettre-a-jour') suite = modifierPersonne(suite, l.id!, l.saisie, c);
  }
  return suite;
}

/** Titres et exemple du modèle à remplir. */
export function modeleImport(d: Donnees): string[][] {
  const liste = champs(d);
  const exemple: Record<string, string> = { nom: 'Lemoine', prenom: 'Julie', dateEntree: '16/11/2026', contrat: 'CDI', categorie: 'Employé', service: 'Commerce' };
  return [liste.map(c => c.titre), liste.map(c => exemple[c.id] ?? '')];
}
