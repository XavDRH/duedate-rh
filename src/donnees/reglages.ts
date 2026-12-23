import { ajouterJours, ajouterMois, type DateIso } from '../moteur/dates';
import { actualiser, enregistrer, nouvelle, retirer, traitee, type Contexte } from './actions';
import { CATALOGUE } from './catalogue';
import {
  configurationValide, tousLesTypes, typeDe, typesActifs, valeurValide,
  type Donnees, type Reglages, type Rubrique, type TypeEcheance,
} from './modele';

const DATES_FICHE = ['dateEntree', 'dateFinContrat', 'dateNaissance'];
const modele = (id: string) => CATALOGUE.find(t => t.id === id);
export const estFournie = (id: string) => !!modele(id);

/** Dates qui peuvent servir de départ à une règle : identifiant et nom affiché. */
export function departs(d: Pick<Donnees, 'rubriques'>): [string, string][] {
  return [['dateEntree', 'la date d’entrée'], ['dateFinContrat', 'la fin de contrat'], ['dateNaissance', 'la date de naissance'],
    ...d.rubriques.filter(r => r.type === 'date').map((r): [string, string] => [r.id,
      /^(fin|date) /i.test(r.nom) ? 'la ' + r.nom.charAt(0).toLowerCase() + r.nom.slice(1) : '« ' + r.nom + ' »'])];
}

export function verifierType(t: TypeEcheance, d: Donnees): Record<string, string> {
  const erreurs: Record<string, string> = {};
  if (!t.libelle.trim()) erreurs.libelle = 'Donnez un nom à la règle.';
  else if (tousLesTypes(d).some(v => v.id !== t.id && v.libelle.trim().toLocaleLowerCase('fr') === t.libelle.trim().toLocaleLowerCase('fr')))
    erreurs.libelle = 'Une autre règle porte déjà ce nom.';
  if ('decalage' in t.calcul) {
    const { valeur } = t.calcul.decalage;
    if (!Number.isInteger(valeur) || valeur < 0 || valeur > 999) erreurs.calcul = 'Indiquez un nombre entier entre 0 et 999.';
  }
  if ('depart' in t.calcul && !DATES_FICHE.includes(t.calcul.depart)
    && !d.rubriques.some(r => 'depart' in t.calcul && r.id === t.calcul.depart && r.type === 'date'))
    erreurs.calcul = 'Choisissez la date de départ.';
  if (t.conditions.some(x => x.champ === 'contrat' && !x.valeurs.length)) erreurs.contrat = 'Cochez au moins un type de contrat.';
  if (t.actions.some(a => !a.trim())) erreurs.actions = 'Complétez ou retirez l’action vide.';
  return erreurs;
}

const dependantes = (d: Donnees, id: string) => typesActifs(d).filter(t => t.id === id
  || (t.calcul.type === 'apres-autre' && t.calcul.regleId === id));

export function enregistrerType(d: Donnees, t: TypeEcheance, c: Contexte): Donnees {
  const erreur = Object.values(verifierType(t, d))[0];
  if (erreur) throw new Error(erreur);
  const actuelle = typeDe(d, t.id), origine = modele(t.id);
  if (actuelle?.prioritaire && JSON.stringify(actuelle.calcul) !== JSON.stringify(t.calcul))
    throw new Error('Les durées d’essai se règlent dans « Mon entreprise ».');
  const { versionModele: _, ...reste } = t;
  const type: TypeEcheance = { ...reste, libelle: t.libelle.trim(), ...(origine && { versionModele: origine.versionModele }) };
  const suite = { ...d, types: { ...d.types, [t.id]: type } };
  if (!configurationValide(suite as unknown as Record<string, unknown>)) throw new Error('Cette règle est incomplète.');
  return actualiser(suite, d.personnes, c, undefined, dependantes(suite, t.id));
}

/** Retire les échéances à faire d'une règle, sauf celles ajustées à la main. */
export function sansOuvertes(d: Donnees, id: string): Donnees {
  return retirer(d, new Set(d.echeances.filter(e => e.regleId === id && e.statut === 'a-faire' && !e.ajusteeManuellement).map(e => e.id)));
}

export function activerType(d: Donnees, id: string, actif: boolean, c: Contexte): Donnees {
  if (!typeDe(d, id)) throw new Error('Cette règle n’existe plus.');
  const suite = { ...d, revision: d.revision + 1, desactives: d.desactives.filter(v => v !== id).concat(actif ? [] : id) };
  return actif ? actualiser(suite, d.personnes, c, undefined, dependantes(suite, id)) : sansOuvertes(suite, id);
}

export function retablirType(d: Donnees, id: string, c: Contexte): Donnees {
  if (!modele(id)) throw new Error('Cette règle n’a pas de version d’origine.');
  const { [id]: _, ...types } = d.types;
  const suite = { ...d, types };
  return actualiser(suite, d.personnes, c, undefined, dependantes(suite, id));
}

export function supprimerType(d: Donnees, id: string, _c: Contexte): Donnees {
  if (modele(id)) throw new Error('Une règle fournie se désactive, elle ne se supprime pas.');
  const { [id]: _, ...types } = d.types;
  return sansOuvertes({ ...d, revision: d.revision + 1, types, desactives: d.desactives.filter(v => v !== id) }, id);
}

export function enregistrerRubriques(d: Donnees, rubriques: Rubrique[], c: Contexte): Donnees {
  const noms = rubriques.map(r => r.nom.trim().toLocaleLowerCase('fr'));
  if (noms.some(n => !n)) throw new Error('Donnez un nom à chaque rubrique.');
  if (new Set(noms).size < noms.length) throw new Error('Deux rubriques portent le même nom.');
  if (rubriques.some(r => r.type === 'liste' && !r.choix?.length)) throw new Error('Indiquez les choix possibles de chaque liste.');
  for (const ancienne of d.rubriques) {
    const nouvelleVersion = rubriques.find(r => r.id === ancienne.id);
    const regle = tousLesTypes(d).find(t => ('depart' in t.calcul && t.calcul.depart === ancienne.id) || t.conditions.some(x => x.champ === ancienne.id));
    if (regle && nouvelleVersion?.type !== ancienne.type)
      throw new Error('« ' + ancienne.nom + ' » sert à la règle « ' + regle.libelle + ' ». Modifiez d’abord cette règle.');
    if (nouvelleVersion && d.personnes.some(p => p.rubriques[ancienne.id] && !valeurValide(nouvelleVersion, p.rubriques[ancienne.id])))
      throw new Error('Des valeurs déjà saisies dans « ' + ancienne.nom + ' » ne conviennent plus. Corrigez-les d’abord.');
  }
  const gardees = new Set(rubriques.map(r => r.id));
  const personnes = d.personnes.map(p => Object.keys(p.rubriques).every(id => gardees.has(id)) ? p
    : { ...p, rubriques: Object.fromEntries(Object.entries(p.rubriques).filter(([id]) => gardees.has(id))) });
  const suite = { ...d, rubriques: rubriques.map(r => ({ ...r, nom: r.nom.trim() })), personnes };
  if (!configurationValide(suite as unknown as Record<string, unknown>)) throw new Error('Vérifiez les rubriques.');
  return actualiser(suite, personnes, c);
}

export function modifierReglages(d: Donnees, reglages: Reglages, c: Contexte): Donnees {
  const suite = { ...d, reglages };
  if (new Set(reglages.joursNonTravailles).size > 6) throw new Error('Gardez au moins un jour travaillé dans la semaine.');
  if (!configurationValide(suite as unknown as Record<string, unknown>)) throw new Error('Vérifiez les réglages.');
  return actualiser(suite, d.personnes, c);
}

export interface Situation { maternite: boolean; maladiePro: boolean; accident30: boolean; autre60: boolean; dispense: boolean }

// Code du travail, article R4624-31 (rédaction en vigueur depuis le 15/06/2026). La situation n'est jamais enregistrée.
export function visiteRepriseRequise({ dispense, ...cas }: Situation): boolean {
  return Object.values(cas).some(Boolean) && !dispense;
}

export function entretienRecent(d: Donnees, personneId: string, reprise: DateIso): boolean {
  const limite = ajouterMois(reprise, -12);
  const connue = d.personnes.find(p => p.id === personneId)?.dernieres.entretien;
  return (!!connue && connue >= limite) || d.echeances.some(e => e.personneId === personneId && e.regleId === 'entretien'
    && traitee(e) && !!e.realiseeLe && e.realiseeLe >= limite);
}

export function creerRetour(d: Donnees, personneId: string, s: { reprise: DateIso; visite: boolean; entretien: boolean }, c: Contexte): Donnees {
  let suite = d;
  const ajouter = (libelle: string, date: DateIso) => suite = enregistrer(suite, nouvelle(c, personneId, libelle, date), 'Échéance ajoutée.', c);
  if (s.visite) ajouter('Visite de reprise', ajouterJours(s.reprise, 8));
  if (s.entretien && !entretienRecent(d, personneId, s.reprise)) ajouter('Entretien au retour d’absence', s.reprise);
  if (suite === d) throw new Error('Aucune échéance à créer pour ce retour.');
  return suite;
}
