<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import type { Personne } from '../donnees/modele';
  import { creerRetour, entretienRecent, visiteRepriseRequise } from '../donnees/reglages';
  import { ajouterJours } from '../moteur/dates';
  import { court } from './textes';

  // Les réponses restent dans cet écran : seules les échéances sont enregistrées, sans motif.
  let { p, fermer, annuler }: { p: Personne; fermer: () => void; annuler: () => void } = $props();
  let reprise = $state(magasin.aujourdhui);
  let s = $state({ maternite: false, maladiePro: false, accident30: false, autre60: false, dispense: false });
  let conge = $state(false);
  let erreur = $state('');
  const visite = $derived(visiteRepriseRequise(s));
  const recent = $derived(!!reprise && entretienRecent(magasin.donnees!, p.id, reprise));
  const entretien = $derived((s.maternite || conge) && !recent);
  const situation = $derived(s.maternite || s.maladiePro || s.accident30 || s.autre60);

  async function creer(event: SubmitEvent) {
    event.preventDefault();
    const avant = magasin.donnees;
    const choix = { reprise, visite, entretien };
    await magasin.appliquer((d, c) => creerRetour(d, p.id, choix, c), 'Retour enregistré : échéances ajoutées.');
    if (avant === magasin.donnees) erreur = magasin.message;
    else fermer();
  }
</script>

<form class="fiche" onsubmit={creer}>
  <fieldset disabled={magasin.mode !== 'ecriture'}>
    <label>Date de reprise<input type="date" required bind:value={reprise} /></label>
    <div>
      <h3 id="situations">Une de ces situations s'applique-t-elle ?</h3>
      <div class="cases" role="group" aria-labelledby="situations">
        <label><input type="checkbox" bind:checked={s.maternite} />Congé de maternité</label>
        <label><input type="checkbox" bind:checked={s.maladiePro} />Maladie professionnelle, quelle que soit la durée</label>
        <label><input type="checkbox" bind:checked={s.accident30} />Accident du travail d'au moins 30 jours</label>
        <label><input type="checkbox" bind:checked={s.autre60} />Autre maladie ou accident d'au moins 60 jours</label>
        <label><input type="checkbox" bind:checked={conge} />Congé d'adoption, parental, de proche aidant, sabbatique, supplémentaire de naissance, arrêt longue maladie ou fin de mandat syndical</label>
        {#if situation}
          <label><input type="checkbox" bind:checked={s.dispense} />Une visite de préreprise a eu lieu dans les 30 jours avant la reprise, et le médecin du travail n'a demandé aucun aménagement</label>
        {/if}
      </div>
      <p class="source"><strong>Vos réponses ne sont pas enregistrées.</strong> Seules les échéances sont créées, sans le motif.</p>
      <p class="source">Pour un arrêt délivré avant le 14 juin 2026, l'ancienne règle s'applique : ajoutez l'échéance à la main.</p>
    </div>
    <div class="exemple" aria-live="polite">
      {#if reprise && visite}<span>Visite de reprise, au plus tard</span><strong>{court(ajouterJours(reprise, 8))} {ajouterJours(reprise, 8).slice(0, 4)}</strong>{/if}
      {#if reprise && entretien}<span>Entretien de parcours à proposer</span><strong>{court(reprise)} {reprise.slice(0, 4)}</strong>{/if}
      {#if (s.maternite || conge) && recent}<span>Un entretien a eu lieu dans les 12 mois précédents : il n'est pas à refaire.</span>{/if}
      {#if !visite && !entretien && !((s.maternite || conge) && recent)}<span>{s.dispense && situation ? 'La visite de reprise n’est pas requise.' : 'Aucune échéance à créer pour l’instant.'}</span>{/if}
    </div>
    {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
    <div class="actions">
      <button class="bouton" disabled={!reprise || (!visite && !entretien)}>{visite && entretien ? 'Créer les échéances' : 'Créer l’échéance'}</button>
      <button type="button" class="bouton leger" onclick={annuler}>Annuler</button>
    </div>
  </fieldset>
</form>
