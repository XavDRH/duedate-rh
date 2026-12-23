<script lang="ts">
  import { tick } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { marquerFaite } from '../donnees/actions';
  import type { EcheanceSuivie } from '../donnees/modele';
  import { ajouterJours, ecartJours } from '../moteur/dates';
  import { aPreparer, dateFr, delaiEnMots, jourEtDate, nom, phraseDuJour, traitee } from './textes';
  import Frise from './Frise.svelte';
  import Ligne from './Ligne.svelte';
  import Volet from './Volet.svelte';
  import Exporter from './Exporter.svelte';

  let { formulaireOuvert = $bindable(false) } = $props();
  const d = $derived(magasin.donnees!);
  const jour = $derived(magasin.aujourdhui);
  const personnes = $derived(new Map(d.personnes.filter(p => !p.archivee).map(p => [p.id, p])));
  const personne = (e: EcheanceSuivie) => personnes.get(e.personneId ?? '');
  let selection = $state<string | null>(null);
  const choisie = $derived(selection ? d.echeances.find(e => e.id === selection) : undefined);
  let origine: HTMLElement | null;
  let semaine = $state<string | null>(null);
  let filtres = $state(['', '', '']);
  let historique = $state(false);
  let exporter = $state(false);
  let developpe = $state(false);
  let session = $state.raw<string[]>([]);
  const toutes = $derived(d.echeances.filter(e => !e.personneId || personnes.has(e.personneId))
    .sort((a, b) => a.date.localeCompare(b.date)));
  const champs = [
    { titre: 'Type', valeur: (e: EcheanceSuivie) => e.libelle },
    { titre: 'Service', valeur: (e: EcheanceSuivie) => personne(e)?.service },
    { titre: 'Responsable', valeur: (e: EcheanceSuivie) => personne(e)?.responsable },
  ];
  const options = $derived(champs.map(champ => [...new Set(toutes.map(champ.valeur).filter(Boolean))].sort()));
  const criteres = $derived(filtres.map((v, i) => options[i]!.length >= 2 && options[i]!.includes(v) ? v : ''));
  const filtrees = $derived(toutes.filter(e => champs.every((champ, i) => !criteres[i] || champ.valeur(e) === criteres[i])));
  const actives = $derived(filtrees.filter(e => !traitee(e)));
  const finSemaine = $derived(semaine && semaine !== 'retard' ? ajouterJours(semaine, 7) : null);
  const visibles = $derived(filtrees.filter(e => !semaine || (semaine === 'retard' ? e.date < jour
    : e.date >= jour && e.date >= semaine && e.date < finSemaine!)));
  const bilan = $derived.by(() => {
    const sept = ajouterJours(jour, 7), trente = ajouterJours(jour, 30);
    const essais: EcheanceSuivie[] = [];
    const groupes = ['En retard', 'Dans les 7 jours', 'Dans les 30 jours', 'À préparer', 'Plus tard']
      .map(titre => ({ titre, lignes: [] as EcheanceSuivie[], nombre: 0 }));
    let anciennes = 0;
    for (const e of visibles) {
      if (traitee(e) && !session.includes(e.id)) {
        anciennes++;
        if (!historique) continue;
      }
      if (!traitee(e) && e.decisionAvant && e.decisionAvant <= trente) {
        essais.push(e);
        continue;
      }
      const groupe = groupes[e.date < jour ? 0 : e.date <= sept ? 1 : e.date <= trente ? 2 : !traitee(e) && aPreparer(d, e, jour) ? 3 : 4]!;
      groupe.lignes.push(e);
      if (!traitee(e)) groupe.nombre++;
    }
    essais.sort((a, b) => a.decisionAvant!.localeCompare(b.decisionAvant!));
    const phrase = phraseDuJour(essais.length, groupes[0]!.nombre, groupes[1]!.nombre);
    return { essais, groupes, anciennes, phrase: phrase.split(', ') };
  });

  // Ce que l'écran montre, essais compris : c'est ce qui s'exporte et s'imprime.
  const affichees = $derived([...bilan.essais, ...bilan.groupes.flatMap(g => g.lignes)].sort((a, b) => a.date.localeCompare(b.date)));
  async function imprimer() {
    const avant = developpe;
    developpe = true;
    await tick();
    window.print();
    developpe = avant;
  }

  function ouvrir(id: string | null) {
    origine = document.activeElement as HTMLElement;
    selection = id;
    formulaireOuvert = true;
  }

  async function fermer() {
    formulaireOuvert = false;
    await tick();
    if (origine?.isConnected) origine.focus();
    else retrouver(selection);
  }

  function retrouver(id: string | null) {
    const bouton = id && document.querySelector<HTMLElement>('[data-id="' + CSS.escape(id) + '"]');
    (bouton || document.querySelector<HTMLElement>('.tete h1'))?.focus();
  }

  function retenir(id: string) {
    session = [id, ...session.filter(v => v !== id)];
  }

  async function faire(e: EcheanceSuivie) {
    const p = personne(e);
    await magasin.appliquer((d, c) => marquerFaite(d, e.id, c.aujourdhui, c),
      (p ? nom(p) : e.libelle) + ' : marquée comme faite');
    if (magasin.donnees?.echeances.find(v => v.id === e.id)?.statut === 'fait') {
      retenir(e.id);
      await tick();
      if (document.activeElement === document.body) retrouver(e.id);
    }
  }
</script>

<div class="tete">
  <div>
    <h1 tabindex="-1">{#each bilan.phrase as partie, i}{i ? ', ' : ''}<span class={partie.endsWith('en retard') ? 'retard-txt' : ''}>{partie}</span>{/each}</h1>
    <p>{jourEtDate(jour)}</p>
  </div>
  <div class="actions">
    {#if toutes.length}<button class="bouton leger" onclick={() => exporter = formulaireOuvert = true}>Exporter</button>{/if}
    <button class="bouton" disabled={magasin.mode !== 'ecriture'} onclick={() => ouvrir(null)}>Ajouter une échéance</button>
  </div>
</div>

{#if bilan.essais.length}
  <section class="essais" aria-labelledby="titre-essais">
    <h2 id="titre-essais">Périodes d'essai à décider</h2>
    <p>Sans décision à temps, le contrat se poursuit.</p>
    <ul>
      {#each bilan.essais as e (e.id)}
        {const p = $derived(personne(e)!)}
        {const limite = $derived(e.decisionAvant!)}
        {const jours = $derived(ecartJours(jour, limite))}
        <li>
          <div class={['limite', jours < 0 ? 'passe' : jours <= 7 ? 'urgent' : '']}>
            {#if e.date < jour}
              <strong>Essai terminé</strong><br><span>depuis le {dateFr(e.date)}</span>
            {:else if jours < 0}
              <strong>Délai dépassé</strong><br><span>il fallait décider d'ici le {dateFr(limite)}</span>
            {:else}
              <strong>Décidez d'ici le {dateFr(limite)}</strong><span>{delaiEnMots(jours)}</span>
            {/if}
          </div>
          <button class="quoi" data-id={e.id} onclick={() => ouvrir(e.id)}>
            <strong>{nom(p)}</strong><span>{p.contrat}{p.service ? ', ' + p.service : ''}{#if e.date >= jour}. Fin de l'essai le {dateFr(e.date)}{/if}</span>
          </button>
          <button class="bouton" disabled={magasin.mode !== 'ecriture'} onclick={() => ouvrir(e.id)}>Décider</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if toutes.length}
  <Frise echeances={actives} bind:semaine />
  {#if options.some(liste => liste.length >= 2) || semaine || filtres.some(Boolean)}
    <div class="filtres">
      {#each champs as champ, i}
        {#if options[i]!.length >= 2}
          <select aria-label={champ.titre} bind:value={filtres[i]}>
            <option value="">{champ.titre}</option>
            {#each options[i]! as valeur}<option value={valeur}>{valeur}</option>{/each}
          </select>
        {/if}
      {/each}
      {#if semaine || filtres.some(Boolean)}
        <button class="bouton leger" onclick={() => { semaine = null; filtres = ['', '', '']; }}>Voir toutes les échéances</button>
      {/if}
    </div>
  {/if}
{/if}

{#each bilan.groupes as groupe, i}
  {#if groupe.lignes.length}
    {const repliable = $derived(i === 4 && groupe.lignes.length > 50)}
    <section class="groupe">
      <h2>
        {#if repliable}
          <button aria-expanded={developpe} onclick={() => developpe = !developpe}>{developpe ? '▾' : '▸'} {groupe.titre}</button>
        {:else}{groupe.titre}{/if}
        <span>{groupe.nombre}</span>
      </h2>
      {#if !repliable || developpe}
        <ul class="lignes">
          {#each groupe.lignes as e (e.id)}
            <Ligne {e} personne={personne(e)} ouvrir={() => ouvrir(e.id)} faire={() => faire(e)} neuf={session[0] === e.id} />
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
{/each}
{#if !bilan.essais.length && !bilan.groupes.some(g => g.lignes.length)}
  <div class="vide">
    {#if semaine}<h2>Rien cette semaine-là</h2>Choisissez une autre semaine sur la frise.
    {:else if filtres.some(Boolean)}Aucune échéance ne correspond à ces filtres.
    {:else if toutes.length}Aucune échéance à traiter.
    {:else}<h2>Aucune échéance pour l'instant.</h2>Ajoutez une personne : ses échéances se calculent toutes seules.{/if}
  </div>
{/if}
{#if bilan.anciennes}
  <button class="lien" aria-expanded={historique} onclick={() => historique = !historique}>
    {historique ? 'Masquer' : 'Voir'} les échéances traitées
  </button>
{/if}

{#if exporter}
  <Exporter echeances={affichees} filtre={!!semaine || criteres.some(Boolean)} {imprimer} fermer={() => exporter = formulaireOuvert = false} />
{:else if formulaireOuvert}
  <Volet e={choisie} p={choisie && personne(choisie)} {fermer} {retenir} />
{/if}
