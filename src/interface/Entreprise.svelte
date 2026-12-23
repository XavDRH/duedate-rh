<script lang="ts">
  import { untrack } from 'svelte';
  import { magasin } from '../application/magasin.svelte';
  import { modifierEntreprise } from '../donnees/actions';
  import { CONVENTIONS } from '../donnees/conventions';
  import type { Entreprise } from '../donnees/modele';

  let { premier, terminer, modifie = $bindable(false) }: {
    premier: boolean; terminer: () => void; modifie: boolean;
  } = $props();
  const categories = [
    ['ouvrier-employe', 'Ouvriers et employés', 2],
    ['technicien-maitrise', 'Techniciens et agents de maîtrise', 3],
    ['cadre', 'Cadres', 4],
  ] as const;
  const initial = untrack(() => magasin.donnees!.entreprise);
  let numero = $state(initial.idcc ?? '');
  let convention = $state(initial.convention ?? '');
  let recherche = $state('');
  const trouvee = $derived(CONVENTIONS.find(([id]) => numero && id === numero.padStart(4, '0')));
  const lecture = $derived(magasin.mode !== 'ecriture');
  let erreur = $state('');
  let attente = $state(false);
  let lignes = $state(categories.map(([id, titre, limite]) => {
    const regle = initial.essais[id];
    const ajout = regle?.renouvellement;
    return {
      id, titre, limite, valeur: regle?.duree?.valeur, unite: regle?.duree?.unite ?? 'mois',
      non: ajout === 'non', ajout: ajout && ajout !== 'non' ? ajout.valeur : undefined,
      uniteAjout: ajout && ajout !== 'non' ? ajout.unite : 'mois' as const,
    };
  }));

  function chercher(texte: string) {
    const valeur = texte.trim().toLocaleLowerCase('fr');
    const choix = CONVENTIONS.find(([id, nom]) => id === valeur.padStart(4, '0') || nom.toLocaleLowerCase('fr') === valeur
      || (id + ' — ' + nom).toLocaleLowerCase('fr') === valeur);
    if (choix) [numero, convention] = choix;
  }

  async function enregistrer(event: SubmitEvent) {
    event.preventDefault();
    if (attente || lecture) return;
    const entreprise: Entreprise = { idcc: numero.trim(), convention: convention.trim(), essais: {} };
    for (const l of lignes) {
      if (l.valeur == null && !l.non && l.ajout == null) continue;
      const essai: NonNullable<Entreprise['essais']['cadre']> = {};
      if (l.valeur != null) essai.duree = { valeur: l.valeur, unite: l.unite };
      if (l.non) essai.renouvellement = 'non';
      else if (l.ajout != null) essai.renouvellement = { valeur: l.ajout, unite: l.uniteAjout };
      entreprise.essais[l.id] = essai;
    }
    const avant = magasin.donnees;
    attente = true;
    await magasin.appliquer((d, c) => modifierEntreprise(d, entreprise, c), 'Informations de l’entreprise enregistrées.');
    attente = false;
    if (avant === magasin.donnees) erreur = magasin.message;
    else {
      modifie = false;
      erreur = '';
      if (premier) terminer();
    }
  }
</script>

<div class="tete">
  <div><h1>Mon entreprise</h1><p>Ces informations sont facultatives. Vous pourrez les modifier à tout moment.</p></div>
  {#if premier}<button class="bouton leger" onclick={terminer}>Plus tard</button>{/if}
</div>
<form class="entreprise" onsubmit={enregistrer} oninput={() => modifie = true}>
  <fieldset class="carte" disabled={lecture || attente}>
    <h2>Convention collective</h2>
    <p>Le numéro figure en général sur le bulletin de paie.</p>
    <label for="recherche">Chercher par nom ou numéro IDCC</label>
    <input id="recherche" list="conventions" placeholder="Nom ou numéro" bind:value={recherche}
      oninput={event => chercher(event.currentTarget.value)} />
    <datalist id="conventions">
      {#each CONVENTIONS as [id, titre]}<option value={id + ' — ' + titre}></option>{/each}
    </datalist>
    <p>Si votre convention ne figure pas dans la liste, saisissez son numéro et son nom ci-dessous.</p>
    <div class="identite">
      <label>Numéro IDCC<input inputmode="numeric" bind:value={numero} /></label>
      <label>Nom de la convention<input bind:value={convention} /></label>
    </div>
    {#if trouvee}
      <a class="lien" href={'https://www.legifrance.gouv.fr/affichIDCC.do?idConvention=' + trouvee[2]}
        target="_blank" rel="noreferrer">Lire la convention sur Légifrance (nouvel onglet)</a>
    {/if}
  </fieldset>
  <fieldset class="carte" disabled={lecture || attente}>
    <h2>Périodes d’essai en CDI</h2>
    <p>Recopiez les durées de votre convention. Pour le renouvellement, indiquez uniquement la durée ajoutée. Laissez vide ce que vous ne connaissez pas.</p>
    <table class="durees">
      <thead><tr><th>Catégorie</th><th>Durée d’essai</th><th>Renouvellement</th></tr></thead>
      <tbody>
        {#each lignes as l}
          <tr>
            <th scope="row">{l.titre}<small>Loi : {l.limite} mois, {2 * l.limite} mois renouvellement compris</small></th>
            <td>
              <span class="mobile">Durée d’essai</span>
              <div class="mesure">
                <input type="number" min="0" aria-label={'Durée d’essai — ' + l.titre} bind:value={l.valeur} />
                <select aria-label={'Unité de l’essai — ' + l.titre} bind:value={l.unite}><option>mois</option><option>jours</option></select>
              </div>
              {#if l.valeur && l.valeur > (l.unite === 'mois' ? l.limite : { 2: 62, 3: 92, 4: 123 }[l.limite])}
                <small class="avertissement">Sans effet : la loi limite à {l.limite} mois</small>
              {/if}
            </td>
            <td>
              <span class="mobile">Renouvellement</span>
              <div class="mesure">
                <input type="number" min="1" disabled={l.non} aria-label={'Durée ajoutée — ' + l.titre} bind:value={l.ajout} />
                <select disabled={l.non} aria-label={'Unité du renouvellement — ' + l.titre} bind:value={l.uniteAjout}><option>mois</option><option>jours</option></select>
              </div>
              <label class="case"><input type="checkbox" bind:checked={l.non} /> Non prévu</label>
              {#if !l.non && l.ajout && l.uniteAjout === 'mois' && l.ajout + (l.unite === 'mois' ? Math.min(l.valeur ?? l.limite, l.limite) : 0) > 2 * l.limite}
                <small class="avertissement">Sans effet au-delà de {2 * l.limite} mois, renouvellement compris.</small>
              {/if}
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  </fieldset>
  {#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}
  <div class="actions">
    <button class="bouton" disabled={lecture || attente}>Enregistrer</button>
  </div>
</form>
