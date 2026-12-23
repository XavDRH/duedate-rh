export type DateIso = string;

function formaterDate(date: Date): DateIso {
  const [jour] = date.toISOString().split('T');
  if (jour?.length !== 10) throw new Error(`Date invalide : ${jour}`);
  return jour;
}

function lireDate(d: string): Date {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    throw new Error(`Date invalide : ${d}`);
  }
  // setUTCFullYear évite que Date.UTC interprète les années 00 à 99 comme 1900 à 1999.
  const date = new Date(Date.UTC(2000, 0, 1));
  date.setUTCFullYear(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8)));
  if (formaterDate(date) !== d) {
    throw new Error(`Date invalide : ${d}`);
  }
  return date;
}

/** Seul format affiché : JJ/MM/AAAA. Le format interne AAAA-MM-JJ reste celui des tris et des calculs. */
export const dateFr = (d: DateIso): string => d.split('-').reverse().join('/');

export function verifierDate(d: string): DateIso {
  lireDate(d);
  return d;
}

export function ajouterJours(d: DateIso, n: number): DateIso {
  const date = lireDate(d);
  date.setUTCDate(date.getUTCDate() + n);
  return formaterDate(date);
}

export function ajouterMois(d: DateIso, n: number): DateIso {
  const date = lireDate(d);
  const jour = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() + n + 1, 0);
  date.setUTCDate(Math.min(jour, date.getUTCDate()));
  return formaterDate(date);
}

export function ajouterAnnees(d: DateIso, n: number): DateIso {
  return ajouterMois(d, n * 12);
}

export function ecartJours(de: DateIso, a: DateIso): number {
  return (lireDate(a).getTime() - lireDate(de).getTime()) / 86_400_000;
}
