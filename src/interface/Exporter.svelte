<script lang="ts">
  import { onMount } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { creerCalendrier } from '../donnees/calendrier';
  import { tableauEcheances } from '../donnees/export';
  import type { EcheanceSuivie } from '../donnees/modele';
  import { ecrireCsv } from '../donnees/tableur';
  import { telecharger } from './fichiers';
  import { horodatage, traitee } from './textes';

  let { echeances, filtre, fermer, imprimer }: { echeances: EcheanceSuivie[]; filtre: boolean; fermer: () => void; imprimer?: () => void } = $props();
  let dialogue: HTMLDialogElement;
  let anonyme = $state(false), rappelsSepares = $state(true);
  const ouvertes = $derived(echeances.filter(e => !traitee(e)));
  onMount(() => dialogue.showModal());

  function calendrier() {
    telecharger(creerCalendrier(magasin.donnees!, ouvertes, { anonyme, rappelsSepares }, new Date().toISOString()),
      'Échéances RH ' + horodatage() + '.ics', 'text/calendar;charset=utf-8');
  }
  function tableau() {
    telecharger(ecrireCsv(tableauEcheances(magasin.donnees!, echeances, magasin.aujourdhui)), 'Échéances RH ' + horodatage() + '.csv', 'text/csv;charset=utf-8');
  }
</script>

<dialog class="volet" bind:this={dialogue} aria-labelledby="titre-export" onclose={fermer}
  onpointerdown={e => { if (e.target === dialogue && e.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header><h2 id="titre-export">{imprimer ? 'Exporter les échéances' : 'Ajouter à mon calendrier'}</h2><button class="fermer" onclick={() => dialogue.close()}>Fermer</button></header>
  {#if imprimer}
    <p>{echeances.length} échéance{echeances.length > 1 ? 's' : ''}{filtre ? ', selon vos filtres' : ''}.</p>
    <h3>Mon calendrier</h3>
  {/if}
  <p class="source">Pour être prévenu même quand DueDate RH est fermé. Enregistrez le fichier, puis ouvrez-le : Outlook propose d'ajouter les rendez-vous. Une période d'essai y figure à sa date limite de décision.</p>
  <div class="cases">
    <label><input type="checkbox" bind:checked={rappelsSepares} />Ajouter un rendez-vous à chaque rappel, par exemple 30 et 7 jours avant (conseillé avec Outlook)</label>
    <label><input type="checkbox" bind:checked={anonyme} />Remplacer les noms par des initiales, si votre agenda est partagé</label>
  </div>
  <p class="source">Si une date change ensuite, refaites l'export : l'agenda ne se met pas à jour tout seul.</p>
  <div class="actions"><button class="bouton" disabled={!ouvertes.length} onclick={calendrier}>Enregistrer pour mon calendrier</button></div>
  {#if imprimer}
    <h3>Tableau pour Excel</h3>
    <p class="source">Le fichier contient les noms en clair. Rangez-le dans un dossier protégé.</p>
    <div class="actions"><button class="bouton leger" disabled={!echeances.length} onclick={tableau}>Enregistrer le tableau</button></div>
    <h3>Papier ou PDF</h3>
    <div class="actions"><button class="bouton leger" disabled={!echeances.length} onclick={() => { dialogue.close(); imprimer(); }}>Imprimer la liste</button></div>
  {/if}
</dialog>
