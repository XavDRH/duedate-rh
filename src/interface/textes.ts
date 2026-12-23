import { ajouterAnnees, ajouterJours, type DateIso } from '../moteur/dates';
import { essaiDe } from '../donnees/actions';
import type { Donnees, EcheanceSuivie, Personne } from '../donnees/modele';

const mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const pluriel = (n: number, mot: string) => n + ' ' + mot + (n > 1 ? 's' : '');
export const nom = (p: Personne) => p.prenom + ' ' + p.nom;
export const traitee = (e: EcheanceSuivie) => e.statut === 'fait' || e.statut === 'sans-objet';
export const couleur = (jours: number) => jours < 0 ? 'r' : jours <= 7 ? 's' : 'n';

export function court(date: DateIso) {
  const jour = Number(date.slice(-2));
  return (jour === 1 ? '1er' : jour) + ' ' + mois[Number(date.slice(5, 7)) - 1];
}

export function jourJournal(quand: string) {
  const date = new Date(quand);
  return court(new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
}

export function dateLongue(date: DateIso, complete = false) {
  const texte = new Date(date).toLocaleDateString('fr-FR', complete
    ? { dateStyle: 'full', timeZone: 'UTC' } : { month: 'long', timeZone: 'UTC' });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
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
    return { debut, mois: dateLongue(ajouterJours(debut, 3)) };
  });
}

const chiffres = (date: DateIso) => date.split('-').reverse().join('/');

export function explication(d: Donnees, e: EcheanceSuivie, p?: Personne) {
  if (!e.regleId || !p) return 'Date saisie par vous.';
  const entree = " après la date d'entrée, le " + chiffres(p.dateEntree) + '.';
  if (e.regleId === 'visite') return '3 mois' + entree;
  if (e.regleId === 'entretien') {
    const precedent = d.echeances.find(v => v.personneId === p.id && v.regleId === e.regleId &&
      v.id !== e.id && traitee(v) && ajouterAnnees(v.realiseeLe ?? v.date, 4) === e.dateCalculee);
    if (!precedent) return '1 an' + entree;
    return (precedent.realiseeLe ? '4 ans après le précédent entretien, le ' : '4 ans après la date prévue, le ')
      + chiffres(precedent.realiseeLe ?? precedent.date) + '.';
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
