import { ajouterAnnees, ajouterJours, type DateIso } from '../moteur/dates';
import { calculerEssai, dateLimiteDecision, finEnMois, type DureeEssai, type ResultatEssai } from '../moteur/essai';
import type { Calendrier } from '../moteur/feries';
import { appliquerDecalage, calculerEcheance, conditionsRemplies, type Fiche } from '../moteur/regles';
import { premiereOccurrence, prochaineOccurrence, recalculer } from '../moteur/suivi';
import {
  dateValide, entrepriseValide, typesActifs, valeurValide, verifierPersonne,
  type Donnees, type EcheanceSuivie, type Entreprise, type Personne, type SaisiePersonne, type TypeEcheance,
} from './modele';

export { verifierPersonne, type SaisiePersonne };
export interface Contexte { aujourdhui: DateIso; maintenant: string; nouvelId: () => string }

export const calendrier = (d: Donnees): Calendrier => ({
  joursNonTravailles: d.reglages.joursNonTravailles, alsaceMoselle: d.reglages.alsaceMoselle,
});
export const traitee = (e: EcheanceSuivie) => e.statut === 'fait' || e.statut === 'sans-objet';

function personne(d: Donnees, id: string | null) {
  const p = d.personnes.find(p => p.id === id);
  if (!p) throw new Error('Cette personne ne figure pas dans le suivi.');
  return p;
}

function convention(d: Donnees, p: Personne) {
  return p.contrat === 'CDI' && p.categorie ? d.entreprise.essais[p.categorie] : undefined;
}

export function essaiDe(d: Donnees, p: Personne): ResultatEssai | null {
  if (p.contrat === 'Autre') return null;
  return calculerEssai({
    debut: p.dateEntree, contrat: p.contrat, categorie: p.categorie, finContrat: p.dateFinContrat,
    convention: convention(d, p)?.duree, auContrat: p.essaiContrat, suspension: p.suspension,
  });
}

export function fiche(d: Donnees, p: Personne): Fiche {
  const texte = (duree?: DureeEssai) => duree && duree.valeur + ' ' + duree.unite;
  const { nom, prenom, dateEntree, contrat, dateFinContrat, categorie, dateNaissance, service, responsable, matricule } = p;
  return {
    ...p.rubriques, nom, prenom, dateEntree, contrat, dateFinContrat, categorie, dateNaissance, service, responsable, matricule,
    essaiConvention: texte(convention(d, p)?.duree), essaiContrat: texte(p.essaiContrat), suspension: p.suspension?.toString(),
  };
}

function limite(debut: DateIso, fin: DateIso) {
  if (fin < debut) throw new Error('La fin de l’essai ne peut pas précéder la date d’entrée.');
  return dateLimiteDecision(debut, fin);
}

export function nouvelle(c: Contexte, personneId: string | null, libelle: string, date: DateIso, regle?: TypeEcheance): EcheanceSuivie {
  return {
    id: c.nouvelId(), personneId, libelle, date, origine: date, statut: 'a-faire', ajusteeManuellement: false,
    regleId: regle?.id ?? null, dateCalculee: regle ? date : null, decisionAvant: null,
    actions: (regle?.actions ?? []).map(texte => ({ texte, faite: false })),
  };
}

const plusTot = (a: DateIso, b: DateIso) => a < b ? a : b;

// Remet les échéances « à faire » en accord avec les règles. Celles qui sont traitées, reportées
// ou ajustées à la main ne bougent jamais.
export function actualiser(d: Donnees, personnes: Personne[], c: Contexte, ancienne?: Personne, types = typesActifs(d)): Donnees {
  const cal = calendrier(d);
  const parPersonne = new Map<string, EcheanceSuivie[]>(personnes.map(p => [p.id, []]));
  for (const e of d.echeances) if (e.personneId) parPersonne.get(e.personneId)?.push(e);
  const retraits = new Set<string>();
  const changements = new Map<string, EcheanceSuivie>();
  const ajouts: EcheanceSuivie[] = [];
  for (const p of personnes) {
    const saisie = fiche(d, p);
    const existantes = parPersonne.get(p.id)!;
    for (const r of types) {
      const siennes = existantes.filter(e => e.regleId === r.id);
      const e = siennes.find(e => !traitee(e));
      const precedente = siennes.filter(traitee).at(-1);
      if (e && (e.statut === 'reporte' || e.essaiRenouvele)) {
        if (e.decisionAvant && ancienne) {
          const suite = { ...e };
          if (e.essaiRenouvele && e.statut === 'a-faire') {
            const difference = (p.suspension ?? 0) - (ancienne.suspension ?? 0);
            const fin = e.ajusteeManuellement ? e.dateCalculee ?? e.date : e.date;
            suite.dateCalculee = ajouterJours(fin, difference);
            if (!e.ajusteeManuellement) suite.date = suite.dateCalculee;
          }
          suite.decisionAvant = limite(p.dateEntree, suite.date);
          changements.set(e.id, suite);
        }
        continue;
      }

      const brute = calculerEcheance(r, saisie, cal);
      const derniere = p.dernieres[r.id];
      let date: DateIso | null;
      let origine: DateIso | null = null;
      if (r.calcul.type === 'apres-autre') {
        const { regleId, decalage } = r.calcul;
        const source = existantes.filter(v => v.regleId === regleId && v.statut === 'fait').at(-1)?.realiseeLe ?? p.dernieres[regleId];
        date = source && conditionsRemplies(r, saisie) ? appliquerDecalage(source, decalage, 'apres', cal) : null;
        if (!e && date && (date < c.aujourdhui || siennes.some(v => v.origine === date))) continue;
      } else if (precedente) {
        date = brute && prochaineOccurrence(r.repetition, precedente.date, precedente.realiseeLe ?? precedente.date, cal, precedente.origine);
        origine = precedente.origine;
      } else if (!e || (r.repetition.type === 'apres-realisation' && (derniere || ancienne?.dernieres[r.id]))) {
        date = premiereOccurrence(r, saisie, cal, c.aujourdhui, derniere);
      } else if (brute && r.repetition.type === 'fixe' && e.dateCalculee) {
        // L'occurrence suivie reste la même, sauf si l'origine a changé.
        date = brute >= e.dateCalculee ? brute
          : prochaineOccurrence(r.repetition, ajouterJours(plusTot(e.dateCalculee, c.aujourdhui), -1), brute, cal, brute);
      } else {
        date = brute;
        // Une année d'entrée corrigée ne doit pas faire surgir un retard de plusieurs années.
        if (date && ancienne && ancienne.dateEntree !== p.dateEntree && date < ajouterAnnees(c.aujourdhui, -1)) date = null;
      }

      if (!date) {
        if (e && !e.ajusteeManuellement) retraits.add(e.id);
        continue;
      }
      origine ??= r.repetition.type === 'fixe' && brute ? brute : date;
      const suite = e ? { ...e, ...recalculer(e, date), libelle: r.libelle, dateCalculee: date, origine }
        : { ...nouvelle(c, p.id, r.libelle, date, r), origine };
      if (r.prioritaire) suite.decisionAvant = limite(p.dateEntree, suite.date);
      if (e) changements.set(e.id, suite);
      else ajouts.push(suite);
    }
  }
  return retirer({ ...d, revision: d.revision + 1,
    echeances: d.echeances.map(e => changements.get(e.id) ?? e).concat(ajouts) }, retraits);
}

export function retirer(d: Donnees, ids: Set<string>): Donnees {
  return ids.size ? { ...d, echeances: d.echeances.filter(e => !ids.has(e.id)), journal: d.journal.filter(l => !ids.has(l.echeanceId)) } : d;
}

export interface Effet { creees: number; recalculees: number; retirees: number }
export function mesurerEffet(avant: Donnees, apres: Donnees): Effet {
  const dates = new Map(avant.echeances.map(e => [e.id, e.date]));
  let creees = 0, recalculees = 0;
  for (const e of apres.echeances) {
    const date = dates.get(e.id);
    if (!date) creees++;
    else if (date !== e.date) recalculees++;
    dates.delete(e.id);
  }
  return { creees, recalculees, retirees: dates.size };
}

// À l'ouverture : applique les règles apparues ou modifiées dans une nouvelle version de l'application.
export function rafraichir(d: Donnees, c: Contexte): Donnees {
  const suite = actualiser(d, d.personnes, c);
  const { creees, recalculees, retirees } = mesurerEffet(d, suite);
  return creees + recalculees + retirees ? suite : d;
}

function valider(d: Donnees, s: SaisiePersonne, c: Contexte) {
  const erreur = Object.values(verifierPersonne(s))[0];
  if (erreur) throw new Error(erreur);
  if (Object.values(s.dernieres ?? {}).some(date => date > c.aujourdhui))
    throw new Error('Une dernière date connue ne peut pas être dans le futur.');
  for (const [id, valeur] of Object.entries(s.rubriques ?? {})) {
    const r = d.rubriques.find(r => r.id === id);
    if (!r || !valeurValide(r, valeur)) throw new Error('Vérifiez la rubrique « ' + (r?.nom ?? id) + ' ».');
  }
}

export function ajouterPersonne(d: Donnees, s: SaisiePersonne, c: Contexte): Donnees {
  valider(d, s, c);
  const p: Personne = { rubriques: {}, dernieres: {}, ...s, id: c.nouvelId(), archivee: false };
  return actualiser({ ...d, personnes: [...d.personnes, p] }, [p], c);
}

export function modifierPersonne(d: Donnees, id: string, s: SaisiePersonne, c: Contexte): Donnees {
  valider(d, s, c);
  const ancienne = personne(d, id);
  const { rubriques, dernieres, archivee } = ancienne;
  const p: Personne = { rubriques, dernieres, ...s, id, archivee };
  return actualiser({ ...d, personnes: d.personnes.map(v => v.id === id ? p : v) }, [p], c, ancienne);
}

export function modifierEntreprise(d: Donnees, entreprise: Entreprise, c: Contexte): Donnees {
  if (!entrepriseValide(entreprise)) throw new Error('Vérifiez les durées d’essai et de renouvellement de la convention.');
  return actualiser({ ...d, entreprise }, d.personnes.filter(p => p.contrat === 'CDI'), c, undefined,
    typesActifs(d).filter(t => t.prioritaire));
}

export function archiverPersonne(d: Donnees, id: string, archivee: boolean, _c: Contexte): Donnees {
  personne(d, id);
  return { ...d, revision: d.revision + 1, personnes: d.personnes.map(p => p.id === id ? { ...p, archivee } : p) };
}

export function supprimerPersonne(d: Donnees, id: string): Donnees {
  personne(d, id);
  const retraits = new Set(d.echeances.filter(e => e.personneId === id).map(e => e.id));
  return { ...d, revision: d.revision + 1, personnes: d.personnes.filter(p => p.id !== id),
    echeances: d.echeances.filter(e => e.personneId !== id), journal: d.journal.filter(l => !retraits.has(l.echeanceId)) };
}

function echeance(d: Donnees, id: string) {
  const e = d.echeances.find(e => e.id === id);
  if (!e) throw new Error('Cette échéance ne figure pas dans le suivi.');
  return e;
}

export function enregistrer(d: Donnees, e: EcheanceSuivie, texte: string, c: Contexte): Donnees {
  const avant = d.echeances.find(v => v.id === e.id);
  if (avant?.statut === 'fait' || avant?.statut === 'sans-objet') throw new Error('Cette échéance a déjà été traitée.');
  if (!dateValide(e.date)) throw new Error('Indiquez une date d’échéance valide.');
  if (e.decisionAvant) e.decisionAvant = limite(personne(d, e.personneId).dateEntree, e.date);
  const echeances = avant ? d.echeances.map(v => v === avant ? e : v) : [...d.echeances, e];
  return { ...d, revision: d.revision + 1, echeances,
    journal: [...d.journal, { quand: c.maintenant, echeanceId: e.id, texte }] };
}

export function ajouterEcheance(d: Donnees, s: { personneId: string | null; libelle: string; date: DateIso; note?: string }, c: Contexte): Donnees {
  if (s.personneId !== null) personne(d, s.personneId);
  if (!s.libelle.trim()) throw new Error('Indiquez un libellé pour cette échéance.');
  const e = nouvelle(c, s.personneId, s.libelle, s.date);
  if (s.note !== undefined) e.note = s.note;
  return enregistrer(d, e, 'Échéance ajoutée.', c);
}

export function cocherAction(d: Donnees, id: string, index: number, faite: boolean, c: Contexte): Donnees {
  const e = echeance(d, id);
  const action = e.actions[index];
  if (!action || action.faite === faite) return d;
  return enregistrer(d, { ...e, actions: e.actions.map((a, i) => i === index ? { ...a, faite } : a) },
    (faite ? 'Action faite : ' : 'Action à refaire : ') + action.texte + '.', c);
}

const dateFr = (date: DateIso) => date.split('-').reverse().join('/');

export function ajusterDate(d: Donnees, id: string, date: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  return enregistrer(d, { ...e, date, ajusteeManuellement: true }, 'Date ajustée au ' + dateFr(date) + '.', c);
}

export function retablirDate(d: Donnees, id: string, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (!e.dateCalculee || !e.ajusteeManuellement) throw new Error('Aucune date calculée ne peut être rétablie.');
  return enregistrer(d, { ...e, date: e.dateCalculee, ajusteeManuellement: false }, 'Date calculée rétablie.', c);
}

export function reporter(d: Donnees, id: string, date: DateIso, motif: string, c: Contexte): Donnees {
  return enregistrer(d, { ...echeance(d, id), statut: 'reporte', date, motif }, 'Échéance reportée au ' + dateFr(date) + '. ' + motif, c);
}

export function classerSansObjet(d: Donnees, id: string, motif: string, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (e.statut === 'sans-objet') return d;
  return terminer(d, { ...e, statut: 'sans-objet', motif }, 'Échéance sans objet. ' + motif, c);
}

export function marquerFaite(d: Donnees, id: string, realiseeLe: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (e.statut === 'fait') return d;
  if (!dateValide(realiseeLe)) throw new Error('Indiquez une date de réalisation valide.');
  return terminer(d, { ...e, statut: 'fait', realiseeLe }, 'Échéance réalisée le ' + dateFr(realiseeLe) + '.', c);
}

function terminer(d: Donnees, e: EcheanceSuivie, texte: string, c: Contexte): Donnees {
  const suite = enregistrer(d, e, texte, c);
  if (!e.regleId || !e.personneId) return suite;
  const cal = calendrier(d), types = typesActifs(d);
  const saisie = fiche(d, personne(d, e.personneId));
  const r = types.find(r => r.id === e.regleId);
  const date = r && prochaineOccurrence(r.repetition, e.date, e.realiseeLe ?? e.date, cal, e.origine);
  if (date) suite.echeances.push({ ...nouvelle(c, e.personneId, r.libelle, date, r), origine: e.origine });
  if (e.realiseeLe) for (const t of types) {
    if (t.calcul.type === 'apres-autre' && t.calcul.regleId === e.regleId && conditionsRemplies(t, saisie))
      suite.echeances.push(nouvelle(c, e.personneId, t.libelle, appliquerDecalage(e.realiseeLe, t.calcul.decalage, 'apres', cal), t));
  }
  return suite;
}

export function decider(d: Donnees, id: string, decision: 'confirmee' | 'rompue', le: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  if (!e.decisionAvant) throw new Error('Choisissez une période d’essai.');
  if (!dateValide(le)) throw new Error('Indiquez une date de décision valide.');
  if (decision === 'rompue' && le > e.date) throw new Error('La date de rupture ne peut pas dépasser la fin de l’essai.');
  const texte = decision === 'confirmee' ? 'Embauche confirmée' : 'Période d’essai rompue';
  return enregistrer(d, { ...e, statut: 'fait', realiseeLe: le }, texte + ' le ' + dateFr(le) + '.', c);
}

export function renouvelerEssai(d: Donnees, id: string, nouvelleFin: DateIso, c: Contexte): Donnees {
  const e = echeance(d, id);
  const p = personne(d, e.personneId);
  if (e.regleId !== 'essai-cdi' || p.contrat !== 'CDI' || !p.categorie)
    throw new Error('Seule une période d’essai en CDI peut être renouvelée.');
  if (e.essaiRenouvele) throw new Error('Cette période d’essai a déjà été renouvelée.');
  if (c.aujourdhui > e.date) throw new Error('Cet essai est terminé et ne peut plus être renouvelé.');
  if (!dateValide(nouvelleFin) || nouvelleFin <= e.date)
    throw new Error('La nouvelle fin doit être postérieure à la fin actuelle.');
  const ajout = convention(d, p)?.renouvellement;
  if (ajout === 'non') throw new Error('La convention ne permet pas de renouveler cet essai.');
  if (ajout) {
    const maximum = ajout.unite === 'mois' ? finEnMois(ajouterJours(e.date, 1), ajout.valeur) : ajouterJours(e.date, ajout.valeur);
    if (nouvelleFin > maximum) throw new Error('La nouvelle fin dépasse la durée prévue par la convention.');
  }
  // Code du travail, article L1221-21. Le dernier jour est inclus.
  const mois = { 'ouvrier-employe': 4, 'technicien-maitrise': 6, cadre: 8 }[p.categorie];
  const plafond = ajouterJours(finEnMois(p.dateEntree, mois), p.suspension ?? 0);
  if (nouvelleFin > plafond) throw new Error('La nouvelle fin dépasse le plafond légal de la période d’essai.');
  return enregistrer(d, { ...e, date: nouvelleFin, dateCalculee: nouvelleFin, essaiRenouvele: true, ajusteeManuellement: false },
    'Période d’essai renouvelée jusqu’au ' + dateFr(nouvelleFin) + '.', c);
}

export function aTraiter(d: Donnees): EcheanceSuivie[] {
  const archives = new Set(d.personnes.filter(p => p.archivee).map(p => p.id));
  return d.echeances.filter(e => (e.statut === 'a-faire' || e.statut === 'reporte')
    && (e.personneId === null || !archives.has(e.personneId))).sort((a, b) => a.date.localeCompare(b.date));
}

export function essaisADecider(d: Donnees, aujourdhui: DateIso): EcheanceSuivie[] {
  const fin = ajouterJours(aujourdhui, 30);
  return aTraiter(d).filter(e => e.decisionAvant !== null && e.decisionAvant <= fin)
    .sort((a, b) => a.decisionAvant!.localeCompare(b.decisionAvant!));
}
