<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { ajouterPersonne, archiverPersonne, calendrier, fiche as ficheMoteur, traitee, modifierPersonne, supprimerPersonne, verifierPersonne,
    type SaisiePersonne } from '../donnees/actions';
  import { typesActifs, valeurValide, type Personne } from '../donnees/modele';
  import { ajouterAnnees } from '../moteur/dates';
  import { calculerEcheance } from '../moteur/regles';
  import { premiereOccurrence } from '../moteur/suivi';
  import { court, nom } from './textes';
  import RetourAbsence from './RetourAbsence.svelte';

  let { personne, fermer }: { personne?: Personne; fermer: () => void } = $props();
  const p = untrack(() => personne);
  const nombre = $derived(magasin.donnees!.echeances.filter(e => e.personneId === p?.id).length);
  let dialogue: HTMLDialogElement;
  let attente = $state(false);
  let suppression = $state(false);
  let retour = $state(false);
  let details = $state(false);
  let erreur = $state('');
  let erreurs = $state<ReturnType<typeof verifierPersonne>>({});
  let s = $state<SaisiePersonne & Pick<Personne, 'rubriques' | 'dernieres'>>(p ? { ...p, rubriques: { ...p.rubriques }, dernieres: { ...p.dernieres } }
    : { nom: '', prenom: '', dateEntree: '', contrat: 'CDI', rubriques: {}, dernieres: {} });
  const d = $derived(magasin.donnees!);
  const rubriques = $derived(d.rubriques.filter(r => !r.masquee || p?.rubriques[r.id]));
  const enPoste = $derived(!!s.dateEntree && s.dateEntree <= ajouterAnnees(magasin.aujourdhui, -1));
  // Règles relancées après chaque réalisation, tant que l'outil n'en a encore vu aucune.
  const reprises = $derived.by(() => {
    if (!s.dateEntree || s.dateEntree > magasin.aujourdhui) return [];
    try {
      const cal = calendrier(d), brouillon: Personne = { ...$state.snapshot(s), id: '', archivee: false };
      brouillon.rubriques = nettoyer(brouillon.rubriques);
      const saisie = ficheMoteur(d, brouillon);
      return typesActifs(d).filter(t => t.repetition.type === 'apres-realisation' && calculerEcheance(t, saisie, cal)
        && !d.echeances.some(e => e.personneId === p?.id && e.regleId === t.id && traitee(e)))
        .map(t => ({ t, suite: s.dernieres[t.id] ? premiereOccurrence(t, saisie, cal, magasin.aujourdhui, s.dernieres[t.id]) : null }));
    } catch { return []; }
  });
  const nettoyer = (v: Record<string, string>) => Object.fromEntries(Object.entries(v).map(([id, x]) => [id, String(x ?? '').trim()]).filter(([, x]) => x));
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
    fiche.dernieres = nettoyer(fiche.dernieres);
    fiche.rubriques = nettoyer(fiche.rubriques);
    for (const r of d.rubriques) if (r.type === 'nombre' && fiche.rubriques[r.id]) fiche.rubriques[r.id] = fiche.rubriques[r.id]!.replace(',', '.');
    if (fiche.contrat !== 'CDD') delete fiche.dateFinContrat;
    if (!fiche.categorie) delete fiche.categorie;
    if (choix === 'habituel' || fiche.contrat === 'Autre') delete fiche.essaiContrat;
    else fiche.essaiContrat = { valeur: choix === 'aucun' ? 0 : duree ?? -1, unite };
    erreurs = verifierPersonne(fiche);
    if (choix === 'court' && fiche.contrat !== 'Autre' && !duree) erreurs.essaiContrat = 'Indiquez une durée supérieure à zéro.';
    const invalide = d.rubriques.find(r => fiche.rubriques[r.id] && !valeurValide(r, fiche.rubriques[r.id]));
    if (invalide) erreurs.rubriques = 'Vérifiez la rubrique « ' + invalide.nom + ' ».';
    if (Object.keys(erreurs).length) {
      if (erreurs.dateNaissance || erreurs.suspension || erreurs.essaiContrat || erreurs.rubriques) details = true;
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
  {:else if p && retour}
    <h3>Retour après une absence</h3>
    <RetourAbsence {p} fermer={() => dialogue.close()} annuler={() => retour = false} />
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
          {#each rubriques as r (r.id)}
            <label>{r.nom}
              {#if r.type === 'date'}<input type="date" bind:value={s.rubriques[r.id]} />
              {:else if r.type === 'oui-non' || r.type === 'liste'}
                <select value={s.rubriques[r.id] ?? ''} onchange={e => s.rubriques[r.id] = e.currentTarget.value}>
                  <option value="">Non renseigné</option>
                  {#each r.type === 'liste' ? r.choix ?? [] : ['oui', 'non'] as choix}<option value={choix}>{r.type === 'liste' ? choix : choix === 'oui' ? 'Oui' : 'Non'}</option>{/each}
                </select>
              {:else}<input inputmode={r.type === 'nombre' ? 'decimal' : 'text'} bind:value={s.rubriques[r.id]} />{/if}
            </label>
          {/each}
          {@render probleme('rubriques')}
        </details>
        {#if reprises.length && (enPoste || Object.values(s.dernieres).some(Boolean))}
          <section class="dernieres">
            <h3>Dernières dates connues</h3>
            <p class="source">Cette personne est là depuis plus d'un an. Indiquez ce que vous savez : la suite se calcule à partir de là. Laissez vide si vous ne savez pas.</p>
            <div class="connues">
              {#each reprises as { t, suite } (t.id)}
                <label><span>{t.libelle}{#if suite}<small>Prochaine échéance : {court(suite)} {suite.slice(0, 4)}{suite < magasin.aujourdhui ? ', en retard' : ''}</small>{/if}</span>
                  <input type="date" min={s.dateEntree} max={magasin.aujourdhui} bind:value={s.dernieres[t.id]} /></label>
              {/each}
            </div>
            {@render probleme('dernieres')}
          </section>
        {/if}
        <div class="actions">
          <button class="bouton">Enregistrer</button>
          <button type="button" class="bouton leger" onclick={() => dialogue.close()}>Annuler</button>
        </div>
        {#if p}
          <div class="actions">
            <button type="button" class="lien" onclick={() => retour = true}>Retour après une absence</button>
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
