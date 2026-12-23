// Convention à confirmer par un juriste. Le dernier jour est inclus, soit la date
// d'arrivée moins un jour. Si le mois d'arrivée n'a pas le jour de départ,
// on garde le dernier jour de ce mois sans retirer un jour.
// En CDD, on compte un jour calendaire par semaine entière de contrat,
// plafonné à 14 jours jusqu'à 6 mois de contrat et à un mois au-delà.
import { ajouterJours, ajouterMois, ecartJours, type DateIso } from './dates';

export type Categorie = 'ouvrier-employe' | 'technicien-maitrise' | 'cadre';

function finEnMois(debut: DateIso, mois: number): DateIso {
  const arrivee = ajouterMois(debut, mois);
  return arrivee.slice(-2) === debut.slice(-2) ? ajouterJours(arrivee, -1) : arrivee;
}

export function finEssaiCdi(debut: DateIso, categorie: Categorie): DateIso {
  const mois = { 'ouvrier-employe': 2, 'technicien-maitrise': 3, cadre: 4 };
  return finEnMois(debut, mois[categorie]);
}

export function finEssaiCdd(debut: DateIso, finContrat: DateIso): DateIso | null {
  const jours = ecartJours(debut, finContrat) + 1;
  if (jours <= 0) throw new Error('La fin du contrat précède son début');
  const semaines = Math.floor(jours / 7);
  if (semaines === 0) return null;

  if (finContrat <= finEnMois(debut, 6)) {
    return ajouterJours(debut, Math.min(semaines, 14) - 1);
  }
  const fin = ajouterJours(debut, semaines - 1);
  const plafond = finEnMois(debut, 1);
  return fin < plafond ? fin : plafond;
}

export function dateLimiteDecision(debut: DateIso, finEssai: DateIso): DateIso {
  const jours = ecartJours(debut, finEssai) + 1;
  if (jours <= 0) throw new Error('La fin de l’essai précède son début');
  if (jours < 7) return finEssai;

  const unMois = ajouterMois(debut, 1);
  const troisMois = ajouterMois(debut, 3);
  for (let date = finEssai; date > debut; date = ajouterJours(date, -1)) {
    const finPrevenance = date >= troisMois ? ajouterMois(date, 1)
      : date >= unMois ? ajouterJours(date, 14)
      : ajouterJours(date, ecartJours(debut, date) < 8 ? 1 : 2);
    if (finPrevenance <= finEssai) return date;
  }
  return debut;
}
