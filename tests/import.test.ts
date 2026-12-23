import { expect, test } from 'vitest';
import { ajouterPersonne, mesurerEffet, type SaisiePersonne } from '../src/donnees/actions';
import { champs, deviner, importer, lireCategorie, lireContrat, lireDate, modeleImport, preparer } from '../src/donnees/import';
import { donneesVides, lireDonnees, type Donnees } from '../src/donnees/modele';
import { decoder, ecrireCsv, lireTableau } from '../src/donnees/tableur';

let n = 0;
const jour = '2026-12-23';
const c = { aujourdhui: jour, maintenant: jour + 'T12:00:00Z', nouvelId: () => 'i' + ++n };
const lina: SaisiePersonne = { nom: 'Durand', prenom: 'Lina', contrat: 'CDI', categorie: 'cadre', dateEntree: '2026-12-01', matricule: 'M1', service: 'Études' };
const avecLina = () => ajouterPersonne(donneesVides('jeu'), lina, c);
const lire = (d: Donnees, texte: string) => {
  const t = lireTableau(texte);
  return preparer(d, t, deviner(t[0]!, champs(d)), jour);
};

test('découpe un collage Excel, un CSV et des guillemets', () => {
  expect(lireTableau('Nom\tPrénom\r\nDurand\tLina\r\n\r\n')).toEqual([['Nom', 'Prénom'], ['Durand', 'Lina']]);
  expect(lireTableau('\uFEFFNom;Service\n"Le ""Goff""";"Achats; stocks\net flux"')).toEqual([['Nom', 'Service'], ['Le "Goff"', 'Achats; stocks\net flux']]);
  expect(lireTableau('Nom,Prénom\nDurand,Lina')[1]).toEqual(['Durand', 'Lina']);
});
test('lit les fichiers d’Excel en ancien codage et refuse les classeurs', () => {
  expect(decoder(new Uint8Array([0x50, 0x72, 0xe9, 0x6e, 0x6f, 0x6d]).buffer)).toBe('Prénom');
  expect(decoder(new TextEncoder().encode('Prénom').buffer)).toBe('Prénom');
  expect(() => decoder(new Uint8Array([0x50, 0x4b, 3, 4]).buffer)).toThrow('collez');
});
test('lit les dates telles qu’Excel les donne', () => {
  for (const t of ['01/09/2026', '1/9/26', '1-9-2026', '01.09.2026', '2026-09-01', '01/09/2026 00:00:00', '1er sept. 2026', '1-sept-26', '46266'])
    expect(lireDate(t, jour), t).toBe('2026-09-01');
  expect(lireDate('5 août 1984', jour)).toBe('1984-08-05');
  expect(lireDate('12/05/82', jour)).toBe('1982-05-12');
  for (const t of ['31/02/2026', '09/25/2026', 'bientôt', '2026', '1 truc 2026']) expect(lireDate(t, jour), t).toBeNull();
});
test('reconnaît contrats et catégories sans se tromper sur les faux amis', () => {
  expect(['CDI', 'Contrat à durée indéterminée', 'cdi temps partiel'].map(lireContrat)).toEqual(['CDI', 'CDI', 'CDI']);
  expect(['CDD', 'Durée déterminée'].map(lireContrat)).toEqual(['CDD', 'CDD']);
  expect(lireContrat('Apprentissage')).toBe('Autre');
  expect(lireContrat(' ')).toBeNull();
  expect(lireCategorie('Non cadre')).toBeNull();
  expect(['Cadre', 'Agent de maîtrise', 'Employée'].map(lireCategorie)).toEqual(['cadre', 'technicien-maitrise', 'ouvrier-employe']);
});
test('100 lignes dont 3 fautives : 97 proposées, 3 expliquées', () => {
  const lignes = Array.from({ length: 100 }, (_, i) => `Nom${i}\tPrénom\t${i === 10 ? '31/02/2026' : '01/12/2026'}\t${i === 20 ? '' : 'CDI'}\tCadre`);
  lignes[30] = lignes[29]!;
  const r = lire(donneesVides('jeu'), 'Nom\tPrénom\tDate d’embauche\tType de contrat\tStatut\n' + lignes.join('\n'));
  expect(r.filter(l => l.etat === 'nouvelle')).toHaveLength(97);
  expect(r.filter(l => l.etat === 'erreur').map(l => [l.numero, l.erreurs])).toEqual([
    [12, ['Date d’entrée illisible : « 31/02/2026 ».']], [22, ['Choisissez un type de contrat.']], [32, ['Déjà présente à la ligne 31.']]]);
  const d = importer(donneesVides('jeu'), r, {}, c);
  expect(d.personnes).toHaveLength(97);
  lireDonnees(JSON.parse(JSON.stringify(d)));
});
test('un second import met à jour sans doublon ni effacement', () => {
  const d = avecLina();
  const texte = 'Matricule;Nom;Prénom;Date d’entrée;Contrat;Catégorie;Service\nM1;Durand;Lina;01/12/2026;CDI;Cadre;Études';
  expect(lire(d, texte)[0]!.etat).toBe('identique');
  const [l] = lire(d, 'Matricule;Nom;Prénom;Date d’entrée;Contrat;Service;Responsable\nM1;Durand;Lina;08/12/2026;CDI;;Noé');
  expect(l!.etat).toBe('modifiee');
  const suite = importer(d, [l!], {}, c);
  expect(suite.personnes).toHaveLength(1);
  expect(suite.personnes[0]).toMatchObject({ dateEntree: '2026-12-08', service: 'Études', responsable: 'Noé', categorie: 'cadre' });
  expect(mesurerEffet(d, suite)).toEqual({ creees: 0, recalculees: 4, retirees: 0 });
});
test('sans matricule, un homonyme demande confirmation', () => {
  const d = avecLina(), titres = 'Nom;Prénom;Date d’entrée;Contrat\n';
  expect(lire(d, titres + 'DURAND;lina;01/12/2026;CDI')[0]!.etat).toBe('modifiee'); // même personne, casse différente
  const [l] = lire(d, titres + 'Durand;Lina;05/01/2026;CDI');
  expect(l!.etat).toBe('a-confirmer');
  expect(importer(d, [l!], {}, c)).toBe(d);
  expect(importer(d, [l!], { 2: 'ajouter' }, c).personnes).toHaveLength(2);
  expect(importer(d, [l!], { 2: 'mettre-a-jour' }, c).personnes[0]!.dateEntree).toBe('2026-01-05');
  // Deux homonymes aux matricules différents sont deux personnes.
  expect(lire(d, 'Matricule;' + titres + 'M2;Durand;Lina;01/12/2026;CDI')[0]!.etat).toBe('nouvelle');
});
test('importe les dernières dates et les rubriques', () => {
  const [l, m] = lire(donneesVides('jeu'), 'Nom;Prénom;Embauche;Contrat;Dernier entretien;Fin d’autorisation de travail;Suivi médical renforcé (lié au poste)\n'
    + 'Haddad;Nora;12/01/2019;CDI;04/05/2020;30/06/2027;x\nOudin;Marc;12/01/2019;CDI;04/05/2030;;peut-être');
  expect(l).toMatchObject({ etat: 'nouvelle', saisie: { dernieres: { entretien: '2020-05-04' }, rubriques: { finAutorisation: '2027-06-30', suiviRenforce: 'oui' } } });
  expect(m!.erreurs).toHaveLength(2);
  const d = importer(donneesVides('jeu'), [l!], {}, c);
  expect(d.echeances.find(e => e.regleId === 'entretien')?.date).toBe('2024-05-04');
});
test('le modèle fourni se relit sans erreur', () => {
  const d = donneesVides('jeu'), texte = ecrireCsv(modeleImport(d));
  expect(lire(d, texte)).toMatchObject([{ etat: 'nouvelle', nom: 'Julie Lemoine' }]);
  expect(deviner(modeleImport(d)[0]!, champs(d))).not.toContain('');
});
test('une cellule ne peut pas devenir une formule', () => {
  expect(ecrireCsv([['=1+1', '-2', '-2+3', 'a;b', 'dit "oui"']])).toBe('\uFEFF\'=1+1;-2;\'-2+3;"a;b";"dit ""oui"""\r\n');
});
test('1 000 personnes s’importent en moins de deux secondes', () => {
  const texte = 'Nom;Prénom;Entrée;Contrat\n' + Array.from({ length: 1000 }, (_, i) => `N${i};P;01/12/2026;CDI`).join('\n');
  const debut = performance.now();
  expect(importer(donneesVides('jeu'), lire(donneesVides('jeu'), texte), {}, c).personnes).toHaveLength(1000);
  expect(performance.now() - debut).toBeLessThan(2000);
});
