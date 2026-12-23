import { ajouterAnnees, ajouterJours, ajouterMois, type DateIso } from '../moteur/dates';
import { ajouterPersonne, decider, marquerFaite, modifierEntreprise, type Contexte, type SaisiePersonne } from './actions';
import { donneesVides, type Donnees } from './modele';

/** Dix personnes fictives, avec des dates calées sur aujourd'hui pour montrer chaque situation. */
export function suiviDemonstration(aujourdhui: DateIso): Donnees {
  let n = 0;
  const contexte = (jour: DateIso): Contexte => ({ aujourdhui: jour, maintenant: jour + 'T09:00:00.000Z', nouvelId: () => 'demo-' + ++n });
  const j = (jours: number) => ajouterJours(aujourdhui, jours);
  const mois = (nombre: number, jours = 0) => ajouterJours(ajouterMois(aujourdhui, nombre), jours);
  const personnes: SaisiePersonne[] = [
    { nom: 'Belhadj', prenom: 'Karim', contrat: 'CDI', categorie: 'ouvrier-employe', dateEntree: j(-52), service: 'Atelier', responsable: 'Marc Oudin' },
    { nom: 'Fontaine', prenom: 'Léa', contrat: 'CDD', dateEntree: j(-23), dateFinContrat: mois(11), service: 'Accueil', responsable: 'Marc Oudin' },
    { nom: 'Lemoine', prenom: 'Julie', contrat: 'CDI', categorie: 'technicien-maitrise', dateEntree: mois(-2, -5), service: 'Commerce', responsable: 'Paul Guérin' },
    { nom: 'Carpentier', prenom: 'Inès', contrat: 'CDI', categorie: 'cadre', dateEntree: mois(-3, -4), service: 'Comptabilité', responsable: 'Marc Oudin' },
    { nom: 'Perrot', prenom: 'Hugo', contrat: 'CDD', dateEntree: mois(-5), dateFinContrat: j(40), service: 'Logistique', responsable: 'Paul Guérin' },
    { nom: 'Guérin', prenom: 'Paul', contrat: 'CDI', categorie: 'cadre', dateEntree: ajouterAnnees(aujourdhui, -6), service: 'Commerce', dateNaissance: ajouterAnnees(aujourdhui, -44),
      dernieres: { entretien: ajouterJours(ajouterAnnees(aujourdhui, -4), -9), visite: ajouterJours(ajouterAnnees(aujourdhui, -5), 18) } },
    { nom: 'Haddad', prenom: 'Nora', contrat: 'CDI', categorie: 'technicien-maitrise', dateEntree: ajouterAnnees(aujourdhui, -7), service: 'Atelier', responsable: 'Marc Oudin',
      rubriques: { suiviRenforce: 'oui' }, dernieres: { entretien: ajouterAnnees(aujourdhui, -3), renforce: ajouterJours(ajouterAnnees(aujourdhui, -2), 25) } },
    { nom: 'Nguyen', prenom: 'Sophie', contrat: 'CDI', categorie: 'cadre', dateEntree: ajouterAnnees(aujourdhui, -2), service: 'Études', responsable: 'Paul Guérin',
      rubriques: { finAutorisation: mois(2, 6) }, dernieres: { entretien: ajouterAnnees(aujourdhui, -1), visite: ajouterAnnees(aujourdhui, -1) } },
    { nom: 'Oudin', prenom: 'Marc', contrat: 'CDI', categorie: 'cadre', dateEntree: ajouterJours(ajouterAnnees(aujourdhui, -8), 34), service: 'Direction',
      dernieres: { entretien: ajouterAnnees(aujourdhui, -2), visite: ajouterAnnees(aujourdhui, -3) } },
    { nom: 'Roussel', prenom: 'Anaïs', contrat: 'CDI', categorie: 'technicien-maitrise', dateEntree: ajouterJours(ajouterAnnees(aujourdhui, -1), 12), service: 'Études', responsable: 'Paul Guérin' },
  ];
  let d: Donnees = { ...donneesVides('demonstration'), demonstration: true };
  d = { ...d, reglages: { ...d.reglages, mode: 'complet', organisation: 'Entreprise fictive' } };
  d = modifierEntreprise(d, { essais: { cadre: { duree: { valeur: 3, unite: 'mois' }, renouvellement: { valeur: 3, unite: 'mois' } } } }, contexte(aujourdhui));
  for (const p of personnes) {
    // Les salariés anciens sont repris aujourd'hui ; les autres ont été suivis depuis leur arrivée.
    d = ajouterPersonne(d, p, contexte(p.dernieres ? aujourdhui : p.dateEntree));
  }
  for (const e of d.echeances.filter(e => e.decisionAvant && e.date < j(-30))) d = decider(d, e.id, 'confirmee', e.date, contexte(e.date));
  for (const e of d.echeances.filter(e => e.regleId === 'remise-cdd' || (e.regleId === 'visite' && e.date < j(-30))))
    d = marquerFaite(d, e.id, e.date < aujourdhui ? e.date : aujourdhui, contexte(aujourdhui));
  return d;
}
