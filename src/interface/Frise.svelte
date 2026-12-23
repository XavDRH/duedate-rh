<script lang="ts">
  import type { EcheanceSuivie } from '../donnees/modele';
  import { dateFr, semaines } from './textes';
  import { magasin } from '../application/magasin.svelte';
  import { ajouterJours } from '../moteur/dates';

  let { echeances, semaine = $bindable() }: {
    echeances: EcheanceSuivie[]; semaine: string | null;
  } = $props();
  const jour = $derived(magasin.aujourdhui);
  const calendrier = $derived(semaines(jour, 10));
  const mois = $derived([...new Set(calendrier.map(s => s.mois))]);
  const colonnes = $derived.by(() => {
    const sept = ajouterJours(jour, 7);
    const liste = ['retard', ...calendrier.map(s => s.debut)].map(debut => ({
      debut, marques: [] as string[], nombre: 0,
    }));
    const lundi = Date.parse(calendrier[0]!.debut);
    for (const e of echeances) {
      const col = liste[e.date < jour ? 0 : 1 + Math.floor((Date.parse(e.date) - lundi) / 604800000)];
      if (!col) continue;
      col.nombre++;
      if (col.marques.length < 10) col.marques.push(e.decisionAvant ? 'e' : e.date < jour ? 'r' : e.date <= sept ? 's' : '');
    }
    return liste;
  });
</script>

<section class="frise" aria-label="Les dix prochaines semaines">
  <div class="semaines">
    <div class="mois">En retard</div>
    {#each mois as m}
      <div class="mois" style:grid-column={'span ' + calendrier.filter(s => s.mois === m).length}>{m}</div>
    {/each}
    {#each colonnes as col, i}
      {const libelle = $derived(i === 0 ? (col.nombre ? 'à traiter' : 'rien') : i === 1 ? 'cette semaine' : 'du ' + dateFr(col.debut))}
      <button class={['sem', { ici: i === 1 }]} aria-pressed={semaine === col.debut}
        aria-label={(i ? '' : 'En retard : ') + (i || col.nombre ? col.nombre + ' échéance' + (col.nombre > 1 ? 's ' : ' ') : '') + libelle}
        onclick={() => semaine = semaine === col.debut ? null : col.debut}>
        {#if col.nombre > 10}<small>{col.nombre} échéances</small>{/if}
        <span class="marques">{#each col.marques as classe}<b class={classe}></b>{/each}</span>
        <small>{libelle}</small>
      </button>
    {/each}
  </div>
</section>
