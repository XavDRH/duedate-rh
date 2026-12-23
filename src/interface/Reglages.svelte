<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { mesurerEffet, type Contexte } from '../donnees/actions';
  import { appliquerConfiguration, exporterConfiguration, lireConfiguration, type Configuration } from '../donnees/configuration';
  import type { Reglages } from '../donnees/modele';
  import { modifierReglages } from '../donnees/reglages';
  import { effetEnMots, horodatage } from './textes';
  import { telecharger } from './fichiers';
  import { ADRESSE_AVIS, lienAvis, messageAvis, VERSION_APPLICATION } from '../application/avis';

  const JOURS = [[1, 'Lundi'], [2, 'Mardi'], [3, 'Mercredi'], [4, 'Jeudi'], [5, 'Vendredi'], [6, 'Samedi'], [0, 'Dimanche']] as const;
  const d = $derived(magasin.donnees!);
  const g = $derived(d.reglages);
  const lecture = $derived(magasin.mode !== 'ecriture');
  let erreur = $state('');
  let recue = $state.raw<Configuration | null>(null);
  let fichier: HTMLInputElement, image: HTMLInputElement;
  const essai = (): Contexte => { let n = 0; return { aujourdhui: magasin.aujourdhui, maintenant: '', nouvelId: () => 'essai' + ++n }; };
  const effet = $derived.by(() => {
    if (!recue) return '';
    try { return effetEnMots(mesurerEffet(d, appliquerConfiguration(d, recue, essai()))); } catch { return ''; }
  });

  async function changer(suite: Partial<Reglages>, annonce = 'Réglages enregistrés.') {
    erreur = '';
    const avant = magasin.donnees;
    await magasin.appliquer((s, c) => modifierReglages(s, { ...s.reglages, ...suite }, c), annonce);
    if (avant === magasin.donnees) erreur = magasin.message;
  }

  async function choisirLogo() {
    const f = image.files?.[0];
    image.value = '';
    if (!f) return;
    try {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) throw 0;
      const bitmap = await createImageBitmap(f);
      const echelle = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
      const toile = document.createElement('canvas');
      toile.width = Math.max(1, Math.round(bitmap.width * echelle));
      toile.height = Math.max(1, Math.round(bitmap.height * echelle));
      toile.getContext('2d')!.drawImage(bitmap, 0, 0, toile.width, toile.height);
      const png = toile.toDataURL('image/png');
      const logo = png.length > 200_000 ? toile.toDataURL('image/webp', 0.8) : png;
      if (logo.length > 200_000) throw 0;
      await changer({ logo }, 'Logo enregistré.');
    } catch { erreur = 'Choisissez une image PNG, JPEG ou WebP lisible.'; }
  }

  const exporter = () => telecharger(exporterConfiguration(d), 'Configuration DueDate RH ' + horodatage() + '.json', 'application/json');

  async function lire() {
    const f = fichier.files?.[0];
    fichier.value = '';
    erreur = '';
    if (!f) return;
    try { recue = lireConfiguration(await f.text()); } catch (e) { recue = null; erreur = e instanceof Error ? e.message : 'Fichier illisible.'; }
  }

  async function adopter() {
    const k = recue!, avant = magasin.donnees;
    await magasin.garderSecurite();
    await magasin.appliquer((s, c) => appliquerConfiguration(s, k, c), 'Configuration appliquée.');
    if (avant === magasin.donnees) erreur = magasin.message;
    else recue = null;
  }
</script>

<div class="entreprise reglages">
  <fieldset class="carte" disabled={lecture}>
    <h2>Affichage</h2>
    <div class="puces" role="radiogroup" aria-label="Affichage">
      <label><input type="radio" name="mode" checked={g.mode === 'simple'} onchange={() => changer({ mode: 'simple' })} />Simple</label>
      <label><input type="radio" name="mode" checked={g.mode === 'complet'} onchange={() => changer({ mode: 'complet' }, 'L’onglet Règles est disponible.')} />Complet</label>
    </div>
    <p>L'affichage complet ajoute l'onglet « Règles » et la gestion des rubriques. Vous pouvez revenir en arrière sans rien perdre.</p>
  </fieldset>
  <fieldset class="carte" disabled={lecture}>
    <h2>Identité et calendrier</h2>
    <label>Nom de l'organisation<input value={g.organisation} onchange={e => changer({ organisation: e.currentTarget.value.trim() })} /></label>
    <div class="actions">
      {#if g.logo}<img class="logo-apercu" src={g.logo} alt="Logo de l'organisation" />{/if}
      <button type="button" class="bouton leger" onclick={() => image.click()}>{g.logo ? 'Changer le logo' : 'Ajouter un logo'}</button>
      {#if g.logo}<button type="button" class="bouton leger" onclick={() => changer({ logo: undefined }, 'Logo retiré.')}>Retirer le logo</button>{/if}
      <input hidden bind:this={image} type="file" accept="image/png,image/jpeg,image/webp" onchange={choisirLogo} />
    </div>
    <div>
      <h3 id="repos">Jours non travaillés</h3>
      <p>Ils ne comptent pas dans les délais en jours ouvrables. En droit du travail, le samedi est en principe un jour ouvrable.</p>
      <div class="puces" role="group" aria-labelledby="repos">
        {#each JOURS as [n, titre]}
          <label><input type="checkbox" checked={g.joursNonTravailles.includes(n)}
            onchange={async e => { const b = e.currentTarget; await changer({ joursNonTravailles: b.checked ? [...g.joursNonTravailles, n] : g.joursNonTravailles.filter(j => j !== n) }); b.checked = g.joursNonTravailles.includes(n); }} />{titre}</label>
        {/each}
      </div>
    </div>
    <label class="case"><input type="checkbox" checked={g.alsaceMoselle} onchange={e => changer({ alsaceMoselle: e.currentTarget.checked })} />Jours fériés d'Alsace-Moselle</label>
  </fieldset>
  <fieldset class="carte" disabled={lecture}>
    <h2>Partager ma configuration</h2>
    <p>Donnez à un collègue vos règles, vos rubriques et vos durées de convention. Le fichier ne contient aucun salarié, ni le nom de votre organisation.</p>
    <div class="actions">
      <button type="button" class="bouton leger" onclick={exporter}>Enregistrer ma configuration</button>
      <button type="button" class="bouton leger" onclick={() => fichier.click()}>Ouvrir une configuration</button>
      <input hidden bind:this={fichier} type="file" accept=".json,application/json" onchange={lire} />
    </div>
    {#if recue}
      <div class="effet" role="status">
        <strong>Appliquer cette configuration ?</strong>
        <p>Règles adaptées ou créées : {Object.keys(recue.types).length}. Règles désactivées : {recue.desactives.length}. Rubriques : {recue.rubriques.length}.{recue.entreprise.convention ? ' Convention : ' + recue.entreprise.convention + '.' : ''}
          {effet ? effet + '.' : 'Aucune échéance ne change.'} Vos personnes, vos propres règles et les échéances traitées sont conservées. Votre convention sera remplacée.</p>
        <div class="actions"><button type="button" class="bouton" onclick={adopter}>Appliquer</button><button type="button" class="bouton leger" onclick={() => recue = null}>Annuler</button></div>
      </div>
    {/if}
  </fieldset>
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
  {#if ADRESSE_AVIS}
    <section class="carte">
      <h2>Donner mon avis</h2>
      <p>Votre messagerie s'ouvre avec un message préparé. Vous pouvez le modifier, et c'est vous qui l'envoyez. Aucune donnée de votre suivi n'y figure.</p>
      <div class="actions">
        <a class="bouton" href={lienAvis()}>Donner mon avis</a>
        <button class="bouton leger" onclick={() => navigator.clipboard.writeText(ADRESSE_AVIS + '\n\n' + messageAvis())}>Copier l'adresse et le message</button>
      </div>
    </section>
  {/if}
  <p class="source">DueDate RH, version {VERSION_APPLICATION}</p>
</div>
