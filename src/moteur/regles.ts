import { ajouterAnnees, ajouterJours, ajouterMois, verifierDate, type DateIso } from './dates';
import { ajouterJoursOuvrables, type Calendrier } from './feries';
import { calculerEssai, type DureeEssai } from './essai';

export type Fiche = Record<string, string | undefined>;
export interface Decalage { valeur: number; unite: 'jours' | 'ouvrables' | 'mois' | 'annees' }
export type Calcul =
  | { type: 'apres-autre'; regleId: string; decalage: Decalage }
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
  prioritaire?: boolean;
  calcul: Calcul;
  conditions: { champ: string; valeurs: string[]; sauf?: boolean }[]; // toutes doivent être vraies
  repetition: Repetition;
}

export function appliquerDecalage(d: DateIso, dec: Decalage, sens: 'avant' | 'apres', cal: Calendrier): DateIso {
  const n = sens === 'avant' ? -dec.valeur : dec.valeur;
  switch (dec.unite) {
    case 'jours': return ajouterJours(d, n);
    case 'ouvrables': return ajouterJoursOuvrables(d, n, cal);
    case 'mois': return ajouterMois(d, n);
    case 'annees': return ajouterAnnees(d, n);
  }
}

function lireDuree(texte?: string): DureeEssai | undefined {
  if (texte === undefined) return undefined;
  const duree = /^(\d+)\s+(jours?|mois)$/.exec(texte.trim());
  if (!duree) throw new Error('Indiquez la durée en jours ou en mois');
  return { valeur: Number(duree[1]), unite: duree[2] === 'mois' ? 'mois' : 'jours' };
}

export function conditionsRemplies(regle: Regle, fiche: Fiche): boolean {
  return regle.conditions.every(({ champ, valeurs, sauf }) => {
    const valeur = fiche[champ];
    return (valeur !== undefined && valeurs.includes(valeur)) !== !!sauf;
  });
}

export function calculerEcheance(regle: Regle, fiche: Fiche, cal: Calendrier): DateIso | null {
  if (!conditionsRemplies(regle, fiche)) return null;

  const { calcul } = regle;
  if (calcul.type === 'apres-autre') return null;
  const depart = fiche['depart' in calcul ? calcul.depart : 'dateEntree'];
  const debut = depart ? verifierDate(depart) : null;
  const finContrat = calcul.type === 'essai-cdd' && fiche.dateFinContrat ? verifierDate(fiche.dateFinContrat) : undefined;
  if (!debut) return null;

  switch (calcul.type) {
    case 'decalage':
      return appliquerDecalage(debut, calcul.decalage, calcul.sens, cal);
    case 'fin-annee-age':
      return ajouterAnnees(debut, calcul.age).slice(0, 4) + '-12-31';
    case 'essai-cdi':
    case 'essai-cdd': {
      const { categorie, suspension = '0' } = fiche;
      if (!/^\d+$/.test(suspension.trim())) throw new Error('Indiquez le nombre de jours de suspension');
      return calculerEssai({
        debut, finContrat, contrat: calcul.type === 'essai-cdi' ? 'CDI' : 'CDD',
        categorie: categorie === 'ouvrier-employe' || categorie === 'technicien-maitrise' || categorie === 'cadre'
          ? categorie : undefined,
        convention: lireDuree(fiche.essaiConvention),
        auContrat: lireDuree(fiche.essaiContrat),
        suspension: Number(suspension),
      })?.fin ?? null;
    }
  }
}
