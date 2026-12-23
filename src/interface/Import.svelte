<script lang="ts">
  import { onMount } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { champs, deviner, importer, LIMITE, modeleImport, preparer, type Choix, type Ligne } from '../donnees/import';
  import { decoder, ecrireCsv, lireTableau } from '../donnees/tableur';
  import { telecharger } from './fichiers';

  let { fermer }: { fermer: () => void } = $props();
  const ETATS = { nouvelle: 'Nouvelle', modifiee: 'Mise à jour', identique: 'Déjà à jour', 'a-confirmer': 'À confirmer', erreur: 'À corriger' };
  let dialogue: HTMLDialogElement;
  let fichier = $state<HTMLInputElement>()!;
  let texte = $state(''), erreur = $state(''), attente = $state(false);
  let tableau = $state.raw<string[][] | null>(null);
  let colonnes = $state<string[]>([]);
  let choix = $state<Record<number, Choix>>({});
  const d = $derived(magasin.donnees!);
  const liste = $derived(champs(d));
  const manquants = $derived(liste.filter(c => c.requis && !colonnes.includes(c.id)));
  const lignes = $derived<Ligne[]>(tableau && !manquants.length ? preparer(d, tableau, colonnes, magasin.aujourdhui) : []);
  const compte = $derived(Object.fromEntries(Object.keys(ETATS).map(e => [e, lignes.filter(l => l.etat === e).length])) as Record<Ligne['etat'], number>);
  const retenues = $derived(compte.nouvelle + compte.modifiee + lignes.filter(l => l.etat === 'a-confirmer' && (choix[l.numero] ?? 'ignorer') !== 'ignorer').length);
  const ordre = ['erreur', 'a-confirmer', 'modifiee', 'nouvelle', 'identique'];
  const triees = $derived(lignes.toSorted((a, b) => ordre.indexOf(a.etat) - ordre.indexOf(b.etat) || a.numero - b.numero));
  onMount(() => dialogue.showModal());

  function analyser(contenu: string) {
    erreur = '';
    const lu = lireTableau(contenu);
    if (lu.length < 2) { erreur = 'Il faut une ligne de titres, puis au moins une personne.'; return; }
    if (lu.length > LIMITE + 1) { erreur = 'Importez au plus ' + LIMITE + ' lignes à la fois.'; return; }
    const largeur = Math.max(...lu.map(l => l.length));
    lu[0] = Array.from({ length: largeur }, (_, i) => lu[0]![i] ?? '');
    colonnes = deviner(lu[0], liste);
    choix = {};
    tableau = lu;
    dialogue.scrollTop = 0;
  }

  async function ouvrir() {
    const f = fichier.files?.[0];
    fichier.value = '';
    if (!f) return;
    try { analyser(decoder(await f.arrayBuffer())); } catch (e) { erreur = e instanceof Error ? e.message : 'Fichier illisible.'; }
  }

  function associer(i: number, champ: string) {
    // Un champ ne vient que d'une seule colonne.
    colonnes = colonnes.map((c, k) => k === i ? champ : c === champ && champ ? '' : c);
    choix = {};
  }

  async function valider() {
    const aImporter = lignes, decisions = $state.snapshot(choix), avant = magasin.donnees;
    attente = true;
    await magasin.garderSecurite();
    await magasin.appliquer((s, c) => importer(s, aImporter, decisions, c), suite => {
      const n = suite.echeances.length - avant!.echeances.length;
      return retenues + (retenues > 1 ? ' personnes importées' : ' personne importée') + (n > 0 ? ', ' + n + (n > 1 ? ' échéances créées.' : ' échéance créée.') : '.');
    });
    attente = false;
    if (avant === magasin.donnees) erreur = magasin.message;
    else dialogue.close();
  }
</script>

<dialog class="volet importer" bind:this={dialogue} aria-labelledby="titre-import" onclose={fermer}>
  <header><h2 id="titre-import">Importer des personnes</h2><button class="fermer" disabled={attente} onclick={() => dialogue.close()}>Fermer</button></header>
  {#if !tableau}
    <p>Dans Excel, sélectionnez votre tableau avec sa ligne de titres, copiez-le, puis collez-le ici.</p>
    <label class="collage"><strong>Votre tableau</strong>
      <textarea rows="9" placeholder="Nom	Prénom	Date d'entrée	Contrat" bind:value={texte}></textarea></label>
    <p class="source">Colonnes nécessaires : nom, prénom, date d'entrée et contrat. Les autres sont facultatives. N'importez aucune information de santé.</p>
    {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
    <div class="actions">
      <button class="bouton" disabled={!texte.trim()} onclick={() => analyser(texte)}>Continuer</button>
      <button class="bouton leger" onclick={() => fichier.click()}>Ouvrir un fichier CSV</button>
      <button class="bouton leger" onclick={() => telecharger(ecrireCsv(modeleImport(d)), 'Modèle import DueDate RH.csv', 'text/csv;charset=utf-8')}>Télécharger un modèle</button>
      <input hidden bind:this={fichier} type="file" accept=".csv,.txt,.xlsx,.xls,text/csv" onchange={ouvrir} />
    </div>
  {:else}
    <h3>1. Vérifiez les colonnes</h3>
    <div class="colonnes">
      {#each tableau[0]! as titre, i}
        <label><span>{titre || 'Colonne ' + (i + 1)}<small>{tableau.slice(1).find(l => l[i])?.[i] ?? 'vide'}</small></span>
          <select value={colonnes[i]} onchange={e => associer(i, e.currentTarget.value)}>
            <option value="">Ne pas importer</option>
            {#each liste as c}<option value={c.id}>{c.titre}</option>{/each}
          </select></label>
      {/each}
    </div>
    {#if manquants.length}
      <p class="erreur" role="alert">Indiquez la colonne qui contient : {manquants.map(c => c.titre.toLowerCase()).join(', ')}.</p>
    {:else}
      <h3>2. Vérifiez les personnes</h3>
      <p class="bilan" role="status">
        {#each Object.entries(ETATS) as [etat, titre]}{#if compte[etat as Ligne['etat']]}<span class={['etiq', etat]}>{titre} : {compte[etat as Ligne['etat']]}</span>{/if}{/each}
      </p>
      <ul class="apercu">
        {#each triees.slice(0, 200) as l (l.numero)}
          <li>
            <span class="nb">Ligne {l.numero}</span>
            <div><strong>{l.nom}</strong>
              {#each l.erreurs as m}<small class="erreur">{m}</small>{/each}
              {#each l.remarques as m}<small>{m}</small>{/each}
              {#if l.etat === 'a-confirmer'}
                <select aria-label={'Que faire de ' + l.nom} value={choix[l.numero] ?? 'ignorer'} onchange={e => choix[l.numero] = e.currentTarget.value as Choix}>
                  <option value="ignorer">Ne pas importer</option><option value="mettre-a-jour">C'est la même personne : mettre à jour</option><option value="ajouter">C'est une autre personne : ajouter</option>
                </select>
              {/if}
            </div>
            <span class={['etiq', l.etat]}>{ETATS[l.etat]}</span>
          </li>
        {/each}
      </ul>
      {#if triees.length > 200}<p class="source">Les {triees.length - 200} lignes suivantes ne sont pas affichées. Celles à corriger sont toujours en tête.</p>{/if}
    {/if}
    {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
    <div class="pied">
      {#if compte.erreur}<p class="source">Les lignes à corriger ne seront pas importées. Vous pourrez les reprendre ensuite, sans doublon.</p>{/if}
      <div class="actions">
        <button class="bouton" disabled={!retenues || attente || magasin.mode !== 'ecriture'} onclick={valider}>{retenues > 1 ? 'Importer ' + retenues + ' personnes' : retenues ? 'Importer 1 personne' : 'Rien à importer'}</button>
        <button class="bouton leger" disabled={attente} onclick={() => tableau = null}>Revenir au tableau</button>
      </div>
    </div>
  {/if}
</dialog>
