import { actualiser, type Contexte } from './actions';
import { sansOuvertes } from './reglages';
import { configurationValide, entrepriseValide, tousLesTypes, type Donnees, type TypeEcheance } from './modele';

const FORMAT = 'duedate-rh-configuration';
export type Configuration = Pick<Donnees, 'types' | 'desactives' | 'rubriques' | 'reglages' | 'entreprise'>;

/** Règles, rubriques, réglages et convention. Ni personne, ni échéance, ni nom ou logo de l'organisation. */
export function exporterConfiguration({ types, desactives, rubriques, reglages, entreprise }: Donnees): string {
  const { mode, alsaceMoselle, joursNonTravailles } = reglages;
  return JSON.stringify({ format: FORMAT, version: 1, types, desactives, rubriques, reglages: { mode, alsaceMoselle, joursNonTravailles }, entreprise }, null, 2);
}

export function lireConfiguration(texte: string): Configuration {
  let k: Record<string, unknown> | null = null;
  try { k = JSON.parse(texte); } catch { /* Refusé juste après. */ }
  if (k?.format === 'duedate-rh') throw new Error('Ce fichier est une copie de suivi, pas une configuration. Utilisez « Ouvrir ma copie ».');
  if (k?.format !== FORMAT) throw new Error('Ce fichier n’est pas une configuration DueDate RH.');
  if (typeof k.version === 'number' && k.version > 1) throw new Error('Cette configuration vient d’une version plus récente. Mettez à jour l’application.');
  const reglages = typeof k.reglages === 'object' && k.reglages ? { ...k.reglages, organisation: '', logo: undefined } : null;
  const { types, desactives, rubriques, entreprise } = k;
  const configuration = { types, desactives, rubriques, reglages, entreprise };
  if (!configurationValide(configuration) || !entrepriseValide(entreprise)) throw new Error('Cette configuration est abîmée ou incomplète.');
  return configuration as Configuration;
}

const cle = (s: string) => s.trim().toLocaleLowerCase('fr');

/** Adopte la configuration sans rien perdre : les rubriques et les règles créées ici sont conservées. */
export function appliquerConfiguration(d: Donnees, k: Configuration, c: Contexte): Donnees {
  const rubriques = d.rubriques.map(r => ({ ...r }));
  const identifiants = new Map<string, string>(); // rubrique importée → rubrique locale équivalente
  for (const r of k.rubriques) {
    const locale = rubriques.find(v => v.id === r.id && v.type === r.type) ?? rubriques.find(v => cle(v.nom) === cle(r.nom) && v.type === r.type);
    if (locale) {
      identifiants.set(r.id, locale.id);
      if (r.type === 'liste') locale.choix = [...new Set([...locale.choix ?? [], ...r.choix ?? []])];
      continue;
    }
    const id = rubriques.some(v => v.id === r.id) ? c.nouvelId() : r.id;
    identifiants.set(r.id, id);
    rubriques.push({ ...r, id, nom: rubriques.some(v => cle(v.nom) === cle(r.nom)) ? r.nom + ' (importée)' : r.nom });
  }
  const traduire = (t: TypeEcheance): TypeEcheance => ({ ...t,
    calcul: 'depart' in t.calcul ? { ...t.calcul, depart: identifiants.get(t.calcul.depart) ?? t.calcul.depart } : t.calcul,
    conditions: t.conditions.map(x => ({ ...x, champ: identifiants.get(x.champ) ?? x.champ })) });
  const crees = Object.fromEntries(Object.entries(d.types).filter(([, t]) => t.versionModele === undefined));
  const types: Donnees['types'] = { ...crees };
  for (const [id, t] of Object.entries(k.types)) {
    const noms = tousLesTypes({ types }).filter(v => v.id !== id).map(v => cle(v.libelle));
    types[id] = { ...traduire(t), libelle: noms.includes(cle(t.libelle)) ? t.libelle + ' (importée)' : t.libelle };
  }
  const desactives = [...new Set([...k.desactives, ...d.desactives.filter(id => id in crees && !(id in k.types))])];
  const { organisation, logo } = d.reglages;
  const suite: Donnees = { ...d, types, desactives, rubriques, entreprise: k.entreprise,
    reglages: { ...k.reglages, organisation, ...(logo && { logo }) } };
  if (!configurationValide(suite as unknown as Record<string, unknown>)) throw new Error('Cette configuration ne peut pas être appliquée.');
  return desactives.reduce(sansOuvertes, actualiser(suite, d.personnes, c));
}
