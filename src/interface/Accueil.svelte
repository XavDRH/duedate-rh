<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { donneesVides } from '../donnees/modele';

  let { choisir, ouvrir, continuer }: { choisir: () => void; ouvrir: () => void; continuer: () => void } = $props();
  const lecture = $derived(magasin.mode !== 'ecriture');

  async function commencer() {
    await magasin.demarrer(donneesVides(crypto.randomUUID()));
    if (magasin.donnees) continuer();
  }
</script>

<div class="accueil">
  <h1>Vos échéances RH, toujours à temps.</h1>
  <p>Indiquez une date d'embauche : DueDate RH calcule la suite et vous dit quoi faire, et quand. Tout reste sur ce PC.</p>
  <div class="choix">
    <section class="carte">
      <h2>Première utilisation</h2>
      {#if 'showSaveFilePicker' in window}
        <p>Créez un nouveau fichier pour votre copie de sécurité, par exemple dans Documents. Elle se mettra à jour toute seule.</p>
        <button class="bouton" disabled={lecture} onclick={choisir}>Choisir l'emplacement de la copie</button>
      {:else}
        <p>Votre navigateur permet de télécharger une copie. Un rappel vous invitera à la renouveler tous les 7 jours.</p>
        <button class="bouton" disabled={lecture} onclick={choisir}>Télécharger une copie</button>
      {/if}
    </section>
    <section class="carte">
      <h2>J'ai déjà une copie</h2>
      <p>Nouveau PC ou navigateur nettoyé ? Retrouvez tout votre suivi.</p>
      <button class="bouton leger" disabled={lecture} onclick={ouvrir}>Ouvrir ma copie</button>
    </section>
  </div>
  <div><button class="lien" disabled={lecture} onclick={commencer}>Commencer sans copie</button></div>
</div>
