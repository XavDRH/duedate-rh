<script lang="ts">
  import { onMount } from 'svelte';
  import { registerSW } from 'virtual:pwa-register';
  import { magasin } from '../application/magasin.svelte';
  import { donneesVides } from '../donnees/modele';

  let vue = $state('Échéances');
  type Installation = Event & { prompt(): Promise<void> };
  let installation = $state.raw<Installation | null>(null);
  let miseAJour = $state(false);
  let demandee = false;
  let formulaireOuvert = $state(false);
  const lecture = $derived(magasin.mode === 'lecture');
  const copie = $derived(magasin.copie);
  const raisons = {
    autorisation: 'Autorisez l’accès au fichier pour reprendre la copie.',
    introuvable: 'Le fichier de copie est introuvable.',
    'modifiee-ailleurs': 'Le fichier a été modifié ailleurs. La copie a été interrompue.',
    echec: 'La copie n’a pas pu être enregistrée.',
  };

  function proposer(e: Event) {
    e.preventDefault();
    installation = e as Installation;
  }

  onMount(() => {
    const masquer = () => installation = null;
    window.addEventListener('beforeinstallprompt', proposer);
    window.addEventListener('appinstalled', masquer);
    const verifier = () => formulaireOuvert = !!document.querySelector('form:not([hidden])');
    const observateur = new MutationObserver(verifier);
    observateur.observe(document.body, { childList: true, subtree: true, attributeFilter: ['hidden'] });
    verifier();
    return () => {
      observateur.disconnect();
      window.removeEventListener('beforeinstallprompt', proposer);
      window.removeEventListener('appinstalled', masquer);
    };
  });

  async function installer() {
    const choix = installation;
    installation = null;
    await choix?.prompt();
  }

  const activer = registerSW({
    onNeedRefresh: () => miseAJour = true,
    onNeedReload: () => {
      if (demandee) location.reload();
      else miseAJour = true;
    },
  });

  async function mettreAJour() {
    if (formulaireOuvert) return;
    await magasin.attendre();
    demandee = true;
    const inscription = await navigator.serviceWorker.getRegistration();
    if (inscription?.waiting) await activer();
    else location.reload();
  }
</script>

<header class="barre">
  <div class="marque">DueDate <span>RH</span></div>
  {#if magasin.donnees}
    <nav class="onglets" aria-label="Rubriques">
      {#each ['Échéances', 'Personnes'] as rubrique}
        <button class="onglet" aria-current={vue === rubrique ? 'page' : undefined}
          onclick={() => vue = rubrique}>{rubrique}</button>
      {/each}
    </nav>
    <div class={['copie', { coupee: copie.type === 'interrompue' }]} role="status">
      {#if lecture}Lecture seule
      {:else if copie.type === 'a-jour'}
        <i></i>Copie à jour à {new Date(copie.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      {:else if copie.type === 'interrompue'}Copie interrompue
      {:else}Sans copie{/if}
    </div>
  {/if}
  {#if installation}
    <button class="bouton leger installer" onclick={installer}>Installer DueDate RH</button>
  {/if}
</header>

{#if lecture}
  <div class="bandeau" role="status">DueDate RH est déjà ouvert dans une autre fenêtre. Vous pouvez consulter, pas modifier.</div>
{/if}
{#if miseAJour}
  <div class="bandeau" role="status">
    Une nouvelle version est prête
    <button class="bouton" disabled={formulaireOuvert} onclick={mettreAJour}>Mettre à jour</button>
  </div>
{/if}
{#if copie.type === 'interrompue' && !lecture}
  <div class="bandeau" role="status">
    {raisons[copie.raison]}
    {#if copie.raison === 'autorisation'}
      <button class="bouton" onclick={magasin.retablirCopie}>Rétablir la copie</button>
    {/if}
  </div>
{/if}

<main>
  {#if magasin.mode === 'chargement'}
    <p role="status">Ouverture du suivi…</p>
  {:else if magasin.mode === 'erreur'}
    <p role="alert">{magasin.erreur === 'plus-recent'
      ? 'Mettez à jour l’application pour ouvrir ce suivi.'
      : 'Impossible de lire le suivi sur ce poste. Les données ont été conservées.'}</p>
  {:else if !magasin.donnees}
    <div class="accueil">
      <h1>Vos échéances RH, toujours à temps.</h1>
      <p>Votre suivi est enregistré sur ce poste.</p>
      <section class="carte">
        <h2>Première utilisation</h2>
        <p>Sans copie, vous risquez de perdre votre suivi si les données du navigateur sont effacées.</p>
        <button class="bouton" disabled={lecture}
          onclick={() => magasin.demarrer(donneesVides(crypto.randomUUID()))}>Commencer sans copie</button>
      </section>
    </div>
  {:else}
    <div class="tete"><h1>{vue}</h1></div>
    <div class="carte">
      {#if vue === 'Échéances'}
        <p>{magasin.donnees.echeances.length ? 'Le détail des échéances sera disponible prochainement.' : 'Aucune échéance pour l’instant.'}</p>
      {:else}
        <p>{magasin.donnees.personnes.length ? 'La liste des personnes sera disponible prochainement.' : 'Aucune personne enregistrée.'}</p>
      {/if}
    </div>
  {/if}
</main>
{#if magasin.message}
  <div class="annonce" role="status">
    {magasin.message}
    {#if magasin.peutAnnuler}
      <button disabled={lecture} onclick={magasin.annuler}>Annuler</button>
    {/if}
  </div>
{/if}
