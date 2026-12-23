import { expect, test } from 'vitest';
import * as A from '../src/donnees/actions';
import { CATALOGUE } from '../src/donnees/catalogue';
import { donneesVides, lireDonnees, typeDe, type Donnees } from '../src/donnees/modele';
import * as R from '../src/donnees/reglages';
import { ajouterJours } from '../src/moteur/dates';

// Actions au hasard, reproductibles : après chacune, le suivi doit rester lisible et les échéances traitées intactes.
test.each([1, 2, 3, 4, 5, 6])('endurance, tirage %i', graine => {
  let x = graine * 7919, n = 0;
  const hasard = (max: number) => (x = (x * 48271) % 2147483647) % max;
  const parmi = <T>(l: readonly T[]) => l[hasard(l.length)]!;
  let jour = '2026-01-05';
  const c = () => ({ aujourdhui: jour, maintenant: jour + 'T10:00:00Z', nouvelId: () => 'e' + ++n });
  const saisie = (): A.SaisiePersonne => {
    const contrat = parmi(['CDI', 'CDD', 'Autre'] as const), dateEntree = ajouterJours(jour, hasard(4000) - 3900);
    return { nom: 'N' + hasard(50), prenom: 'P', contrat, dateEntree, ...(contrat === 'CDD' && { dateFinContrat: ajouterJours(dateEntree, 5 + hasard(500)) }),
      ...(hasard(3) && { categorie: parmi(['cadre', 'technicien-maitrise', 'ouvrier-employe'] as const) }), ...(hasard(2) && { dateNaissance: ajouterJours(dateEntree, -7000 - hasard(12000)) }),
      ...(!hasard(4) && { suspension: hasard(40) }), rubriques: hasard(3) ? {} : { suiviRenforce: 'oui', finAutorisation: ajouterJours(jour, hasard(400)) },
      dernieres: hasard(2) || dateEntree >= jour ? {} : { [parmi(['entretien', 'visite', 'renforce'])]: ajouterJours(dateEntree, hasard(Math.max(1, (Date.parse(jour) - Date.parse(dateEntree)) / 864e5))) } };
  };
  let d: Donnees = donneesVides('endurance'), reussies = 0;
  for (let i = 0; i < 400; i++) {
    const avant = d, p = d.personnes.length ? parmi(d.personnes) : undefined, e = d.echeances.length ? parmi(d.echeances) : undefined;
    const copie = JSON.stringify(d);
    try {
      switch (hasard(15)) {
        case 0: case 1: d = A.ajouterPersonne(d, saisie(), c()); break;
        case 2: if (p) d = A.modifierPersonne(d, p.id, saisie(), c()); break;
        case 3: if (e) d = A.marquerFaite(d, e.id, ajouterJours(jour, -hasard(20)), c()); break;
        case 4: if (e) d = A.reporter(d, e.id, ajouterJours(jour, hasard(90)), 'Motif', c()); break;
        case 5: if (e) d = A.ajusterDate(d, e.id, ajouterJours(e.date, hasard(60) - 20), c()); break;
        case 6: if (e) d = A.retablirDate(d, e.id, c()); break;
        case 7: if (e) d = A.classerSansObjet(d, e.id, 'Motif', c()); break;
        case 8: if (e) d = A.decider(d, e.id, parmi(['confirmee', 'rompue'] as const), jour, c()); break;
        case 9: if (e) d = A.renouvelerEssai(d, e.id, ajouterJours(e.date, 1 + hasard(60)), c()); break;
        case 10: d = R.activerType(d, parmi(CATALOGUE).id, !!hasard(3), c()); break;
        case 11: { const t = typeDe(d, parmi(['visite', 'entretien', 'etat-des-lieux', 'fin-cdd']))!;
          if ('decalage' in t.calcul) d = R.enregistrerType(d, { ...t, calcul: { ...t.calcul, decalage: { valeur: 1 + hasard(5), unite: parmi(['jours', 'mois', 'annees'] as const) } } }, c()); break; }
        case 12: d = A.modifierEntreprise(d, { essais: { cadre: { duree: { valeur: 1 + hasard(5), unite: 'mois' } } } }, c()); break;
        case 13: if (p && !hasard(4)) d = A.supprimerPersonne(d, p.id); break;
        case 14: jour = ajouterJours(jour, hasard(25)); d = A.rafraichir(d, c()); break;
      }
      if (d !== avant) reussies++;
    } catch (erreur) {
      expect((erreur as Error).message).toMatch(/^[A-ZÀ-Ý«].*[.»]$/s); // un refus est une phrase, jamais une erreur technique
      expect(d).toBe(avant);
    }
    expect(JSON.stringify(avant)).toBe(copie);
    lireDonnees(JSON.parse(JSON.stringify(d)));
    for (const v of avant.echeances) if (A.traitee(v) && d.personnes.some(q => q.id === v.personneId)) expect(d.echeances.find(w => w.id === v.id)).toEqual(v);
    for (const q of d.personnes) for (const id of ['essai-cdi', 'essai-cdd', 'visite', 'entretien', 'etat-des-lieux', 'fin-cdd'])
      expect(d.echeances.filter(v => v.personneId === q.id && v.regleId === id && !A.traitee(v)).length, id).toBeLessThanOrEqual(1);
  }
  expect(reussies).toBeGreaterThan(100);
  const stable = A.rafraichir(d, c());
  expect(A.rafraichir(stable, c())).toBe(stable);
});
