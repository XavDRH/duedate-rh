import { dateFr, ecartJours, type DateIso } from '../moteur/dates';
import type { Donnees, EcheanceSuivie } from './modele';
import { traitee } from './actions';

const STATUTS = { 'a-faire': 'À faire', fait: 'Fait', reporte: 'Reporté', 'sans-objet': 'Sans objet' };

export function tableauEcheances(d: Donnees, echeances: EcheanceSuivie[], aujourdhui: DateIso): string[][] {
  const personnes = new Map(d.personnes.map(p => [p.id, p]));
  const date = (v?: DateIso | null) => v ? dateFr(v) : '';
  return [['Date', 'Jours restants', 'Échéance', 'Nom', 'Prénom', 'Matricule', 'Service', 'Responsable', 'Statut', 'Fait le', 'Décider avant le', 'Motif', 'Note', 'Reste à faire'],
    ...echeances.map(e => {
      const p = personnes.get(e.personneId ?? '');
      return [dateFr(e.date), traitee(e) ? '' : String(ecartJours(aujourdhui, e.date)), e.libelle, p?.nom ?? '', p?.prenom ?? '', p?.matricule ?? '', p?.service ?? '', p?.responsable ?? '',
        STATUTS[e.statut], date(e.realiseeLe), date(e.decisionAvant), e.motif ?? '', e.note ?? '', e.actions.filter(a => !a.faite).map(a => a.texte).join(', ')];
    })];
}
