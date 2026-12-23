<script lang="ts">
  import type { EcheanceSuivie, Personne } from '../donnees/modele';
  import { magasin } from '../application/magasin.svelte';
  import { ecartJours } from '../moteur/dates';
  import { court, couleur, delaiEnMots, nom, traitee } from './textes';

  let { e, personne, ouvrir, faire, neuf }: {
    e: EcheanceSuivie; personne?: Personne; ouvrir: () => void; faire: () => void; neuf: boolean;
  } = $props();
  const jours = $derived(ecartJours(magasin.aujourdhui, e.date));
  const date = $derived(court(e.date).split(' '));
  const faite = $derived(traitee(e));
</script>

<li class={['ligne', couleur(jours), { faite }]}>
  <div class="date"><strong>{date[0]}</strong><span>{date[1]}</span></div>
  <button class="quoi" data-id={e.id} onclick={ouvrir}>
    <strong>{personne ? nom(personne) : e.libelle}</strong>
    {#if personne}<span>{e.libelle}</span>{/if}
    {#if e.decisionAvant && !faite}<span class="prio">Prioritaire</span>{/if}
  </button>
  <div class="delai">{faite ? '' : delaiEnMots(jours)}</div>
  {#if faite}
    <span class={['tampon', { neuf }]}>{e.realiseeLe ? 'Fait le ' + court(e.realiseeLe) : 'Sans objet'}</span>
  {:else}
    <button class="bouton leger" disabled={magasin.mode !== 'ecriture'} onclick={e.decisionAvant ? ouvrir : faire}>
      {e.decisionAvant ? 'Décider' : 'Marquer comme fait'}
    </button>
  {/if}
</li>
