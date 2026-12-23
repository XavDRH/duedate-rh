import { ajouterJours, verifierDate, type DateIso } from './dates';

export interface Calendrier {
  joursNonTravailles: number[];
  alsaceMoselle: boolean;
}

export const CALENDRIER_OUVRABLE: Calendrier = {
  joursNonTravailles: [0],
  alsaceMoselle: false,
};

// Algorithme grégorien de Meeus, avec un décalage à partir du 22 mars.
function dimanchePaques(annee: number): DateIso {
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  return ajouterJours(`${String(annee).padStart(4, '0')}-03-22`, h + l - 7 * m);
}

export function joursFeries(annee: number, alsaceMoselle: boolean): DateIso[] {
  const paques = dimanchePaques(annee);
  const prefixe = paques.slice(0, 5);
  const feries = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25']
    .map(jour => prefixe + jour);
  feries.push(ajouterJours(paques, 1), ajouterJours(paques, 39), ajouterJours(paques, 50));
  if (alsaceMoselle) feries.push(ajouterJours(paques, -2), prefixe + '12-26');
  return [...new Set(feries)].sort();
}

export function ajouterJoursOuvrables(d: DateIso, n: number, cal: Calendrier): DateIso {
  const repos = cal.joursNonTravailles;
  if ([0, 1, 2, 3, 4, 5, 6].every(jour => repos.includes(jour))) {
    throw new Error('Aucun jour travaillé dans la semaine');
  }
  if (!Number.isSafeInteger(n)) throw new Error('Nombre de jours invalide');

  let date = verifierDate(d);
  let annee: number | undefined;
  let feries: DateIso[] = [];
  const sens = Math.sign(n);
  while (n !== 0) {
    date = ajouterJours(date, sens);
    const jour = new Date(date);
    if (repos.includes(jour.getUTCDay())) continue;
    if (annee !== jour.getUTCFullYear()) {
      annee = jour.getUTCFullYear();
      feries = joursFeries(annee, cal.alsaceMoselle);
    }
    if (!feries.includes(date)) n -= sens;
  }
  return date;
}
