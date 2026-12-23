<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import type { Rubrique } from '../donnees/modele';
  import { RUBRIQUES_FOURNIES } from '../donnees/catalogue';
  import { enregistrerRubriques } from '../donnees/reglages';

  let { fermer }: { fermer: () => void } = $props();
  const TYPES = [['texte', 'Texte'], ['date', 'Date'], ['nombre', 'Nombre'], ['liste', 'Liste de choix'], ['oui-non', 'Oui ou non']] as const;
  const fournie = (id: string) => RUBRIQUES_FOURNIES.some(r => r.id === id);
  let dialogue: HTMLDialogElement;
  let lignes = $state(untrack(() => magasin.donnees!.rubriques.map(r => ({ ...r, texteChoix: r.choix?.join(', ') ?? '' }))));
  let erreur = $state(''), attente = $state(false);
  const remplies = (id: string) => magasin.donnees!.personnes.filter(p => p.rubriques[id]).length;
  const perdues = $derived(magasin.donnees!.rubriques.filter(r => !lignes.some(l => l.id === r.id) && remplies(r.id)));
  onMount(() => dialogue.showModal());

  function deplacer(i: number, sens: number) {
    const [ligne] = lignes.splice(i, 1);
    lignes.splice(i + sens, 0, ligne!);
  }

  async function enregistrer(event: SubmitEvent) {
    event.preventDefault();
    const rubriques = $state.snapshot(lignes).map(({ texteChoix, choix: _, ...r }): Rubrique => r.type === 'liste'
      ? { ...r, choix: [...new Set(texteChoix.split(',').map(v => v.trim()).filter(Boolean))] } : r);
    attente = true;
    const avant = magasin.donnees;
    await magasin.appliquer((d, c) => enregistrerRubriques(d, rubriques, c), 'Rubriques enregistrées.');
    attente = false;
    if (avant === magasin.donnees) erreur = magasin.message;
    else dialogue.close();
  }
</script>

<dialog class="volet large" bind:this={dialogue} aria-labelledby="titre-rubriques" onclose={fermer}
  onpointerdown={e => { if (e.target === dialogue && !attente && e.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header><h2 id="titre-rubriques">Rubriques des fiches</h2><button class="fermer" onclick={() => dialogue.close()}>Fermer</button></header>
  <p>Ajoutez les informations utiles à votre suivi, par exemple une date de permis ou un site.</p>
  <p class="avertissement">N'enregistrez aucune information de santé : ni motif d'arrêt, ni avis médical, ni handicap.</p>
  <form onsubmit={enregistrer} novalidate>
    <fieldset disabled={attente || magasin.mode !== 'ecriture'}>
      <ul class="rubriques">
        {#each lignes as l, i (l.id)}
          <li>
            <input aria-label="Nom de la rubrique" placeholder="Nom" bind:value={l.nom} />
            <select aria-label={'Type de ' + (l.nom || 'la rubrique')} disabled={fournie(l.id)} bind:value={l.type}>
              {#each TYPES as [id, titre]}<option value={id}>{titre}</option>{/each}
            </select>
            {#if l.type === 'liste'}<input class="choix-liste" aria-label={'Choix de ' + l.nom} placeholder="Paris, Lyon, Lille" bind:value={l.texteChoix} />{/if}
            <div class="actions">
              <label class="case"><input type="checkbox" checked={!l.masquee} onchange={e => l.masquee = !e.currentTarget.checked} />Affichée</label>
              <button type="button" class="lien" disabled={!i} aria-label={'Monter ' + l.nom} onclick={() => deplacer(i, -1)}>Monter</button>
              <button type="button" class="lien" disabled={i === lignes.length - 1} aria-label={'Descendre ' + l.nom} onclick={() => deplacer(i, 1)}>Descendre</button>
              {#if !fournie(l.id)}<button type="button" class="lien" aria-label={'Supprimer ' + l.nom} onclick={() => lignes.splice(i, 1)}>Supprimer</button>{/if}
            </div>
          </li>
        {/each}
      </ul>
      <button type="button" class="lien" onclick={() => lignes.push({ id: crypto.randomUUID(), nom: '', type: 'texte', masquee: false, texteChoix: '' })}>Ajouter une rubrique</button>
      {#each perdues as r}<p class="avertissement">« {r.nom} » est remplie pour {remplies(r.id)} personne{remplies(r.id) > 1 ? 's' : ''}. Ces valeurs seront effacées.</p>{/each}
      {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
      <div class="pied"><div class="actions">
        <button class="bouton">Enregistrer les rubriques</button>
        <button type="button" class="bouton leger" onclick={() => dialogue.close()}>Annuler</button>
      </div></div>
    </fieldset>
  </form>
</dialog>
