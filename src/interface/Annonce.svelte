<script lang="ts">
  import { untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';

  let { formulaireOuvert }: { formulaireOuvert: boolean } = $props();
  let visible = $state(false);
  let annulation = $state(false);
  let revision: number | undefined;
  let souris = $state(false);
  let focus = $state(false);

  $effect(() => {
    const suite = magasin.donnees?.revision;
    const changement = revision !== suite;
    revision = suite;
    annulation = changement && magasin.peutAnnuler;
    visible = !!magasin.message && (changement || !untrack(() => formulaireOuvert));
  });

  $effect(() => {
    if (!visible || formulaireOuvert || souris || focus) return;
    const revision = magasin.donnees?.revision;
    const delai = setTimeout(() => {
      if (revision === magasin.donnees?.revision) visible = false;
    }, 7000);
    return () => clearTimeout(delai);
  });
</script>

{#if visible && !formulaireOuvert}
  <div class="annonce" role="status" onmouseenter={() => souris = true} onmouseleave={() => souris = false}
    onfocusin={() => focus = true} onfocusout={() => focus = false}>
    <span>{magasin.message}</span>
    {#if annulation}
      <button disabled={magasin.mode !== 'ecriture'} onclick={() => { focus = false; magasin.annuler(); }}>Annuler</button>
    {/if}
  </div>
{/if}
