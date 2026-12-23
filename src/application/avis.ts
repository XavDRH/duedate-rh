/** Adresse publique qui reçoit les avis. Vide : le bouton et l'invitation n'apparaissent pas. */
export const ADRESSE_AVIS = 'linkedXav@gmail.com';
export const VERSION_APPLICATION: string = __VERSION__;

export const messageAvis = () => ['Bonjour,', '',
  'Ce que DueDate RH m’apporte :', '', '', 'Ce qui me gêne ou me manque :', '', '', 'La règle ou l’échéance que j’aimerais trouver :', '', '',
  'Version ' + VERSION_APPLICATION, '(Merci de ne citer aucun salarié.)'].join('\n');

export const lienAvis = (adresse = ADRESSE_AVIS) =>
  'mailto:' + adresse + '?subject=' + encodeURIComponent('Mon avis sur DueDate RH') + '&body=' + encodeURIComponent(messageAvis().replaceAll('\n', '\r\n'));
