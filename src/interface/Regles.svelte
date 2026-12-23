<script lang="ts">
  import { magasin } from '../application/magasin.svelte';
  import { aTraiter } from '../donnees/actions';
  import { nouveauteDisponible, tousLesTypes, type TypeEcheance } from '../donnees/modele';
  import { activerType, estFournie } from '../donnees/reglages';
  import { phraseRegle } from './textes';
  import EditeurRegle from './EditeurRegle.svelte';

  let { ouvert = $bindable(false), versEntreprise }: { ouvert: boolean; versEntreprise: () => void } = $props();
  const d = $derived(magasin.donnees!);
  const lecture = $derived(magasin.mode !== 'ecriture');
  const types = $derived(tousLesTypes(d));
  const groupes = $derived([...new Set(types.map(t => t.groupe))]);
  const nombres = $derived.by(() => {
    const n: Record<string, number> = {};
    for (const e of aTraiter(d)) if (e.regleId) n[e.regleId] = (n[e.regleId] ?? 0) + 1;
    return n;
  });
  let choisie = $state.raw<TypeEcheance | undefined>();
  let aConfirmer = $state.raw<TypeEcheance | null>(null);
  let confirmation = $state<HTMLDialogElement>();
  $effect(() => { if (aConfirmer) confirmation?.showModal(); });

  function ouvrir(t?: TypeEcheance) {
    choisie = t;
    ouvert = true;
  }
  const basculer = (t: TypeEcheance, actif: boolean) =>
    magasin.appliquer((s, c) => activerType(s, t.id, actif, c), t.libelle + (actif ? ' : règle utilisée.' : ' : règle désactivée.'));

  async function changer(event: Event & { currentTarget: HTMLInputElement }, t: TypeEcheance) {
    const interrupteur = event.currentTarget, actif = interrupteur.checked;
    if (t.prioritaire && !actif) {
      interrupteur.checked = true;
      aConfirmer = t;
      return;
    }
    await basculer(t, actif);
    interrupteur.checked = !magasin.donnees!.desactives.includes(t.id);
  }
</script>

<div class="tete">
  <div><h1>Règles</h1><p>Elles calculent vos échéances. Adaptez-les à votre convention, ou créez les vôtres.</p></div>
  <button class="bouton" disabled={lecture} onclick={() => ouvrir()}>Créer une règle</button>
</div>
{#each groupes as groupe}
  <section class="groupe">
    <h2>{groupe}</h2>
    <ul class="regles">
      {#each types.filter(t => t.groupe === groupe) as t (t.id)}
        {const actif = $derived(!d.desactives.includes(t.id))}
        {const nombre = $derived(nombres[t.id] ?? 0)}
        <li class={['regle', { off: !actif }]}>
          <input class="inter" type="checkbox" role="switch" aria-label={'Utiliser : ' + t.libelle} checked={actif} disabled={lecture} onchange={e => changer(e, t)} />
          <button class="quoi" onclick={() => ouvrir(t)}>
            <strong>{t.libelle}</strong><span>{phraseRegle(t, d)}</span>
            {#if t.prioritaire}<span class="prio">Prioritaire</span>{/if}
            {#if !estFournie(t.id)}<span class="etiq">Créée par vous</span>{:else if d.types[t.id]}<span class="etiq">Modifiée</span>{/if}
            {#if nouveauteDisponible(d, t.id)}<span class="etiq neuve">Nouvelle version</span>{/if}
          </button>
          <span class="nb">{actif ? nombre + (nombre > 1 ? ' échéances' : ' échéance') : 'Non utilisée'}</span>
        </li>
      {/each}
    </ul>
  </section>
{/each}
{#if ouvert}
  {#key choisie}<EditeurRegle type={choisie} fermer={() => ouvert = false} {versEntreprise} />{/key}
{/if}
{#if aConfirmer}
  <dialog class="confirmer" bind:this={confirmation} aria-labelledby="titre-confirmer" onclose={() => aConfirmer = null}>
    <h2 id="titre-confirmer">Ne plus suivre les périodes d'essai ?</h2>
    <p>Vous ne serez plus prévenu avant la date limite de décision. Les échéances à faire de cette règle seront retirées.</p>
    <div class="actions">
      <button class="bouton" onclick={async () => { const t = aConfirmer!; confirmation!.close(); await basculer(t, false); }}>Ne plus les suivre</button>
      <button class="bouton leger" onclick={() => confirmation!.close()}>Annuler</button>
    </div>
  </dialog>
{/if}
