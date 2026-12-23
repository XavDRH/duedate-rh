<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { ajouterPersonne, archiverPersonne, modifierPersonne, supprimerPersonne, verifierPersonne,
    type SaisiePersonne } from '../donnees/actions';
  import type { Personne } from '../donnees/modele';
  import { nom } from './textes';

  let { personne, fermer }: { personne?: Personne; fermer: () => void } = $props();
  const p = untrack(() => personne);
  const nombre = $derived(magasin.donnees!.echeances.filter(e => e.personneId === p?.id).length);
  let dialogue: HTMLDialogElement;
  let attente = $state(false);
  let suppression = $state(false);
  let details = $state(false);
  let erreur = $state('');
  let erreurs = $state<ReturnType<typeof verifierPersonne>>({});
  let s = $state<SaisiePersonne>(p ? { ...p } : { nom: '', prenom: '', dateEntree: '', contrat: 'CDI' });
  let choix = $state(!p?.essaiContrat ? 'habituel' : p.essaiContrat.valeur ? 'court' : 'aucun');
  let duree = $state(p?.essaiContrat?.valeur || undefined);
  let unite = $state(p?.essaiContrat?.unite ?? 'mois');
  const bloque = $derived(magasin.mode !== 'ecriture' || attente);

  onMount(() => {
    dialogue.showModal();
    if (!p) dialogue.querySelector('input')?.focus();
  });

  async function agir(action: Parameters<typeof magasin.appliquer>[0], annonce: Parameters<typeof magasin.appliquer>[1]) {
    if (bloque) return;
    attente = true;
    const avant = magasin.donnees;
    await magasin.appliquer(action, annonce);
    attente = false;
    if (avant === magasin.donnees) erreur = magasin.message;
    else dialogue.close();
  }

  function enregistrer(event: SubmitEvent) {
    event.preventDefault();
    const fiche = $state.snapshot(s);
    fiche.nom = fiche.nom.trim();
    fiche.prenom = fiche.prenom.trim();
    if (!fiche.dateNaissance) delete fiche.dateNaissance;
    if (fiche.contrat !== 'CDD') delete fiche.dateFinContrat;
    if (!fiche.categorie) delete fiche.categorie;
    if (choix === 'habituel' || fiche.contrat === 'Autre') delete fiche.essaiContrat;
    else fiche.essaiContrat = { valeur: choix === 'aucun' ? 0 : duree ?? -1, unite };
    erreurs = verifierPersonne(fiche);
    if (choix === 'court' && fiche.contrat !== 'Autre' && !duree) erreurs.essaiContrat = 'Indiquez une durée supérieure à zéro.';
    if (Object.keys(erreurs).length) {
      if (erreurs.dateNaissance || erreurs.suspension || erreurs.essaiContrat) details = true;
      return;
    }
    const avant = magasin.donnees!.echeances.length;
    if (p) agir((d, c) => modifierPersonne(d, p.id, fiche, c), 'Fiche enregistrée.');
    else agir((d, c) => ajouterPersonne(d, fiche, c), suite => {
      const n = suite.echeances.length - avant;
      return nom(suite.personnes.at(-1)!) + ' · ' + (n === 0
        ? 'Aucune échéance créée. Seules les échéances à venir sont créées.'
        : n === 1 ? '1 échéance créée.' : n + ' échéances créées.');
    });
  }
</script>

{#snippet probleme(champ: keyof SaisiePersonne)}
  {#if erreurs[champ]}<small class="erreur" role="alert">{erreurs[champ]}</small>{/if}
{/snippet}

<dialog class="volet" bind:this={dialogue} aria-labelledby="titre-personne" onclose={fermer}
  onpointerdown={e => { if (!attente && e.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header>
    <h2 id="titre-personne">{p ? nom(p) : 'Ajouter une personne'}</h2>
    <button class="fermer" disabled={attente} onclick={() => dialogue.close()}>Fermer</button>
  </header>
  {#if p && suppression}
    <h3>Supprimer {nom(p)} ?</h3>
    <p>La fiche, ses {nombre} échéance{nombre > 1 ? 's' : ''} et leur historique seront supprimés.</p>
    <div class="actions">
      <button class="bouton" disabled={bloque} onclick={() => agir(d => supprimerPersonne(d, p.id), 'Fiche supprimée.')}>Confirmer la suppression</button>
      <button class="bouton leger" onclick={() => suppression = false}>Annuler</button>
    </div>
  {:else}
    <form class="fiche" novalidate onsubmit={enregistrer}>
      <fieldset disabled={bloque}>
        <label>Nom<input required bind:value={s.nom} /></label>{@render probleme('nom')}
        <label>Prénom<input required bind:value={s.prenom} /></label>{@render probleme('prenom')}
        <label>Date d’entrée<input type="date" required bind:value={s.dateEntree} /></label>{@render probleme('dateEntree')}
        <label>Contrat<select bind:value={s.contrat}><option>CDI</option><option>CDD</option><option>Autre</option></select></label>
        {#if s.contrat === 'CDD'}
          <label>Fin de contrat<input type="date" required bind:value={s.dateFinContrat} /></label>{@render probleme('dateFinContrat')}
        {/if}
        {#if s.contrat === 'CDI'}
          <label>Catégorie professionnelle
            <select bind:value={s.categorie}>
              <option value={undefined}>À préciser</option>
              <option value="ouvrier-employe">Ouvrier ou employé</option>
              <option value="technicien-maitrise">Technicien ou agent de maîtrise</option>
              <option value="cadre">Cadre</option>
            </select>
          </label>
          {#if !s.categorie}<small class="avertissement">Sans catégorie, la fin de période d’essai ne peut pas être calculée.</small>{/if}
        {/if}
        <details bind:open={details}>
          <summary>Informations facultatives</summary>
          <label>Matricule<input bind:value={s.matricule} /></label>
          <label>Service<input bind:value={s.service} /></label>
          <label>Responsable<input bind:value={s.responsable} /></label>
          <label>Date de naissance<input type="date" bind:value={s.dateNaissance} /></label>{@render probleme('dateNaissance')}
          {#if s.contrat !== 'Autre'}
            <label>Période d’essai prévue au contrat
              <select bind:value={choix}>
                <option value="habituel">Durée habituelle</option>
                <option value="court">Durée plus courte</option>
                <option value="aucun">Aucune</option>
              </select>
            </label>
            {#if choix === 'court'}
              <div class="mesure">
                <input aria-label="Durée au contrat" type="number" min="1" bind:value={duree} />
                <select aria-label="Unité de durée" bind:value={unite}><option>mois</option><option>jours</option></select>
              </div>
              {@render probleme('essaiContrat')}
            {/if}
            <label>Jours d'absence prolongeant l'essai<input type="number" min="0" placeholder="0" bind:value={s.suspension} /></label>
            {@render probleme('suspension')}
          {/if}
        </details>
        <div class="actions">
          <button class="bouton">Enregistrer</button>
          <button type="button" class="bouton leger" onclick={() => dialogue.close()}>Annuler</button>
        </div>
        {#if p}
          <div class="actions">
            <button type="button" class="lien" onclick={() => agir((d, c) => archiverPersonne(d, p.id, !p.archivee, c),
              p.archivee ? 'Fiche désarchivée.' : 'Fiche archivée.')}>{p.archivee ? 'Désarchiver' : 'Archiver'}</button>
            <button type="button" class="lien" onclick={() => suppression = true}>Supprimer</button>
          </div>
        {/if}
      </fieldset>
    </form>
  {/if}
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
</dialog>
