/** Lit un fichier enregistré par Excel : UTF-8, ou l'ancien codage de Windows. */
export function decoder(octets: ArrayBuffer): string {
  const debut = new Uint8Array(octets.slice(0, 4));
  if (debut[0] === 0x50 && debut[1] === 0x4b) throw new Error('C’est un classeur Excel. Ouvrez-le, sélectionnez vos cellules, copiez-les, puis collez-les ici.');
  if (debut[0] === 0xd0 && debut[1] === 0xcf) throw new Error('C’est un ancien classeur Excel. Ouvrez-le, copiez vos cellules, puis collez-les ici.');
  if ((debut[0] === 0xff && debut[1] === 0xfe)) return new TextDecoder('utf-16le').decode(octets);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch { return new TextDecoder('windows-1252').decode(octets); }
}

/** Découpe un collage Excel ou un CSV en cellules. Le séparateur est celui qui domine la première ligne. */
export function lireTableau(texte: string): string[][] {
  const source = texte.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const titre = source.replace(/"[^"]*"/g, '').split('\n').find(l => l.trim()) ?? '';
  const separateur = ['\t', ';', ','].map(s => [s, titre.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const lignes: string[][] = [];
  let ligne: string[] = [], cellule = '', guillemets = false;
  const finir = () => { ligne.push(cellule.trim()); cellule = ''; };
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!;
    if (guillemets) {
      if (c !== '"') cellule += c;
      else if (source[i + 1] === '"') { cellule += '"'; i++; } else guillemets = false;
    } else if (c === '"' && !cellule.trim()) { guillemets = true; cellule = ''; }
    else if (c === separateur) finir();
    else if (c === '\n') { finir(); lignes.push(ligne); ligne = []; }
    else cellule += c;
  }
  finir();
  lignes.push(ligne);
  return lignes.filter(l => l.some(Boolean));
}

/** CSV pour Excel en français. Une cellule qui commencerait une formule est neutralisée. */
export function ecrireCsv(lignes: string[][]): string {
  const cellule = (v: string) => {
    const sur = /^[=+\-@\t\r]/.test(v) && !/^-?\d+$/.test(v) ? "'" + v : v;
    return /[";\n\r]/.test(sur) ? '"' + sur.replaceAll('"', '""') + '"' : sur;
  };
  return '\uFEFF' + lignes.map(l => l.map(cellule).join(';')).join('\r\n') + '\r\n';
}
