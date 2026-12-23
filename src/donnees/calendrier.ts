import { ajouterJours, dateFr, type DateIso } from '../moteur/dates';
import { typeDe, type Donnees, type EcheanceSuivie } from './modele';
import { traitee } from './actions';

export interface OptionsCalendrier { anonyme: boolean; rappelsSepares: boolean }

const compact = (d: DateIso) => d.replaceAll('-', '');
const proteger = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

// RFC 5545 : 75 octets au plus par ligne, sans couper un caractère.
function plier(ligne: string): string {
  const encodeur = new TextEncoder();
  const morceaux: string[] = [];
  let morceau = '', taille = 0;
  for (const c of ligne) {
    const n = encodeur.encode(c).length;
    if (taille + n > (morceaux.length ? 74 : 75)) { morceaux.push(morceau); morceau = ''; taille = 0; }
    morceau += c;
    taille += n;
  }
  return [...morceaux, morceau].join('\r\n ');
}

/** Fichier .ics pour Outlook et les autres agendas. Un essai y figure à sa date limite de décision. */
export function creerCalendrier(d: Donnees, echeances: EcheanceSuivie[], options: OptionsCalendrier, maintenant: string): string {
  const personnes = new Map(d.personnes.map(p => [p.id, p]));
  const horodatage = maintenant.replace(/\.\d+/, '').replace(/[-:]/g, '');
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DueDate RH//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  const evenement = (uid: string, date: DateIso, titre: string, description: string, alarme: number | null) => {
    lignes.push('BEGIN:VEVENT', 'UID:' + uid + '@duedate-rh', 'DTSTAMP:' + horodatage, 'SEQUENCE:' + d.revision,
      'DTSTART;VALUE=DATE:' + compact(date), 'DTEND;VALUE=DATE:' + compact(ajouterJours(date, 1)),
      'SUMMARY:' + proteger(titre), 'DESCRIPTION:' + proteger(description), 'TRANSP:TRANSPARENT');
    // Une journée entière commence à minuit : l'alarme sonne à 9 h, le bon jour.
    if (alarme !== null) lignes.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + proteger(titre),
      'TRIGGER:' + (alarme ? '-P' + (alarme - 1) + 'DT15H' : 'PT9H'), 'END:VALARM');
    lignes.push('END:VEVENT');
  };
  for (const e of echeances) {
    if (traitee(e)) continue;
    const p = personnes.get(e.personneId ?? '');
    const qui = p && (options.anonyme ? p.prenom.charAt(0) + '. ' + p.nom.charAt(0) + '.' : p.prenom + ' ' + p.nom);
    const date = e.decisionAvant ?? e.date;
    const titre = (e.decisionAvant ? 'Décider : ' : '') + e.libelle + (qui ? ', ' + qui : '');
    const description = [e.decisionAvant && 'Fin de l’essai le ' + dateFr(e.date) + '.', ...e.actions.filter(a => !a.faite).map(a => '- ' + a.texte)]
      .filter(Boolean).join('\n');
    const alertes = [...typeDe(d, e.regleId)?.alertes ?? [7]].sort((a, b) => b - a);
    evenement(e.id, date, titre, description, options.rappelsSepares ? 0 : alertes[0] ?? 0);
    if (options.rappelsSepares) for (const jours of alertes) if (jours && ajouterJours(date, -jours) >= maintenant.slice(0, 10))
      evenement(e.id + '-' + jours, ajouterJours(date, -jours), 'Dans ' + jours + ' jours : ' + titre, 'Échéance le ' + dateFr(date) + '.', 0);
  }
  return [...lignes, 'END:VCALENDAR'].map(plier).join('\r\n') + '\r\n';
}
