<script lang="ts">
  import { onMount } from 'svelte';
  import { registerSW } from 'virtual:pwa-register';
  import { magasin } from '../application/magasin.svelte';
  import { lienAvis } from '../application/avis';
  import Accueil from './Accueil.svelte';
  import Copies from './Copies.svelte';
  import Entreprise from './Entreprise.svelte';
  import Erreur from './Erreur.svelte';
  import Personnes from './Personnes.svelte';
  import Regles from './Regles.svelte';
  import Reglages from './Reglages.svelte';
  import Echeances from './Echeances.svelte';
  import Annonce from './Annonce.svelte';

  let vue = $state('Échéances');
  type Installation = Event & { prompt(): Promise<void> };
  let installation = $state.raw<Installation | null>(null);
  let miseAJour = $state(false);
  let demandee = false;
  let copies: Copies;
  let copieOuverte = $state(false);
  let ficheOuverte = $state(false);
  let voletOuvert = $state(false);
  let regleOuverte = $state(false);
  let entrepriseModifiee = $state(false);
  let premier = $state(false);
  const formulaireOuvert = $derived(copieOuverte || ficheOuverte || voletOuvert || regleOuverte || entrepriseModifiee);
  function naviguer(rubrique: string) {
    vue = rubrique;
    premier = entrepriseModifiee = false;
  }
  function continuer(creation: boolean) {
    naviguer(creation ? 'Mon entreprise' : 'Échéances');
    premier = creation;
  }
  const demo = $derived(!!magasin.donnees?.demonstration);
  const complet = $derived(magasin.donnees?.reglages.mode === 'complet');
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
    return () => {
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
  <div class="marque">{#if magasin.donnees?.reglages.logo}<img src={magasin.donnees.reglages.logo} alt="" />{/if}DueDate <span>RH</span></div>
  {#if magasin.donnees}
    <nav class="onglets" aria-label="Rubriques">
      {#each ['Échéances', 'Personnes', ...(complet ? ['Règles'] : []), 'Mon entreprise'] as rubrique}
        <button class="onglet" aria-current={vue === rubrique ? 'page' : undefined}
          onclick={() => naviguer(rubrique)}>{rubrique}</button>
      {/each}
    </nav>
    {#if !demo}<button class={['copie', { coupee: copie.type === 'interrompue' }]} onclick={() => copies.afficherCopies()}>
      {#if lecture}Lecture seule
      {:else if copie.type === 'a-jour'}
        <i></i>Copie à jour à {new Date(copie.quand).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      {:else if copie.type === 'interrompue'}Copie interrompue
      {:else if magasin.derniereCopie}Copie manuelle
      {:else}Sans copie{/if}
    </button>{/if}
  {/if}
  <a class="aide" href="aide/index.html" target="_blank">Aide</a>
  {#if installation}
    <button class="bouton leger installer" onclick={installer}>Installer DueDate RH</button>
  {/if}
</header>

{#if demo}
  <div class="bandeau" role="status">
    Démonstration : ces personnes sont fictives.
    <button class="bouton" disabled={lecture} onclick={() => magasin.effacerDemonstration()}>Effacer et commencer</button>
  </div>
{/if}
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

{#if magasin.inviterAvis}
  <div class="bandeau" role="status">
    DueDate RH vous est-il utile ? Votre avis aide à l'améliorer.
    <a class="bouton" href={lienAvis()} onclick={() => magasin.fermerAvis()}>Donner mon avis</a>
    <button class="lien" onclick={() => magasin.fermerAvis()}>Non merci</button>
  </div>
{/if}
{#if magasin.rappel}
  <div class="bandeau" role="status">
    Pensez à enregistrer une copie de votre suivi.
    <button class="bouton" onclick={() => copies.choisir(true)}>Enregistrer une copie maintenant</button>
  </div>
{/if}
<main>
  {#if magasin.mode === 'chargement'}
    <p role="status">Ouverture du suivi…</p>
  {:else if magasin.mode === 'erreur'}
    <Erreur ouvrir={() => copies.ouvrir()} />
  {:else if !magasin.donnees}
    <Accueil choisir={() => copies.choisir()} ouvrir={() => copies.ouvrir()} continuer={() => continuer(true)} essayer={() => naviguer('Échéances')} />
  {:else}
    <div hidden={vue !== 'Échéances'}>
      {#key magasin.donnees.jeu}<Echeances bind:formulaireOuvert={voletOuvert} />{/key}
    </div>
    {#if vue === 'Personnes'}
      <Personnes bind:ouvert={ficheOuverte} />
    {:else if vue === 'Règles' && complet}
      <Regles bind:ouvert={regleOuverte} versEntreprise={() => naviguer('Mon entreprise')} />
    {:else if vue === 'Mon entreprise'}
      {#key magasin.donnees.entreprise}
        <Entreprise {premier} terminer={() => continuer(false)} bind:modifie={entrepriseModifiee} />
      {/key}
      {#if !premier}<Reglages />{/if}
    {/if}
  {/if}
</main>
<Copies bind:this={copies} bind:ouvert={copieOuverte} {continuer} />
<Annonce {formulaireOuvert} />
