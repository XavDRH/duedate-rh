<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { ajouterEcheance } from '../donnees/actions';
  import { nom } from './textes';

  let { fermer }: { fermer: () => void } = $props();
  let libelle = $state('');
  let personne = $state('');
  let date = $state(magasin.aujourdhui);
  let note = $state('');
  let erreur = $state('');
  let attente = $state(false);

  async function ajouter(event: SubmitEvent) {
    event.preventDefault();
    if (attente || magasin.mode !== 'ecriture') return;
    attente = true;
    const avant = magasin.donnees;
    await magasin.appliquer((d, c) => ajouterEcheance(d, {
      personneId: personne || null, libelle: libelle.trim(), date, note: note.trim(),
    }, c), 'Échéance ajoutée.');
    attente = false;
    if (magasin.donnees !== avant) fermer();
    else erreur = magasin.message;
  }
</script>

<form class="ajuster" onsubmit={ajouter}>
  <label for="libelle">Libellé</label>
  <input id="libelle" required bind:value={libelle} />
  <label for="personne">Personne</label>
  <select id="personne" bind:value={personne}>
    <option value="">Sans personne associée</option>
    {#each magasin.donnees!.personnes.filter(p => !p.archivee) as p}
      <option value={p.id}>{nom(p)}</option>
    {/each}
  </select>
  <label for="date">Date de l’échéance</label>
  <input id="date" type="date" required bind:value={date} />
  <label for="note">Note (facultatif)</label>
  <textarea id="note" rows="3" bind:value={note}></textarea>
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
  <div class="actions">
    <button class="bouton" disabled={attente || magasin.mode !== 'ecriture'}>Ajouter une échéance</button>
    <button type="button" class="bouton leger" onclick={fermer}>Annuler</button>
  </div>
</form>
