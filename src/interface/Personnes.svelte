<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { aTraiter } from '../donnees/actions';
  import type { Personne, EcheanceSuivie } from '../donnees/modele';
  import { ecartJours } from '../moteur/dates';
  import { couleur, dateFr, delaiEnMots } from './textes';
  import FichePersonne from './FichePersonne.svelte';
  import Rubriques from './Rubriques.svelte';
  import Import from './Import.svelte';

  let { ouvert = $bindable(false) }: { ouvert: boolean } = $props();
  let selection = $state.raw<Personne | undefined>();
  let recherche = $state('');
  let rubriques = $state(false);
  let importation = $state(false);
  let archives = $state(false);
  const d = $derived(magasin.donnees!);
  const normaliser = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const terme = $derived(normaliser(recherche));
  const nombre = $derived(d.personnes.filter(p => !p.archivee).length);
  const liste = $derived(d.personnes.filter(p => (archives || !p.archivee) &&
    (!terme || normaliser([p.nom, p.prenom, p.service, p.matricule, p.prenom, p.nom].join(' ')).includes(terme)))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr')));
  const prochaines = $derived.by(() => {
    const resultat = new Map<string, EcheanceSuivie>();
    for (const e of aTraiter(d)) {
      if (e.personneId && !resultat.has(e.personneId)) resultat.set(e.personneId, e);
    }
    return resultat;
  });

  function ouvrir(p?: Personne) {
    rubriques = importation = false;
    selection = p;
    ouvert = true;
  }
</script>

<div class="tete">
  <div><h1>Personnes</h1><p>{nombre} {nombre > 1 ? 'personnes suivies' : 'personne suivie'}</p></div>
  <div class="actions">
    <button class="bouton leger" disabled={magasin.mode !== 'ecriture'} onclick={() => { importation = ouvert = true; }}>Importer</button>
    <button class="bouton" disabled={magasin.mode !== 'ecriture'} onclick={() => ouvrir()}>Ajouter une personne</button>
  </div>
</div>
<div class="outils">
  <input type="search" placeholder="Chercher un nom ou un service" aria-label="Chercher un nom ou un service" bind:value={recherche} />
  {#if d.reglages.mode === 'complet'}
    <button class="lien" disabled={magasin.mode !== 'ecriture'} onclick={() => { rubriques = true; ouvert = true; }}>Gérer les rubriques</button>
  {/if}
  {#if nombre < d.personnes.length}
    <button class="lien" aria-pressed={archives} onclick={() => archives = !archives}>
      {archives ? 'Masquer' : 'Voir'} les personnes archivées ({d.personnes.length - nombre})
    </button>
  {/if}
</div>
<div class="table">
  <table class="personnes">
    <thead><tr><th>Nom</th><th>Contrat</th><th>Service</th><th>Entrée</th><th>Prochaine échéance</th></tr></thead>
    <tbody>
      {#each liste as p (p.id)}
        {const e = $derived(prochaines.get(p.id))}
        <tr>
          <td><button class="quoi" onclick={() => ouvrir(p)}><strong>{p.nom} {p.prenom}</strong></button>{#if p.archivee} · Archivée{/if}</td>
          <td>{p.contrat}</td><td>{p.service || '—'}</td>
          <td>{dateFr(p.dateEntree)}</td>
          <td>
            {#if e}
              {const jours = $derived(ecartJours(magasin.aujourdhui, e.date))}
              <span class={['puce', couleur(jours)]}></span>{dateFr(e.date)}, {e.libelle.charAt(0).toLowerCase() + e.libelle.slice(1)}
              {#if jours <= 7}<small>{delaiEnMots(jours)}</small>{/if}
            {:else}Aucune{/if}
          </td>
        </tr>
      {:else}
        <tr><td colspan="5">{terme ? 'Personne ne correspond à cette recherche.' : 'Aucune personne enregistrée.'}</td></tr>
      {/each}
    </tbody>
  </table>
</div>
{#if ouvert && importation}
  <Import fermer={() => ouvert = importation = false} />
{:else if ouvert && rubriques}
  <Rubriques fermer={() => ouvert = rubriques = false} />
{:else if ouvert}
  <FichePersonne personne={selection} fermer={() => ouvert = false} />
{/if}
