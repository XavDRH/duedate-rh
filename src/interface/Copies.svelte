<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { donneesVides, ErreurFormat, type Donnees } from '../donnees/modele';
  import { chiffrer, creerCle, dechiffrer, MotDePasseIncorrect } from '../donnees/chiffrement';
  import { examinerFichier } from '../donnees/copie';
  import type { LienCopie } from '../donnees/memoire';

  const types = [{ description: 'Suivi DueDate RH', accept: { 'application/octet-stream': ['.duedate'] } }];
  type Acces = {
    showSaveFilePicker?: (options: { suggestedName: string; types: typeof types }) => Promise<FileSystemFileHandle>;
    showOpenFilePicker?: (options: { types: typeof types }) => Promise<FileSystemFileHandle[]>;
  };
  const acces = window as Window & Acces;
  let nom = $state('');
  let minute = '';
  let numero = 0;

  function nouveauNom() {
    const date = new Date();
    const locale = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    const horodatage = locale.toISOString().slice(0, 16).replace('T', ' ').replace(':', 'h');
    numero = horodatage === minute ? numero + 1 : 1;
    minute = horodatage;
    const base = 'Suivi DueDate RH ' + minute;
    if (numero === 1 && magasin.fichier?.name === base + '.duedate') numero++;
    return base + (numero > 1 ? ' (' + numero + ')' : '') + '.duedate';
  }
  let { ouvert = $bindable(false), continuer }: { ouvert: boolean; continuer: (premier: boolean) => void } = $props();
  let dialogue: HTMLDialogElement;
  let entree: HTMLInputElement;
  let etape = $state('gestion');
  let fichier = $state.raw<File | null>(null);
  let cible = $state.raw<FileSystemFileHandle | null>(null);
  let lien = $state.raw<LienCopie | null>(null);
  let apercu = $state.raw<Donnees | null>(null);
  let passe = $state('');
  let confirmation = $state('');
  let afficher = $state(false);
  let erreur = $state('');
  let attente = $state(false);
  const copie = $derived(magasin.copie);
  const lecture = $derived(magasin.mode !== 'ecriture' && !magasin.restaurationPossible);

  function nettoyer() {
    passe = confirmation = erreur = '';
    afficher = false;
    cible = fichier = apercu = lien = null;
    entree.value = '';
  }

  export function afficherCopies() {
    nettoyer();
    etape = 'gestion';
    ouvert = true;
    dialogue.showModal();
  }

  function afficherEtape(suite: string) {
    etape = suite;
    if (!dialogue.open) {
      ouvert = true;
      dialogue.showModal();
    }
  }

  function signaler(e: unknown) {
    if (e instanceof Error && e.name === 'AbortError') return;
    erreur = e instanceof MotDePasseIncorrect || e instanceof ErreurFormat ? e.message
      : 'Impossible d’accéder à la copie. Vérifiez le fichier et son emplacement.';
    if (!dialogue.open) afficherEtape('gestion');
  }

  export function choisir(manuel = false) {
    nettoyer();
    if (!manuel && acces.showSaveFilePicker) {
      afficherEtape('emplacement');
      return;
    }
    nom = nouveauNom();
    afficherEtape('creation');
  }

  async function choisirEmplacement() {
    if (!acces.showSaveFilePicker || lecture) return;
    erreur = '';
    try {
      const choix = await acces.showSaveFilePicker({ suggestedName: nouveauNom(), types });
      const nature = await examinerFichier(choix);
      cible = choix;
      afficherEtape(nature === 'vide' ? 'creation' : nature);
    } catch (e) { signaler(e); }
  }

  function selectionner(f: File) {
    fichier = f;
    afficherEtape('lecture');
  }

  export async function ouvrir(source?: FileSystemFileHandle) {
    nettoyer();
    try {
      if (source) cible = source;
      else if (acces.showOpenFilePicker) cible = (await acces.showOpenFilePicker({ types }))[0] ?? null;
      else { entree.click(); return; }
      if (cible) selectionner(await cible.getFile());
    } catch (e) { signaler(e); }
  }

  async function lire() {
    const source = fichier!;
    const texte = await source.text();
    const suivi = await dechiffrer(texte, passe);
    if (cible) {
      const entete = JSON.parse(texte);
      const sel = Uint8Array.from(atob(entete.sel), c => c.charCodeAt(0));
      lien = { fichier: cible, cle: await creerCle(passe, sel), sel, modifieLe: source.lastModified, empreinte: entete.iv };
    }
    apercu = suivi;
    etape = 'apercu';
  }

  async function creer() {
    if ([...passe.normalize('NFC')].length < 8) {
      erreur = 'Choisissez un mot de passe de 8 caractères minimum.';
      return;
    }
    if (passe.normalize('NFC') !== confirmation.normalize('NFC')) {
      erreur = 'Les deux mots de passe ne correspondent pas.';
      return;
    }
    const sel = crypto.getRandomValues(new Uint8Array(16));
    const cle = await creerCle(passe, sel);
    const premier = !magasin.donnees;
    if (premier) await magasin.demarrer(donneesVides(crypto.randomUUID()));
    if (!magasin.donnees) { erreur = magasin.message; return; }
    if (cible) {
      await magasin.relierCopie({ fichier: cible, sel, cle, modifieLe: null, empreinte: null });
      if (magasin.fichier !== cible || magasin.copie.type !== 'a-jour') {
        erreur = 'La copie n’a pas pu être enregistrée. Choisissez un autre fichier.';
        etape = 'gestion';
        return;
      }
    } else {
      const texte = await chiffrer(magasin.donnees, cle, sel);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([texte], { type: 'application/octet-stream' }));
      a.download = nom;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      magasin.noterCopie();
    }
    dialogue.close();
    if (premier) continuer(true);
  }

  async function valider(event: SubmitEvent) {
    event.preventDefault();
    if (attente || lecture) return;
    erreur = '';
    attente = true;
    try {
      if (etape === 'lecture') await lire();
      else if (etape === 'creation') await creer();
      else if (apercu) {
        if (lien && await lien.fichier.queryPermission({ mode: 'readwrite' }) !== 'granted')
          await lien.fichier.requestPermission({ mode: 'readwrite' });
        await magasin.remplacer(apercu, lien);
        if (magasin.donnees !== apercu) { erreur = magasin.message; return; }
        dialogue.close();
        continuer(false);
      }
    } catch (e) { signaler(e); }
    finally {
      attente = false;
      passe = confirmation = '';
      afficher = false;
    }
  }
</script>

<input hidden bind:this={entree} type="file" accept=".duedate" onchange={() => { if (entree.files?.[0]) selectionner(entree.files[0]); }} />
<dialog class="volet" bind:this={dialogue} aria-labelledby="titre-copie"
  oncancel={e => { if (attente) e.preventDefault(); }}
  onclose={() => { ouvert = false; nettoyer(); }}
  onpointerdown={e => { if (!attente && e.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header>
    <h2 id="titre-copie">{etape === 'lecture' ? 'Ouvrir ma copie' : etape === 'apercu' ? 'Aperçu du suivi' : 'Copies de sécurité'}</h2>
    <button class="fermer" disabled={attente} onclick={() => dialogue.close()}>Fermer</button>
  </header>
  {#if ouvert}
    {#if etape === 'gestion'}
      <h3>{magasin.fichier?.name ?? 'Sans copie automatique'}</h3>
      {#if copie.type === 'a-jour'}
        <p>Copie à jour le {new Date(copie.quand).toLocaleString('fr-FR')}.</p>
      {:else if copie.type === 'interrompue'}
        <p>{copie.raison === 'modifiee-ailleurs' ? 'Le fichier a été modifié ailleurs. Choisissez la version à conserver.' : 'La copie automatique est interrompue.'}</p>
      {/if}
      <div class="actions">
        {#if copie.type === 'interrompue' && copie.raison === 'modifiee-ailleurs'}
          <button class="bouton" onclick={() => ouvrir(magasin.fichier)}>Ouvrir la version du fichier</button>
          <button class="bouton leger" onclick={() => choisir()}>Garder celle de ce PC dans un nouveau fichier</button>
        {:else}
          {#if magasin.fichier}
            {#if copie.type === 'interrompue'}
              <button class="bouton" onclick={magasin.retablirCopie}>Rétablir la copie</button>
            {:else}
              <button class="bouton" onclick={magasin.copierMaintenant}>Enregistrer une copie maintenant</button>
            {/if}
          {/if}
          {#if acces.showSaveFilePicker && magasin.donnees}
            <button class="bouton leger" disabled={lecture} onclick={() => choisir()}>{magasin.fichier ? 'Changer de fichier' : "Choisir l'emplacement de la copie"}</button>
          {/if}
          {#if magasin.donnees}
            <button class="bouton leger" disabled={lecture} onclick={() => choisir(true)}>{magasin.fichier ? 'Télécharger une copie' : 'Enregistrer une copie maintenant'}</button>
          {/if}
          <button class="bouton leger" disabled={lecture} onclick={() => ouvrir()}>Ouvrir ma copie</button>
        {/if}
      </div>
      {#if magasin.derniereCopie}<p>Dernière copie manuelle le {magasin.derniereCopie.split('-').reverse().join('/')}.</p>{/if}
      <h3>Conservation sur ce poste</h3>
      <p>{magasin.persistant ? 'Le navigateur a accepté de conserver votre suivi.' : 'Le navigateur ne garantit pas la conservation de votre suivi. Gardez une copie à part.'}</p>
    {:else if etape === 'emplacement'}
      <p><strong>Créez un nouveau fichier.</strong> Si Windows propose de remplacer un fichier, répondez Non : son contenu serait effacé. Pour reprendre un suivi existant, choisissez Ouvrir ma copie.</p>
      <div class="actions">
        <button class="bouton" disabled={lecture} onclick={choisirEmplacement}>Choisir l'emplacement</button>
        <button class="bouton leger" disabled={lecture} onclick={() => ouvrir()}>Ouvrir ma copie</button>
      </div>
    {:else if etape === 'copie' || etape === 'autre'}
      {#if etape === 'copie'}
        <p>Ce fichier contient déjà un suivi DueDate RH</p>
        <button class="bouton" onclick={() => ouvrir(cible!)}>Ouvrir ce suivi</button>
      {:else}
        <p>Ce fichier contient déjà des données. Il ne sera pas remplacé.</p>
      {/if}
      <p><button class="bouton leger" onclick={() => choisir()}>Choisir un autre fichier</button></p>
    {:else}
      <form class="ajuster" onsubmit={valider} autocomplete="off">
        {#if apercu}
          <strong>{fichier?.name}</strong>
          {const date = $derived(new Date(fichier!.lastModified))}
          <div>Personnes : {apercu.personnes.length}<br />Échéances : {apercu.echeances.length}<br />
            Enregistrée le {date.toLocaleDateString('fr-FR')} à {date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
          {#if magasin.donnees || magasin.erreur}<div>Le suivi actuel sera sauvegardé sur ce poste avant d’être remplacé.</div>{/if}
          {#if lien}<div>Ce fichier deviendra votre copie automatique.</div>{/if}
          <button class="bouton" disabled={attente || lecture}>Confirmer la restauration</button>
        {:else}
          <strong>{fichier?.name ?? cible?.name ?? nom}</strong>
          <label for="passe">Mot de passe{etape === 'creation' ? ' (8 caractères minimum)' : ''}</label>
          <input id="passe" type={afficher ? 'text' : 'password'} required autocomplete="off" bind:value={passe} />
          {#if etape === 'creation'}
            <label for="confirmation">Confirmer le mot de passe</label>
            <input id="confirmation" type={afficher ? 'text' : 'password'} required autocomplete="off" bind:value={confirmation} />
          {/if}
          <button class="lien" type="button" onclick={() => afficher = !afficher}>{afficher ? 'Masquer' : 'Afficher'} le mot de passe</button>
          {#if etape === 'creation'}<strong>Mot de passe perdu : copie illisible, personne ne pourra la rouvrir</strong>{/if}
          <button class="bouton" disabled={attente || lecture}>{etape === 'lecture' ? 'Voir l’aperçu' : 'Enregistrer la copie'}</button>
        {/if}
      </form>
    {/if}
    {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
  {/if}
</dialog>
