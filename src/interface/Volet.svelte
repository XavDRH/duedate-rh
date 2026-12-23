<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { ajusterDate, classerSansObjet, cocherAction, decider, marquerFaite, renouvelerEssai, reporter, retablirDate } from '../donnees/actions';
  import type { EcheanceSuivie, Personne } from '../donnees/modele';
  import { ecartJours } from '../moteur/dates';
  import { couleur, dateFr, delaiEnMots, explication, jourJournal, nom, traitee } from './textes';
  import FormulaireEcheance from './FormulaireEcheance.svelte';
  import Exporter from './Exporter.svelte';

  let { e, p, fermer, retenir }: {
    e?: EcheanceSuivie; p?: Personne; fermer: () => void; retenir: (id: string) => void;
  } = $props();
  const d = $derived(magasin.donnees!);
  const lecture = $derived(magasin.mode !== 'ecriture');
  const termine = $derived(e && e.date < magasin.aujourdhui);
  const renouvelable = $derived(!termine && p?.contrat === 'CDI' && !e?.essaiRenouvele &&
    p.categorie && d.entreprise.essais[p.categorie]?.renouvellement !== 'non');
  const historique = $derived(d.journal.filter(l => l.echeanceId === e?.id).reverse());
  let dialogue: HTMLDialogElement;
  let retour: HTMLElement | null;
  let action = $state('');
  let date = $state('');
  let motif = $state('');
  let agenda = $state(false);
  let erreur = $state('');
  let attente = $state(false);
  const bloqué = $derived(lecture || attente);

  onMount(() => {
    dialogue.showModal();
    if (!e) dialogue.querySelector('input')?.focus();
  });

  async function choisir(choix: string) {
    erreur = motif = '';
    if (choix) retour = document.activeElement as HTMLElement;
    action = choix;
    date = choix === 'modifier' || choix === 'Reporter' ? e!.date
      : choix === 'Essai renouvelé' || (choix === 'Essai rompu' && termine) ? '' : magasin.aujourdhui;
    await tick();
    if (choix) dialogue.querySelector<HTMLInputElement>('form input')?.focus();
    else (retour?.isConnected ? retour : dialogue.querySelector<HTMLButtonElement>('button.lien'))?.focus();
  }

  async function valider(choix: string) {
    if (!e || bloqué) return;
    const { id } = e;
    const avant = d;
    erreur = '';
    const annonce = choix === 'modifier' ? 'Date ajustée.' : choix === 'rétablir' ? 'Date calculée rétablie.'
      : choix === 'Reporter' ? 'Échéance reportée.' : choix === 'Marquer comme fait' ? 'Échéance marquée comme faite.' : choix + '.';
    attente = true;
    await magasin.appliquer((donnees, c) => {
      switch (choix) {
        case 'modifier': return ajusterDate(donnees, id, date, c);
        case 'rétablir': return retablirDate(donnees, id, c);
        case 'Reporter': return reporter(donnees, id, date, motif, c);
        case 'Sans objet': return classerSansObjet(donnees, id, motif, c);
        case 'Essai renouvelé': return renouvelerEssai(donnees, id, date, c);
        case 'Embauche confirmée': return decider(donnees, id, 'confirmee', date, c);
        case 'Essai rompu': return decider(donnees, id, 'rompue', date, c);
        case 'Marquer comme fait': return marquerFaite(donnees, id, date, c);
        default: throw new Error('Choisissez une action.');
      }
    }, annonce);
    attente = false;
    if (magasin.donnees === avant) {
      erreur = magasin.message;
      return;
    }
    if (choix === 'modifier' || choix === 'rétablir') await choisir('');
    else {
      if (magasin.donnees?.echeances.some(v => v.id === id && traitee(v))) retenir(id);
      dialogue.close();
    }
  }
</script>

{#snippet formulaire()}
  <form class="ajuster" onsubmit={event => { event.preventDefault(); valider(action); }}>
    {#if action === 'Essai renouvelé'}
      <p class="source">Avant de renouveler, vérifiez l’accord de branche, la clause au contrat et l’accord écrit du salarié.</p>
    {/if}
    {#if action !== 'Sans objet'}
      <label for="date-action">{action === 'Marquer comme fait' ? 'Date de réalisation'
        : action === 'Essai renouvelé' ? 'Nouvelle fin de l’essai'
        : action === 'modifier' || action === 'Reporter' ? 'Nouvelle date' : 'Date de décision'}</label>
      <input id="date-action" type="date" required max={action === 'Essai rompu' ? e?.date : undefined} bind:value={date} />
    {/if}
    {#if action === 'Reporter' || action === 'Sans objet'}
      <label for="motif">Motif</label>
      <input id="motif" required bind:value={motif} />
    {/if}
    {#if erreur}<p role="alert" class="erreur">{erreur}</p>{/if}
    <div class="actions">
      <button class="bouton" disabled={bloqué}>{action === 'modifier' ? 'Enregistrer la date' : action}</button>
      <button type="button" class="bouton leger" disabled={attente} onclick={() => choisir('')}>Annuler</button>
    </div>
  </form>
{/snippet}

<dialog class="volet" aria-labelledby="titre-volet" bind:this={dialogue} onclose={fermer}
  onpointerdown={event => { if (event.target === dialogue && event.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header>
    <div>
      <h2 id="titre-volet">{e?.libelle ?? 'Ajouter une échéance'}</h2>
      {#if p}<p>{[nom(p), p.contrat, p.service].filter(Boolean).join(', ')}</p>{/if}
    </div>
    <button class="fermer" onclick={() => dialogue.close()}>Fermer</button>
  </header>
  {#if !e}
    <FormulaireEcheance fermer={() => dialogue.close()} />
  {:else}
    {const jours = $derived(ecartJours(magasin.aujourdhui, e.date))}
    <div class={['gros', !traitee(e) && couleur(jours)]}>
      <strong>{dateFr(e.date)}</strong>
      <span>{e.realiseeLe ? 'Fait le ' + dateFr(e.realiseeLe) : traitee(e) ? 'Sans objet' : delaiEnMots(jours)}</span>
    </div>
    {#if e.note}<p>{e.note}</p>{/if}
    {#if !traitee(e)}
      {#if e.decisionAvant}
        <h3>Quelle est votre décision ?</h3>
        <p class="source">
          {#if termine}
            L'essai est terminé depuis le {dateFr(e.date)}. S'il n'a pas été rompu avant, le contrat se poursuit normalement.
          {:else if e.decisionAvant < magasin.aujourdhui}
            Le délai de prévenance n'est plus entier depuis le {dateFr(e.decisionAvant)}. Vérifiez les conséquences avant de rompre l'essai.
          {:else}
            Pour rompre l'essai en respectant le délai de prévenance, prévenez la personne au plus tard le {dateFr(e.decisionAvant)}.
          {/if}
        </p>
        {#if termine}<p class="source">Choisissez « Essai rompu » uniquement pour une rupture à une date antérieure ou égale à la fin de l'essai.</p>{/if}
      {/if}
      {#if action && action !== 'modifier'}
        {@render formulaire()}
      {:else}
        <div class="actions">
          {#each e.decisionAvant ? ['Embauche confirmée', 'Essai renouvelé', 'Essai rompu'] : ['Marquer comme fait', 'Reporter', 'Sans objet'] as choix, i}
            {#if choix !== 'Essai renouvelé' || renouvelable}
              <button class={['bouton', { leger: i > 0 }]} disabled={bloqué} onclick={() => choisir(choix)}>{choix}</button>
            {/if}
          {/each}
        </div>
      {/if}
    {/if}

    {#if e.actions.length}
      <h3 id="a-faire">À faire</h3>
      <div class="cases" role="group" aria-labelledby="a-faire">
        {#each e.actions as a, i}
          <label><input type="checkbox" checked={a.faite} disabled={bloqué || traitee(e)}
            onchange={ev => { const faite = ev.currentTarget.checked, id = e.id; magasin.appliquer((s, c) => cocherAction(s, id, i, faite, c)); }} />{a.texte}</label>
        {/each}
      </div>
    {/if}

    <h3>Pourquoi cette date ?</h3>
    <p class="source">
      {explication(d, e, p)}
      {#if e.ajusteeManuellement}
        Date choisie par vous.
        {#if e.dateCalculee}Le calcul donnait le {dateFr(e.dateCalculee)}.{/if}
      {:else if e.statut === 'reporte'}Échéance reportée. {e.motif ?? ''}{/if}
      {#if !traitee(e) && !action}
        <button class="lien" disabled={bloqué} onclick={() => choisir('modifier')}>{e.ajusteeManuellement ? 'Modifier' : 'modifier'} la date</button>{#if e.ajusteeManuellement && e.dateCalculee}
          ou <button class="lien" disabled={bloqué} onclick={() => valider('rétablir')}>revenir à la date calculée</button>{/if}.
      {/if}
    </p>
    {#if action === 'modifier'}{@render formulaire()}
    {:else if !action && erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
    {#if !traitee(e)}<p><button class="lien" onclick={() => agenda = true}>Ajouter à mon calendrier</button></p>{/if}
    <h3>Historique</h3>
    <ul class="histo">
      {#each historique as ligne}
        <li>{jourJournal(ligne.quand)}, {ligne.texte}</li>
      {:else}<li>Aucune modification.</li>{/each}
    </ul>
  {/if}
</dialog>
{#if agenda && e}<Exporter echeances={[e]} filtre={false} fermer={() => agenda = false} />{/if}
