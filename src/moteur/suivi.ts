import { ecartJours, verifierDate, type DateIso } from './dates';
import type { Calendrier } from './feries';
import { appliquerDecalage, type Repetition } from './regles';

export interface Echeance {
  date: DateIso;
  statut: 'a-faire' | 'fait' | 'reporte' | 'sans-objet';
  ajusteeManuellement: boolean;
}

export function prochaineOccurrence(rep: Repetition, prevue: DateIso, realisee: DateIso, cal: Calendrier): DateIso | null {
  if (rep.type === 'aucune') return null;
  const depart = rep.type === 'fixe' ? prevue : realisee;
  return appliquerDecalage(depart, rep.intervalle, 'apres', cal);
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
