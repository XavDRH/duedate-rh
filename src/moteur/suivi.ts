import { ajouterJours, ecartJours, verifierDate, type DateIso } from './dates';
import type { Calendrier } from './feries';
import { appliquerDecalage, calculerEcheance, type Fiche, type Regle, type Repetition } from './regles';

export interface Echeance {
  date: DateIso;
  statut: 'a-faire' | 'fait' | 'reporte' | 'sans-objet';
  ajusteeManuellement: boolean;
}

export function prochaineOccurrence(
  rep: Repetition, prevue: DateIso, realisee: DateIso, cal: Calendrier, origine: DateIso = prevue,
): DateIso | null {
  if (rep.type === 'aucune') return null;
  const { valeur, unite } = rep.intervalle;
  if (valeur <= 0) throw new Error('L’intervalle doit être strictement positif.');
  if (rep.type === 'apres-realisation') return appliquerDecalage(realisee, rep.intervalle, 'apres', cal);

  verifierDate(prevue);
  for (let k = 1; ; k++) {
    const date = appliquerDecalage(origine, { valeur: k * valeur, unite }, 'apres', cal);
    if (date > prevue) return date;
  }
}

export function premiereOccurrence(
  regle: Regle, fiche: Fiche, cal: Calendrier, aujourdhui: DateIso, derniere?: DateIso,
): DateIso | null {
  const origine = calculerEcheance(regle, fiche, cal);
  if (!origine) return null;
  const { repetition } = regle;
  if (repetition.type === 'apres-realisation' && derniere !== undefined)
    return prochaineOccurrence(repetition, origine, derniere, cal);
  if (origine >= aujourdhui) return origine;
  if (repetition.type !== 'fixe') return null;
  // La recherche est strictement postérieure à la date fournie.
  return prochaineOccurrence(repetition, ajouterJours(aujourdhui, -1), origine, cal, origine);
}

export function recalculer(e: Echeance, nouvelleDate: DateIso): Echeance {
  if (e.statut !== 'a-faire' || e.ajusteeManuellement) return e;
  return { ...e, date: verifierDate(nouvelleDate) };
}

export function classer(date: DateIso, aujourdhui: DateIso): 'retard' | '7-jours' | '30-jours' | 'plus-tard' {
  const jours = ecartJours(aujourdhui, date);
  if (jours < 0) return 'retard';
  if (jours <= 7) return '7-jours';
  if (jours <= 30) return '30-jours';
  return 'plus-tard';
}
