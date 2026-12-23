<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  let { ouvrir }: { ouvrir: () => void } = $props();
  let erreur = $state('');

  async function sauvegarder() {
    try {
      const texte = JSON.stringify(await magasin.lireBrut());
      if (!texte) throw new Error();
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(new Blob([texte], { type: 'application/json' }));
      lien.download = 'Suivi DueDate RH - récupération.json';
      lien.click();
      setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
    } catch {
      erreur = 'Impossible de récupérer le contenu. Rien n’a été effacé.';
    }
  }
</script>

<div class="accueil">
  <h1>Impossible d’ouvrir le suivi</h1>
  {#if magasin.erreur === 'plus-recent'}
    <p>Ce suivi a été enregistré avec une version plus récente. Rechargez l’application pour le retrouver.</p>
    <div><button class="bouton" onclick={() => location.reload()}>Recharger l’application</button></div>
  {:else}
    <p>Le suivi sur ce poste est illisible. Rien n’a été effacé.</p>
    <section class="carte">
      <h2>Retrouver votre suivi</h2>
      <p>Avant de restaurer une copie, vous pouvez enregistrer le contenu brut. Ce fichier n’est pas protégé par mot de passe. Conservez-le en lieu sûr.</p>
      <div class="actions">
        <button class="bouton" disabled={!magasin.restaurationPossible} onclick={ouvrir}>Ouvrir ma copie</button>
        <button class="bouton leger" onclick={sauvegarder}>Enregistrer le contenu brut</button>
      </div>
      {#if erreur}<p role="alert">{erreur}</p>{/if}
    </section>
  {/if}
</div>
