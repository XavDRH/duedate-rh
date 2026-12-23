import { ajouterJours, dateFr, ecartJours, type DateIso } from '../moteur/dates';
import { essaiDe, fiche, traitee, type Effet } from '../donnees/actions';
import { typeDe, type Donnees, type EcheanceSuivie, type Personne, type TypeEcheance } from '../donnees/modele';
import { departs } from '../donnees/reglages';
import type { Decalage } from '../moteur/regles';
export { dateFr, traitee };

const pluriel = (n: number, mot: string) => n + ' ' + mot + (n > 1 ? 's' : '');
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const nom = (p: Personne) => p.prenom + ' ' + p.nom;
export const couleur = (jours: number) => jours < 0 ? 'r' : jours <= 7 ? 's' : 'n';

const jourLocal = (instant: Date) => new Date(instant.getTime() - instant.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const jourJournal = (quand: string) => dateFr(jourLocal(new Date(quand)));

/** « Mercredi 23/12/2026 » */
export const jourEtDate = (date: DateIso) =>
  majuscule(new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' })) + ' ' + dateFr(date);
const nomDuMois = (date: DateIso) => majuscule(new Date(date).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' }));

/** Date et heure pour un nom de fichier, où la barre oblique est interdite : « 23-12-2026 18h47 ». */
export function horodatage(instant = new Date()): string {
  const [heures, minutes] = [instant.getHours(), instant.getMinutes()].map(v => String(v).padStart(2, '0'));
  return dateFr(jourLocal(instant)).replaceAll('/', '-') + ' ' + heures + 'h' + minutes;
}

export function delaiEnMots(jours: number) {
  if (jours < 0) return pluriel(-jours, 'jour') + ' de retard';
  return jours === 0 ? "aujourd'hui" : jours === 1 ? 'demain' : 'dans ' + jours + ' jours';
}

export function phraseDuJour(essais: number, retards: number, septJours: number) {
  const phrase = [];
  if (essais) phrase.push(pluriel(essais, 'période') + " d'essai à décider");
  if (retards) phrase.push(pluriel(retards, 'échéance') + ' en retard');
  if (!essais && septJours) phrase.push((retards ? septJours : pluriel(septJours, 'échéance')) + ' dans les 7 jours');
  return phrase.join(', ') || 'Tout est à jour';
}

export function semaines(aujourdhui: DateIso, n: number) {
  const lundi = ajouterJours(aujourdhui, -((new Date(aujourdhui).getUTCDay() + 6) % 7));
  return Array.from({ length: n }, (_, i) => {
    const debut = ajouterJours(lundi, 7 * i);
    return { debut, mois: nomDuMois(ajouterJours(debut, 3)) };
  });
}

export function effetEnMots({ creees, recalculees, retirees }: Effet): string {
  return [[creees, 'à ajouter'], [recalculees, 'à recalculer'], [retirees, 'à retirer']].filter(([n]) => n)
    .map(([n, quoi], i) => (i ? String(n) : pluriel(n as number, 'échéance')) + ' ' + quoi).join(', ');
}

/** Échéance lointaine dont la première alerte est atteinte. */
export function aPreparer(d: Donnees, e: EcheanceSuivie, aujourdhui: DateIso): boolean {
  return ecartJours(aujourdhui, e.date) <= Math.max(0, ...(typeDe(d, e.regleId)?.alertes ?? []));
}


const UNITES = { jours: ['jour', 'jours'], ouvrables: ['jour ouvrable', 'jours ouvrables'], mois: ['mois', 'mois'], annees: ['an', 'ans'] };
export const dureeEnMots = ({ valeur, unite }: Decalage) => valeur + ' ' + UNITES[unite][valeur > 1 ? 1 : 0];

function phraseCalcul(t: TypeEcheance, d: Pick<Donnees, 'types' | 'rubriques'>): string {
  const { calcul } = t;
  switch (calcul.type) {
    case 'essai-cdi': return 'Selon la loi, votre convention et le contrat';
    case 'essai-cdd': return 'Selon la durée du contrat';
    case 'fin-annee-age': return 'Avant la fin de l’année des ' + calcul.age + ' ans';
    case 'apres-autre': return dureeEnMots(calcul.decalage) + ' après « ' + (typeDe(d, calcul.regleId)?.libelle ?? '') + ' »';
    case 'decalage': {
      const depart = departs(d).find(([id]) => id === calcul.depart)?.[1] ?? 'une date supprimée';
      if (!calcul.decalage.valeur) return majuscule(depart.startsWith('«') ? 'à la date ' + depart : 'à ' + depart);
      return dureeEnMots(calcul.decalage) + (calcul.sens === 'avant' ? ' avant ' : ' après ') + depart;
    }
  }
}

export function phraseRegle(t: TypeEcheance, d: Pick<Donnees, 'types' | 'rubriques'>): string {
  let texte = phraseCalcul(t, d);
  if (t.repetition.type !== 'aucune') {
    const { valeur, unite } = t.repetition.intervalle;
    texte += ', puis ' + (valeur === 1 && unite === 'annees' ? 'chaque année' : valeur === 1 && unite === 'mois' ? 'chaque mois'
      : 'tous les ' + dureeEnMots(t.repetition.intervalle));
  }
  if (!t.prioritaire) for (const { champ, valeurs, sauf } of t.conditions) {
    if (champ === 'contrat') texte += ', pour les ' + valeurs.map(v => v === 'Autre' ? 'autres contrats' : v).join(' et ');
    else if (champ === 'suiviRenforce') texte += sauf ? ', hors suivi renforcé' : ', en suivi renforcé';
  }
  return texte;
}

export function explication(d: Donnees, e: EcheanceSuivie, p?: Personne) {
  if (!e.regleId || !p) return 'Date saisie par vous.';
  const type = typeDe(d, e.regleId);
  if (!type) return 'La règle a été supprimée. La date a été conservée dans votre suivi.';
  if (!type.prioritaire) {
    const { calcul, repetition } = type;
    if (calcul.type === 'apres-autre') return phraseCalcul(type, d) + '.';
    if (repetition.type === 'apres-realisation') {
      const precedent = d.echeances.filter(v => v.personneId === p.id && v.regleId === e.regleId && v.id !== e.id && traitee(v)
        && v.date <= e.date).at(-1);
      const connue = precedent ? precedent.realiseeLe ?? precedent.date : p.dernieres[type.id];
      if (connue) return dureeEnMots(repetition.intervalle)
        + (precedent && !precedent.realiseeLe ? ' après la date prévue, le ' : ' après la précédente réalisation, le ') + dateFr(connue) + '.';
    }
    const depart = 'depart' in calcul ? fiche(d, p)[calcul.depart] : undefined;
    return phraseCalcul(type, d) + (depart && calcul.type === 'decalage' ? ', le ' + dateFr(depart) : '')
      + (repetition.type === 'fixe' && e.date > e.origine ? ', puis tous les ' + dureeEnMots(repetition.intervalle) : '') + '.';
  }
  const essai = essaiDe(d, p);
  if (!essai) return 'La date a été conservée dans votre suivi.';
  const convention = p.contrat === 'CDI' && p.categorie ? d.entreprise.essais[p.categorie]?.duree : undefined;
  const duree = essai.base === 'contrat' ? p.essaiContrat : convention;
  let texte = 'Durée maximale prévue par la loi.';
  if (essai.base !== 'loi' && duree) {
    const source = essai.base === 'contrat' ? 'Le contrat' : 'Votre convention';
    texte = source + ' prévoit ' + (duree.unite === 'mois' ? duree.valeur + ' mois' : pluriel(duree.valeur, 'jour'));
    if (p.contrat === 'CDI' && p.categorie) {
      const [categorie, maximum] = {
        cadre: ['un cadre', 4], 'technicien-maitrise': ['un technicien ou agent de maîtrise', 3],
        'ouvrier-employe': ['un ouvrier ou employé', 2],
      }[p.categorie];
      texte += ' pour ' + categorie + ', moins que les ' + maximum + ' mois de la loi';
    }
    texte += '.';
  } else if (!convention && p.contrat === 'CDI') {
    texte += ' Votre convention peut être plus courte : indiquez-la dans Mon entreprise.';
  }
  if (e.essaiRenouvele) texte += ' La période d’essai a été renouvelée.';
  if (p.suspension) texte += ' La suspension prolonge l’essai de ' + pluriel(p.suspension, 'jour') + '.';
  return texte;
}
