<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { calendrier, fiche, mesurerEffet } from '../donnees/actions';
  import { CATALOGUE } from '../donnees/catalogue';
  import { nouveauteDisponible, type Donnees, type TypeEcheance } from '../donnees/modele';
  import { departs, enregistrerRubriques, enregistrerType, estFournie, retablirType, supprimerType, verifierType } from '../donnees/reglages';
  import { ajouterAnnees } from '../moteur/dates';
  import { calculerEcheance, type Decalage, type Repetition } from '../moteur/regles';
  import { chiffres, court, dureeEnMots, effetEnMots, nom, phraseRegle } from './textes';

  let { type, fermer, versEntreprise }: { type?: TypeEcheance; fermer: () => void; versEntreprise: () => void } = $props();
  const NOUVELLE = 'nouvelle-date';
  const CONTRATS = ['CDI', 'CDD', 'Autre'];
  const depart0: TypeEcheance = { id: crypto.randomUUID(), groupe: 'Mes règles', libelle: '', conditions: [], repetition: { type: 'aucune' },
    alertes: [30], actions: [], calcul: { type: 'decalage', depart: 'dateEntree', decalage: { valeur: 3, unite: 'mois' }, sens: 'apres' } };
  let modele = $state.raw<TypeEcheance>(untrack(() => type ?? depart0));
  let dialogue: HTMLDialogElement;
  let libelle = $state(''), valeur = $state<number | null>(0), unite = $state<Decalage['unite']>('mois'), sens = $state<'avant' | 'apres'>('apres');
  let depart = $state(''), nomDate = $state(''), rythme = $state<Repetition['type']>('aucune'), intervalle = $state<number | null>(1);
  let uniteIntervalle = $state<Decalage['unite']>('annees'), contrats = $state<string[]>([]), alertes = $state<number[]>([]);
  let actions = $state<string[]>([]);
  let erreurs = $state<Record<string, string>>({}), erreur = $state(''), attente = $state(false), suppression = $state(false);

  function remplir(t: TypeEcheance) {
    modele = t;
    libelle = t.libelle;
    if ('decalage' in t.calcul) ({ valeur, unite } = t.calcul.decalage);
    if (t.calcul.type === 'decalage') ({ depart, sens } = t.calcul);
    rythme = t.repetition.type;
    if (t.repetition.type !== 'aucune') ({ valeur: intervalle, unite: uniteIntervalle } = t.repetition.intervalle);
    contrats = [...(t.conditions.find(x => x.champ === 'contrat')?.valeurs ?? CONTRATS)];
    alertes = [...t.alertes];
    actions = [...t.actions];
    erreurs = {};
    erreur = '';
  }
  untrack(() => remplir(modele));
  onMount(() => {
    dialogue.showModal();
    if (!type) dialogue.querySelector('input')?.focus();
  });

  const d = $derived(magasin.donnees!);
  const lecture = $derived(magasin.mode !== 'ecriture');
  const existe = $derived(!!type && modele.id === type.id);
  const fournie = $derived(estFournie(modele.id));
  const adaptee = $derived(existe && fournie && !!d.types[modele.id]);
  const nouveaute = $derived(existe && nouveauteDisponible(d, modele.id));
  const simple = $derived(modele.calcul.type === 'decalage');
  const choixAlertes = $derived([...new Set([90, 60, 30, 15, 7, ...modele.alertes])].sort((a, b) => b - a));
  const brouillon = $derived.by((): TypeEcheance => {
    const decalage = { valeur: valeur ?? -1, unite };
    const { calcul } = modele;
    const autres = modele.conditions.filter(x => x.champ !== 'contrat');
    return { ...modele, libelle,
      calcul: calcul.type === 'decalage' ? { type: 'decalage', depart, decalage, sens } : calcul.type === 'apres-autre' ? { ...calcul, decalage } : calcul,
      repetition: rythme === 'aucune' ? { type: 'aucune' } : { type: rythme, intervalle: { valeur: intervalle ?? 0, unite: uniteIntervalle } },
      conditions: contrats.length === CONTRATS.length ? autres : [{ champ: 'contrat', valeurs: CONTRATS.filter(c => contrats.includes(c)) }, ...autres],
      alertes: alertes.toSorted((a, b) => b - a), actions: $state.snapshot(actions).map(a => a.trim()) };
  });

  const exemple = $derived.by(() => {
    if (!simple || valeur === null || depart === NOUVELLE) return null;
    try {
      const cal = calendrier(d), nomDepart = departs(d).find(([id]) => id === depart)?.[1] ?? '';
      for (const p of d.personnes) {
        const saisie = fiche(d, p), date = !p.archivee && calculerEcheance(brouillon, saisie, cal);
        if (date) return { qui: nom(p), nomDepart, debut: saisie[depart]!, date };
      }
      const debut = depart === 'dateNaissance' ? ajouterAnnees(magasin.aujourdhui, -40) : magasin.aujourdhui;
      const date = calculerEcheance({ ...brouillon, conditions: [] }, { [depart]: debut }, cal);
      return date && { qui: 'une personne fictive', nomDepart, debut, date };
    } catch { return null; }
  });

  function appliquerA(suivi: Donnees, c: Parameters<typeof enregistrerType>[2]): Donnees {
    let t = brouillon, base = suivi;
    if (t.calcul.type === 'decalage' && t.calcul.depart === NOUVELLE) {
      if (!nomDate.trim()) throw new Error('Donnez un nom à cette nouvelle date.');
      const id = crypto.randomUUID();
      base = enregistrerRubriques(suivi, [...suivi.rubriques, { id, nom: nomDate.trim(), type: 'date', masquee: false }], c);
      t = { ...t, calcul: { ...t.calcul, depart: id } };
    }
    return enregistrerType(base, t, c);
  }
  const change = $derived(!existe || JSON.stringify(brouillon) !== JSON.stringify(modele));
  const effet = $derived.by(() => {
    if (!change || d.desactives.includes(modele.id)) return '';
    try {
      let n = 0;
      return effetEnMots(mesurerEffet(d, appliquerA(d, { aujourdhui: magasin.aujourdhui, maintenant: '', nouvelId: () => 'essai' + ++n })));
    } catch { return ''; }
  });
  const ouvertes = $derived(d.echeances.filter(e => e.regleId === modele.id && e.statut === 'a-faire' && !e.ajusteeManuellement).length);

  async function agir(action: Parameters<typeof magasin.appliquer>[0], annonce: string) {
    if (lecture || attente) return;
    attente = true;
    const avant = magasin.donnees;
    await magasin.appliquer(action, annonce);
    attente = false;
    if (avant === magasin.donnees) erreur = magasin.message;
    else dialogue.close();
  }

  function enregistrer(event: SubmitEvent) {
    event.preventDefault();
    erreur = '';
    erreurs = verifierType(brouillon, d);
    if (depart === NOUVELLE) {
      delete erreurs.calcul;
      if (!nomDate.trim()) erreurs.calcul = 'Donnez un nom à cette nouvelle date.';
    }
    if (rythme !== 'aucune' && !(Number.isInteger(intervalle) && intervalle! > 0)) erreurs.calcul = 'Indiquez un intervalle entier, supérieur à zéro.';
    if (!Object.keys(erreurs).length) agir(appliquerA, 'Règle enregistrée.');
  }

  function dupliquer() {
    const { versionModele: _, source: _s, verifieeLe: _v, ...reste } = brouillon;
    remplir({ ...reste, id: crypto.randomUUID(), groupe: 'Mes règles', libelle: libelle + ' (copie)' });
    dialogue.scrollTop = 0;
  }
</script>

<dialog class="volet large" bind:this={dialogue} aria-labelledby="titre-regle" onclose={fermer}
  onpointerdown={e => { if (e.target === dialogue && !attente && e.clientX < dialogue.getBoundingClientRect().left) dialogue.close(); }}>
  <header>
    <h2 id="titre-regle">{existe ? modele.libelle : 'Créer une règle'}</h2>
    <button class="fermer" onclick={() => dialogue.close()}>Fermer</button>
  </header>
  {#if nouveaute}
    {const origine = CATALOGUE.find(t => t.id === modele.id)!}
    <div class="effet">
      <strong>La règle d'origine a changé.</strong> Vous aviez adapté la vôtre, elle n'a pas été touchée.
      <p>La vôtre : {phraseRegle(modele, d)}.<br>La nouvelle : {phraseRegle(origine, d)}.</p>
      <div class="actions">
        <button class="bouton leger" disabled={lecture} onclick={() => agir((s, c) => enregistrerType(s, modele, c), 'Votre règle est conservée.')}>Garder la mienne</button>
        <button class="bouton leger" disabled={lecture} onclick={() => agir((s, c) => retablirType(s, modele.id, c), 'Nouvelle règle appliquée.')}>Prendre la nouvelle</button>
      </div>
    </div>
  {/if}
  {#if suppression}
    <h3>Supprimer cette règle ?</h3>
    <p>{ouvertes ? ouvertes + (ouvertes > 1 ? ' échéances à faire seront retirées.' : ' échéance à faire sera retirée.') : 'Aucune échéance à faire ne sera retirée.'}
      Les échéances déjà traitées restent dans votre suivi.</p>
    <div class="actions">
      <button class="bouton" disabled={lecture || attente} onclick={() => agir((s, c) => supprimerType(s, modele.id, c), 'Règle supprimée.')}>Confirmer la suppression</button>
      <button class="bouton leger" onclick={() => suppression = false}>Annuler</button>
    </div>
  {:else}
    <form onsubmit={enregistrer} novalidate>
      <fieldset disabled={lecture || attente}>
        {#if !modele.prioritaire}
          <label class="nom-regle"><strong>Nom de la règle</strong><input placeholder="Ex. : Renouvellement du permis" bind:value={libelle} /></label>
          {#if erreurs.libelle}<small class="erreur" role="alert">{erreurs.libelle}</small>{/if}
        {/if}
        {#if 'decalage' in modele.calcul}
          <div class="phrase">
            Prévoir l'échéance
            <input type="number" min="0" max="999" aria-label="Nombre" bind:value={valeur} />
            <select aria-label="Unité" bind:value={unite}>
              <option value="jours">jours</option><option value="ouvrables">jours ouvrables</option><option value="mois">mois</option><option value="annees">ans</option>
            </select>
            {#if simple}
              <select aria-label="Avant ou après" bind:value={sens}><option value="apres">après</option><option value="avant">avant</option></select>
              <select aria-label="Date de départ" bind:value={depart}>
                {#each departs(d) as [id, titre]}<option value={id}>{titre}</option>{/each}
                <option value={NOUVELLE}>une autre date…</option>
              </select>
              {#if depart === NOUVELLE}
                nommée <input aria-label="Nom de la nouvelle date" placeholder="Fin du permis" bind:value={nomDate} />
              {/if}
              , puis
              <select aria-label="Répétition" bind:value={rythme}>
                <option value="aucune">ne pas la répéter</option>
                <option value="apres-realisation">la répéter après chaque réalisation, au bout de</option>
                <option value="fixe">la répéter à date fixe, tous les</option>
              </select>
              {#if rythme !== 'aucune'}
                <input type="number" min="1" max="999" aria-label="Intervalle" bind:value={intervalle} />
                <select aria-label="Unité de l’intervalle" bind:value={uniteIntervalle}><option value="jours">jours</option><option value="mois">mois</option><option value="annees">ans</option></select>
              {/if}.
            {:else if modele.calcul.type === 'apres-autre'}
              {const liee = $derived(modele.calcul.type === 'apres-autre' ? modele.calcul.regleId : '')}
              après « {CATALOGUE.find(t => t.id === liee)?.libelle ?? d.types[liee]?.libelle} ».
            {/if}
          </div>
          {#if erreurs.calcul}<small class="erreur" role="alert">{erreurs.calcul}</small>{/if}
          {#if depart === NOUVELLE}<p class="source">Cette date s'ajoutera à la fiche de chaque personne. Il suffira de la remplir pour créer l'échéance.</p>{/if}
          {#if exemple}
            <div class="exemple" aria-live="polite">
              <span>Exemple pour {exemple.qui}. {exemple.nomDepart.charAt(0).toUpperCase() + exemple.nomDepart.slice(1)} : {chiffres(exemple.debut)}</span>
              <strong>{court(exemple.date)} {exemple.date.slice(0, 4)}</strong>
              {#if rythme !== 'aucune' && intervalle}<span>puis tous les {dureeEnMots({ valeur: intervalle, unite: uniteIntervalle })}</span>{/if}
            </div>
          {/if}
        {:else}
          <p>{phraseRegle(modele, d)}.
            {#if modele.prioritaire}Les durées se règlent dans <button type="button" class="lien" onclick={() => { dialogue.close(); versEntreprise(); }}>Mon entreprise</button>.{/if}</p>
        {/if}
        {#if !modele.prioritaire}
          <h3 id="pour-qui">Pour qui ?</h3>
          <div class="puces" role="group" aria-labelledby="pour-qui">
            {#each CONTRATS as contrat}<label><input type="checkbox" value={contrat} bind:group={contrats} />{contrat === 'Autre' ? 'Autres contrats' : contrat}</label>{/each}
          </div>
          {#if erreurs.contrat}<small class="erreur" role="alert">{erreurs.contrat}</small>{/if}
        {/if}
        <h3 id="prevenir">Me prévenir</h3>
        <div class="puces" role="group" aria-labelledby="prevenir">
          {#each choixAlertes as jours}<label><input type="checkbox" value={jours} bind:group={alertes} />{jours} jours avant</label>{/each}
        </div>
        <h3>À faire</h3>
        <div class="taches">
          {#each actions as _, i}
            <div><input aria-label={'Action ' + (i + 1)} bind:value={actions[i]} /><button type="button" class="fermer" onclick={() => actions.splice(i, 1)}>Retirer</button></div>
          {/each}
          <span><button type="button" class="lien" onclick={() => actions.push('')}>Ajouter une action</button></span>
        </div>
        {#if erreurs.actions}<small class="erreur" role="alert">{erreurs.actions}</small>{/if}
        {#if modele.source}
          <h3>Source</h3>
          <p class="source">{modele.source}. {#if modele.verifieeLe}Vérifiée le {chiffres(modele.verifieeLe)}.{/if} Votre convention collective peut prévoir autre chose.</p>
        {/if}
        <div class="pied">
          {#if effet}<div class="effet" role="status"><strong>{effet}.</strong> Celles déjà traitées et les dates que vous avez modifiées ne bougeront pas.</div>{/if}
          {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
          <div class="actions">
            <button class="bouton" disabled={!change}>Enregistrer la règle</button>
            {#if adaptee}<button type="button" class="bouton leger" onclick={() => agir((s, c) => retablirType(s, modele.id, c), 'Règle d’origine rétablie.')}>Revenir à la règle d'origine</button>{/if}
            {#if existe && simple}<button type="button" class="bouton leger" onclick={dupliquer}>Dupliquer</button>{/if}
            {#if existe && !fournie}<button type="button" class="bouton leger" onclick={() => suppression = true}>Supprimer</button>{/if}
          </div>
        </div>
      </fieldset>
    </form>
  {/if}
</dialog>
