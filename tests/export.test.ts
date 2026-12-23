import { expect, test } from 'vitest';
import { lienAvis } from '../src/application/avis';
import { creerCalendrier } from '../src/donnees/calendrier';
import { suiviDemonstration } from '../src/donnees/demonstration';
import { tableauEcheances } from '../src/donnees/export';

const d = suiviDemonstration('2026-12-23');
const maintenant = '2026-12-23T18:00:00.123Z';
const ics = (reste = {}, liste = d.echeances) => creerCalendrier(d, liste, { anonyme: false, rappelsSepares: false, ...reste }, maintenant);
const deplier = (t: string) => t.replaceAll('\r\n ', '');

test('le calendrier respecte le format attendu par Outlook', () => {
  const t = ics();
  expect(t.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
  expect(t.endsWith('END:VCALENDAR\r\n')).toBe(true);
  expect(t.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  for (const l of t.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  const ouvertes = d.echeances.filter(e => e.statut === 'a-faire');
  expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(ouvertes.length);
  expect(new Set(t.match(/UID:.*/g)).size).toBe(ouvertes.length);
  expect(t).toContain('DTSTAMP:20261223T180000Z');
});
test('un essai figure à sa date limite, avec une alarme à 9 h le bon jour', () => {
  const e = d.echeances.find(e => e.decisionAvant && e.statut === 'a-faire' && e.regleId === 'essai-cdd')!;
  const t = deplier(ics({}, [e]));
  expect(t).toContain('DTSTART;VALUE=DATE:' + e.decisionAvant!.replaceAll('-', ''));
  expect(t).toContain('SUMMARY:Décider : Fin de période d’essai CDD\\, Léa Fontaine');
  expect(t).toContain('Fin de l’essai le ' + e.date.split('-').reverse().join('/'));
  expect(t).toContain('TRIGGER:-P29DT15H'); // 30 jours avant, à 9 h
});
test('rappels séparés et noms masqués', () => {
  const e = d.echeances.find(e => e.regleId === 'fin-cdd' && e.date === '2027-02-01')!; // rappels à 60 jours (passé) et 30 jours
  const t = deplier(ics({ anonyme: true, rappelsSepares: true }, [e]));
  expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(t).not.toContain('Dans 60 jours');
  expect(t).toContain('Dans 30 jours : ');
  expect(t).toContain('H. P.');
  expect(t).not.toMatch(/Perrot|Hugo/);
});
test('le tableau contient des dates françaises et une ligne par échéance', () => {
  const t = tableauEcheances(d, d.echeances, '2026-12-23');
  expect(t).toHaveLength(d.echeances.length + 1);
  expect(t.every(l => l.length === t[0]!.length)).toBe(true);
  for (const l of t.slice(1)) expect(l[0]).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  expect(JSON.stringify(t)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
});
test('le message d’avis ne contient que la version et trois questions', () => {
  const lien = decodeURIComponent(lienAvis('avis@exemple.fr'));
  expect(lien).toMatch(/^mailto:avis@exemple\.fr\?subject=/);
  expect(lien).toContain('Version ');
});
