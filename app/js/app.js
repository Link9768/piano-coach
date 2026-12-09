// Écrans et navigation. La logique du coach est dans coach.js.
import {
  etatInitial, jourLocal, enregistrerRetour, enregistrerVue, basculerFavori, moduleTermine, moduleDisponible,
  prochaineEtape, seanceDuJour, etendreSeance, itemFait, serie, progression, BADGES, badgesObtenus,
  validerSauvegarde, exporter, decouperConsigne, itemSuivant, prochainBadge, langueDe, memeSujetEnFrancais,
} from './coach.js';
import { basculerProfs, entrelacer } from './filtres.js';
import { ouvrir } from './lecteur.js';
import { actionFleche, PAS } from './clavier.js';
import { normaliserCode, nettoyer, fusionner, aDesProgres, codeDuLien } from './synchro.js';

const CLE = 'piano-coach';
const CLE_CODE = 'piano-coach-code'; // à part de l'état : ni dans les sauvegardes, ni sur le serveur
const URL_SYNCHRO = 'https://n8n.srv1250642.hstgr.cloud/webhook/piano-coach-sync';
const SYNCHRO = location.protocol === 'https:' || location.host === 'localhost:8765'; // sans code, aucune requête
const PAR_PAGE = 48;
const RAISONS = { nouvelle: 'Nouveau', revision: 'Révision', appui: 'Pour t’aider', decouverte: 'Découverte' };
const MESSAGES = {
  facile: 'Bravo ! Tu avances vite, on passe à la suite.',
  bien: 'Très bien ! Tu la reverras bientôt pour bien la garder.',
  difficile: 'C’est normal, le piano demande de la patience. On la refait demain, tranquillement.',
};

const $ = (selecteur, racine = document) => racine.querySelector(selecteur);
const $$ = (selecteur, racine = document) => [...racine.querySelectorAll(selecteur)];
const esc = (texte) => String(texte ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sansAccents = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const miniature = (id) => `<img src="https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg" alt="" loading="lazy" width="320" height="180">`;
const minutesVideo = (video) => Math.max(1, Math.round((video.duree ?? 0) / 60));
const aujourdhui = () => jourLocal(new Date());

const ecran = $('#ecran');
let catalogue;
let parcours;
let videos; // id -> vidéo
let etapes; // id -> { module, etape }
let dansLeParcours;
let etat = null;
let lecteur = null;
let clavier = null; // écoute des flèches, seulement sur l'écran de lecture
let aNavigue = false;
let jourAffiche = null;
let code = null; // code personnel de synchro
let statutSynchro = 'aucun'; // aucun | ok | attente | refuse
let minuterieSynchro;
let envoiEnCours = false;
let aRenvoyer = false;
// le choix des profs n'est pas enregistré : chaque ouverture repart sur Pianote seul
const filtres = { profs: ['pianote'], niveau: 'debutant', type: null, texte: '', favoris: false, limite: PAR_PAGE };
const nomProf = (video) => catalogue.profs.find((p) => p.id === (video.prof ?? 'pianote')).nom;

// --- stockage ---

function charger() {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE));
    return validerSauvegarde(brut).ok ? brut : null;
  } catch {
    $('#bandeau').hidden = false;
    return null;
  }
}

function sauver(nouvelEtat, { pousser = true } = {}) {
  etat = nouvelEtat;
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
  } catch {
    $('#bandeau').hidden = false;
  }
  if (pousser) programmerSynchro();
}

function lireCode() {
  try {
    return SYNCHRO ? normaliserCode(localStorage.getItem(CLE_CODE)) : null;
  } catch {
    return null;
  }
}

function garderCode(nouveau) {
  code = nouveau;
  try {
    if (nouveau) localStorage.setItem(CLE_CODE, nouveau);
    else localStorage.removeItem(CLE_CODE);
  } catch {
    $('#bandeau').hidden = false;
  }
}

let minuterieToast;
function toast(texte) {
  const zone = $('#toast');
  zone.innerHTML = `<p>${esc(texte)}</p>`;
  clearTimeout(minuterieToast);
  minuterieToast = setTimeout(() => { zone.innerHTML = ''; }, 3500);
}

const eclatDeNotes = '<div class="eclat" aria-hidden="true">' + '<span>♪</span>'.repeat(6) + '</div>';

// --- synchro entre appareils ---

async function appelerSynchro(corps) {
  const abandon = new AbortController();
  const delai = setTimeout(() => abandon.abort(), 8000);
  try {
    const reponse = await fetch(URL_SYNCHRO, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
      cache: 'no-store',
      signal: abandon.signal,
    });
    return { statut: reponse.status, corps: await reponse.json().catch(() => null) };
  } catch {
    return { statut: 0, corps: null };
  } finally {
    clearTimeout(delai);
  }
}

// un 403 sans « inconnu » (clé du serveur mal réglée) ne doit pas faire oublier le code
const codeRefuse = (r) => r.statut === 403 && r.corps?.erreur === 'inconnu';

function programmerSynchro() {
  if (!SYNCHRO || !code) return;
  clearTimeout(minuterieSynchro);
  minuterieSynchro = setTimeout(synchroniser, 1500);
}

function changerStatut(statut) {
  statutSynchro = statut;
  afficherSynchro();
}

// redessine sans interrompre une vidéo ni fermer une fenêtre ouverte
function rafraichir() {
  if (lecteur || $('dialog[open]')) return;
  const position = window.scrollY;
  rendre();
  window.scrollTo(0, position);
}

async function synchroniser() {
  if (!SYNCHRO || !code) return;
  if (envoiEnCours) {
    aRenvoyer = true;
    return;
  }
  const local = nettoyer(etat);
  if (etat && !local) { // état illisible : on n'y touche pas
    console.warn('Synchro impossible : état local non reconnu.');
    changerStatut('attente');
    return;
  }
  envoiEnCours = true;
  const envoye = code;
  const r = await appelerSynchro(local ? { action: 'fusionner', code, etat: local } : { action: 'lire', code });
  envoiEnCours = false;
  if (code === envoye) recevoir(r);
  if (aRenvoyer) {
    aRenvoyer = false;
    programmerSynchro();
  }
}

function recevoir(r) {
  if (codeRefuse(r)) {
    garderCode(null);
    changerStatut('refuse');
    return;
  }
  const distant = nettoyer(r.corps?.etat);
  if (r.statut !== 200 || r.corps?.ok !== true || (r.corps.etat !== null && !distant)) {
    if (r.statut === 400 || r.statut === 413) console.warn('Synchro refusée :', r.statut, r.corps?.erreur);
    changerStatut('attente');
    return;
  }
  changerStatut('ok');
  if (!distant) return;
  if (etat && !nettoyer(etat)) return;
  const avant = JSON.stringify(nettoyer(etat));
  const nouveau = fusionner(etat, distant);
  const texte = JSON.stringify(nouveau);
  if (texte === avant) return;
  sauver(nouveau, { pousser: texte !== JSON.stringify(distant) });
  rafraichir();
}

function afficherSynchro() {
  const zone = $('#synchro');
  if (!zone) return;
  const entrer = (classe, libelle) => `<button class="${classe}" id="entrer-code">${libelle}</button>`;
  if (statutSynchro === 'refuse') {
    zone.innerHTML = `<p>Ton code n’est plus reconnu : tes progrès restent sur cet appareil.</p>${entrer('bouton', 'Entrer un code')}`;
  } else if (!code) {
    zone.innerHTML = entrer('lien', 'Retrouver mes progrès sur un autre appareil (tablette, ordinateur)');
  } else {
    zone.innerHTML = {
      ok: '<p>☁️ Tes progrès sont enregistrés en ligne.</p>',
      attente: '<p>📴 Pas de connexion pour l’instant : tes progrès sont gardés sur cet appareil.</p>',
    }[statutSynchro] ?? '';
  }
  $('#entrer-code')?.addEventListener('click', ecranCode);
}

// --- fenêtre : mon code ---

function ecranCode(prerempli) {
  const dialogue = document.createElement('dialog');
  dialogue.setAttribute('aria-labelledby', 'titre-code');
  dialogue.innerHTML = `
    <h2 id="titre-code">Tes progrès sur tous tes appareils</h2>
    <p>Entre le code qu’on t’a donné. Tu ne le feras qu’une fois sur cet appareil.</p>
    <form novalidate>
      <label for="code">Ton code</label>
      <input id="code" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="ABCD-EFGH-JKMN">
      <p class="erreur" role="alert"></p>
      <button class="bouton primaire">Valider</button>
    </form>
    <button class="lien" type="button">Fermer</button>`;
  document.body.append(dialogue);
  const erreur = $('.erreur', dialogue);
  const valider = $('.primaire', dialogue);
  dialogue.addEventListener('close', () => dialogue.remove());
  $('.lien', dialogue).addEventListener('click', () => dialogue.close());
  $('form', dialogue).addEventListener('submit', async (evenement) => {
    evenement.preventDefault();
    const saisi = normaliserCode($('#code', dialogue).value);
    if (!saisi) {
      erreur.textContent = 'Ce code n’est pas complet : il a 12 lettres ou chiffres, par exemple ABCD-EFGH-JKMN.';
      return;
    }
    erreur.textContent = '';
    valider.disabled = true;
    const r = await appelerSynchro({ action: 'lire', code: saisi });
    valider.disabled = false;
    if (!dialogue.open) return; // fermée entre-temps : rien n'est gardé
    if (codeRefuse(r)) {
      erreur.textContent = 'Ce code n’est pas reconnu. Vérifie-le avec la personne qui te l’a donné.';
      return;
    }
    const distant = nettoyer(r.corps?.etat);
    if (r.statut !== 200 || r.corps?.ok !== true || (r.corps.etat !== null && !distant)) {
      erreur.textContent = 'Impossible de vérifier le code pour l’instant. Vérifie ta connexion internet et réessaie.';
      return;
    }
    const local = nettoyer(etat);
    if (aDesProgres(local) && aDesProgres(distant)
      && !confirm(`Ce code contient les progrès de « ${distant.prenom || 'quelqu’un'} ». Les réunir avec ceux de cet appareil ?`)) {
      dialogue.close();
      return;
    }
    dialogue.close();
    garderCode(saisi);
    statutSynchro = 'aucun';
    // sur un appareil sans progrès, la séance du serveur l'emporte
    if (distant && (local || !etat)) sauver(fusionner(local && !aDesProgres(local) ? { ...local, seance: null } : local, distant));
    synchroniser();
    toast('C’est fait ! Tes progrès te suivront sur tous tes appareils.');
    if (location.hash.startsWith('#/bienvenue')) {
      if (etat) location.replace('#/');
    } else rafraichir();
  });
  dialogue.showModal();
  if (typeof prerempli === 'string') { // lien personnel : le code est déjà saisi et validé tout seul
    $('#code', dialogue).value = prerempli;
    $('form', dialogue).requestSubmit();
  }
}

// --- écran : bienvenue ---

function ecranBienvenue() {
  ecran.innerHTML = `
    <section class="carte bienvenue">
      <div class="touches" aria-hidden="true"></div>
      <h1>Bienvenue !</h1>
      <p>Ici, tu apprends le piano à ton rythme, un petit pas à la fois.</p>
      <form>
        <label for="prenom">Comment t’appelles-tu ? <small>(facultatif)</small></label>
        <input id="prenom" type="text" maxlength="30" autocomplete="given-name">
        <button class="bouton primaire">Commencer</button>
      </form>
      ${SYNCHRO ? '<p><button class="lien" id="deja">J’ai déjà commencé sur un autre appareil</button></p>' : ''}
    </section>`;
  $('form').addEventListener('submit', (evenement) => {
    evenement.preventDefault();
    sauver({ ...etatInitial(aujourdhui()), prenom: $('#prenom').value.trim() });
    location.replace('#/');
  });
  $('#deja')?.addEventListener('click', ecranCode);
}

// --- écran : ma séance ---

function detailItem(item) {
  const trouve = item.etapeId ? etapes.get(item.etapeId) : null;
  const video = videos.get(trouve ? trouve.etape.videoId : item.videoId);
  if (item.etapeId ? !trouve : !video) return null;
  return {
    ...item,
    videoId: trouve ? trouve.etape.videoId : item.videoId,
    titre: trouve ? trouve.etape.titre : (video.titreFr ?? video.titre),
    minutes: trouve ? trouve.etape.minutes : minutesVideo(video),
    lien: trouve ? `#/video/${trouve.etape.videoId}?etape=${item.etapeId}` : `#/video/${item.videoId}`,
  };
}

function anneau(pourcent) {
  const tour = 2 * Math.PI * 52;
  return `<svg class="anneau" viewBox="0 0 120 120" role="img" aria-label="${pourcent} % du parcours">
    <circle cx="60" cy="60" r="52" class="fond-anneau"/>
    ${pourcent ? `<circle cx="60" cy="60" r="52" class="trait-anneau" stroke-dasharray="${(tour * pourcent) / 100} ${tour}" transform="rotate(-90 60 60)"/>` : ''}
    <text x="60" y="62" text-anchor="middle" dominant-baseline="middle">${pourcent} %</text>
  </svg>`;
}

function ecranSeance() {
  const jour = aujourdhui();
  const seance = seanceDuJour(parcours, catalogue, etat, jour);
  // séance datée d'après aujourd'hui (autre appareil, horloge décalée) : on ne la remplace pas,
  // sinon la synchro la ramènerait et la séance serait réécrite sans fin
  if (seance.etat !== etat && !(etat.seance?.jour > jour)) sauver(seance.etat);

  const items = seance.items.map(detailItem).filter(Boolean);
  const fini = items.every((item) => itemFait(item, etat, jour));
  const encore = fini && etendreSeance(parcours, etat, jour) !== etat;
  const total = items.reduce((somme, item) => somme + item.minutes, 0);
  const suite = serie(etat.jours, jour);
  const p = progression(parcours, etat);
  const obtenus = badgesObtenus(parcours, etat, jour);
  const prochain = prochainBadge(parcours, etat, jour);
  const maintenant = itemSuivant(items, etat, jour);
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  ecran.innerHTML = `
    <header class="accueil">
      <p class="date">${esc(date)}</p>
      <h1>Bonjour${etat.prenom ? ` ${esc(etat.prenom)}` : ''} !</h1>
    </header>
    <div class="colonnes">
      <section class="carte seance">
        <h2>Ta séance du jour <span class="discret">· ${total} min</span></h2>
        <ul>
          ${items.map((item) => {
            const fait = itemFait(item, etat, jour);
            const aFaire = item === maintenant;
            return `<li class="${fait ? 'fait' : aFaire ? 'maintenant' : ''}">
              ${miniature(item.videoId)}
              <div>
                ${aFaire ? '<span class="pastille nouvelle">À faire maintenant</span>' : ''}
                <span class="pastille ${item.raison}">${RAISONS[item.raison]}</span>
                <h3>${esc(item.titre)}</h3>
                <p class="discret">${item.minutes} min</p>
              </div>
              <a class="bouton ${fait ? 'termine' : aFaire ? 'primaire' : ''}" href="${item.lien}">${fait ? '✓ Fait' : 'Commencer'}</a>
            </li>`;
          }).join('')}
        </ul>
        ${fini ? `<div class="bravo">
          <p><strong>Bravo, ta séance est finie !</strong></p>
          ${encore ? '<button class="bouton primaire" id="encore">Encore une étape ?</button>' : ''}
        </div>` : ''}
      </section>
      <aside class="carte resume">
        ${anneau(p.pourcent)}
        <p class="discret">${pluriel(p.acquises, 'étape')} réussie${p.acquises > 1 ? 's' : ''} sur ${p.total}</p>
        <p class="stat">🎹 <strong>${pluriel(etat.jours.length, 'jour')}</strong> de piano</p>
        ${suite >= 2 ? `<p class="stat">🔥 <strong>${suite} jours</strong> de suite</p>` : ''}
        ${suite === 0 && etat.jours.length ? '<p class="stat">🤗 Content de te revoir !</p>' : ''}
      </aside>
    </div>
    <section class="carte recompenses">
      <h2>Mes récompenses</h2>
      ${obtenus.length ? `<ul class="badges-obtenus">
        ${obtenus.map((b) => `<li><span aria-hidden="true">${b.icone}</span> ${esc(b.titre)}</li>`).join('')}
      </ul>` : ''}
      ${prochain
        ? `<p class="prochain">Prochaine récompense : <span aria-hidden="true">${prochain.icone}</span> <strong>${esc(prochain.titre)}</strong> · ${esc(prochain.description)}</p>`
        : '<p class="prochain">Tu as toutes les récompenses, bravo !</p>'}
      <details class="toutes">
        <summary>Voir toutes les récompenses</summary>
        <ul class="badges">
          ${BADGES.map((b) => `<li class="${obtenus.includes(b) ? 'obtenu' : ''}">
            <span class="medaille" aria-hidden="true">${b.icone}</span>
            <strong>${esc(b.titre)}</strong><small>${esc(b.description)}</small>
          </li>`).join('')}
        </ul>
      </details>
    </section>
    ${SYNCHRO ? '<div class="synchro" id="synchro" aria-live="polite"></div>' : ''}
    <p class="pied"><button class="lien" id="sauvegarde">Sauvegarder ou restaurer mes progrès</button></p>
    <dialog aria-labelledby="titre-dialogue">
      <h2 id="titre-dialogue">Mes progrès</h2>
      <p>Garde une copie de tes progrès, au cas où.</p>
      <button class="bouton primaire" id="telecharger">Télécharger ma sauvegarde</button>
      <button class="bouton" id="restaurer">Restaurer une sauvegarde</button>
      <input type="file" id="fichier" accept=".json,application/json" hidden>
      <p class="erreur" role="alert"></p>
      <button class="lien" id="fermer">Fermer</button>
    </dialog>`;

  $('#encore')?.addEventListener('click', () => {
    sauver(etendreSeance(parcours, etat, jour));
    ecranSeance();
  });
  brancherSauvegarde();
  afficherSynchro();
}

function brancherSauvegarde() {
  const dialogue = $('dialog');
  const fichier = $('#fichier');
  const erreur = $('.erreur', dialogue);
  $('#sauvegarde').addEventListener('click', () => { erreur.textContent = ''; dialogue.showModal(); });
  $('#fermer').addEventListener('click', () => dialogue.close());
  $('#telecharger').addEventListener('click', () => {
    const jour = aujourdhui();
    const url = URL.createObjectURL(new Blob([JSON.stringify(exporter(etat, jour), null, 1)], { type: 'application/json' }));
    const lien = Object.assign(document.createElement('a'), { href: url, download: `piano-coach-sauvegarde-${jour}.json` });
    lien.click();
    URL.revokeObjectURL(url);
  });
  $('#restaurer').addEventListener('click', () => fichier.click());
  fichier.addEventListener('change', async () => {
    const choisi = fichier.files[0];
    fichier.value = '';
    if (!choisi) return;
    let contenu = null;
    try {
      contenu = JSON.parse(await choisi.text());
    } catch { /* fichier illisible : refusé juste après */ }
    const verification = validerSauvegarde(contenu);
    if (!verification.ok) {
      erreur.textContent = `${verification.erreur} Rien n’a été modifié.`;
      return;
    }
    // on ajoute au lieu de remplacer : sinon la synchro annulerait la restauration
    const ajoute = nettoyer({ ...etatInitial(aujourdhui()), ...contenu });
    if (!ajoute || !nettoyer(etat)) {
      erreur.textContent = 'Ce fichier ne peut pas être ajouté. Rien n’a été modifié.';
      return;
    }
    if (!confirm('Ajouter les progrès de ce fichier aux tiens ?')) return;
    sauver(fusionner(etat, ajoute));
    dialogue.close();
    ecranSeance();
    toast('Tes progrès sont restaurés.');
  });
}

// --- écran : mon parcours ---

function ecranParcours() {
  const courante = prochaineEtape(parcours, etat);
  ecran.innerHTML = `
    <h1>Mon parcours</h1>
    <p class="discret">Dix petits modules pour passer de débutante à intermédiaire.</p>
    <div class="modules">
      ${parcours.modules.map((module) => {
        const faites = module.etapes.filter((e) => etat.etapes[e.id]?.acquis).length;
        const avant = module.prerequis.map((id) => parcours.modules.find((m) => m.id === id))
          .filter((m) => !moduleTermine(m, etat));
        const enCours = courante?.module.id === module.id;
        return `<details class="carte module ${moduleTermine(module, etat) ? 'termine' : ''} ${enCours ? 'courant' : ''}" ${enCours ? 'open' : ''}>
          <summary>
            <span class="icone" aria-hidden="true">${module.icone}</span>
            <span class="entete">
              <strong>${esc(module.titre)}</strong>
              <small>${esc(module.description)}</small>
              <span class="jauge" aria-hidden="true"><span style="width:${(faites / module.etapes.length) * 100}%"></span></span>
              <small>${faites}/${module.etapes.length} étapes</small>
            </span>
          </summary>
          ${moduleDisponible(parcours, module, etat) ? '' : `<p class="conseil">💡 Conseillé après : ${avant.map((m) => esc(m.titre)).join(' et ')}</p>`}
          <ol>
            ${module.etapes.map((etape, i) => {
              const acquise = etat.etapes[etape.id]?.acquis;
              const actuelle = courante?.etape.id === etape.id;
              const statut = acquise ? 'acquise' : actuelle ? 'actuelle' : 'avenir';
              return `<li><a href="#/video/${etape.videoId}?etape=${etape.id}" class="${statut}">
                <span class="numero">${acquise ? '✓' : i + 1}</span>
                <span>${esc(etape.titre)}<small>${etape.minutes} min${acquise ? ' · réussie' : actuelle ? ' · à faire maintenant' : ''}</small></span>
              </a></li>`;
            }).join('')}
          </ol>
        </details>`;
      }).join('')}
    </div>`;
}

// --- écran : vidéos ---

function videosFiltrees() {
  const mots = sansAccents(filtres.texte).split(/\s+/).filter(Boolean);
  const liste = catalogue.videos.filter((v) => {
    if (!filtres.profs.includes(v.prof ?? 'pianote')) return false;
    if (filtres.niveau && v.niveau !== filtres.niveau) return false;
    if (filtres.type && v.type !== filtres.type) return false;
    if (filtres.favoris && !etat.favoris.includes(v.id)) return false;
    const texte = sansAccents(`${v.titre} ${v.titreFr ?? ''} ${nomProf(v)} ${catalogue.types.find((t) => t.id === v.type).libelle}`);
    return mots.every((mot) => texte.includes(mot));
  });
  // à plusieurs, on alterne : sinon Pianote, bien plus vu, occuperait les premières pages
  return filtres.profs.length > 1 ? entrelacer(liste) : liste;
}

function boutonFavori(id) {
  const favori = etat.favoris.includes(id);
  return `<button class="coeur" data-favori="${esc(id)}" aria-pressed="${favori}" aria-label="Favori">${favori ? '❤️' : '🤍'}</button>`;
}

function carteVideo(v) {
  const type = catalogue.types.find((t) => t.id === v.type);
  const niveau = catalogue.niveaux.find((n) => n.id === v.niveau);
  const anglais = langueDe(catalogue, v) === 'en';
  return `<li class="carte video">
    <a href="#/video/${v.id}">
      ${miniature(v.id)}
      <h3 ${anglais && !v.titreFr ? 'lang="en"' : ''}>${esc(v.titreFr ?? v.titre)}</h3>
    </a>
    <p class="infos">
      <span class="pastille prof">${esc(nomProf(v))}</span>
      <span class="pastille niveau">${niveau.libelle}</span>
      <span class="pastille">${type.icone} ${type.libelle}</span>
      ${v.vf ? '<span class="pastille vf">🗣️ Voix française</span>' : ''}
    </p>
    <p class="bas">
      <span class="discret">${minutesVideo(v)} min${!anglais || v.titreFr || v.vf ? '' : ' · en anglais'}${dansLeParcours.has(v.id) ? ' · <strong>Dans ton parcours</strong>' : ''}</span>
      ${boutonFavori(v.id)}
    </p>
  </li>`;
}

function afficherGrille() {
  const liste = videosFiltrees();
  $('#compteur').textContent = pluriel(liste.length, 'vidéo');
  $('#grille').innerHTML = liste.slice(0, filtres.limite).map(carteVideo).join('');
  $('#plus').hidden = liste.length <= filtres.limite;
  $('#vide').hidden = liste.length > 0;
  $$('[data-profs]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.profs.split(',').every((id) => filtres.profs.includes(id))));
  $$('[data-niveau]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.niveau === filtres.niveau));
  $$('[data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === filtres.type));
  $('#mes-favoris').setAttribute('aria-pressed', filtres.favoris);
}

function filtrer(changement) {
  Object.assign(filtres, { limite: PAR_PAGE }, changement);
  afficherGrille();
}

function ecranVideos() {
  const ordre = catalogue.profs.map((p) => p.id);
  const francais = catalogue.profs.filter((p) => p.langue === 'fr');
  const puceProfs = (ids, libelle) => `<button class="puce" data-profs="${ids.join(',')}">${esc(libelle)}</button>`;
  ecran.innerHTML = `
    <h1>Les vidéos</h1>
    <p class="titre-profs"><strong>Tes professeurs</strong> <span class="discret">Tu peux en choisir plusieurs.</span></p>
    <div class="puces profs" role="group" aria-label="Tes professeurs">
      ${catalogue.profs.filter((p) => p.langue === 'en').map((p) => puceProfs([p.id], `${p.nom} · en anglais`)).join('')}
      ${puceProfs(francais.map((p) => p.id), `Les ${francais.length} profs français`)}
      ${francais.map((p) => puceProfs([p.id], p.nom)).join('')}
    </div>
    <div class="puces niveaux" role="group" aria-label="Niveau">
      ${catalogue.niveaux.map((n) => `<button class="puce" data-niveau="${n.id}">${n.libelle}</button>`).join('')}
    </div>
    <div class="puces types" role="group" aria-label="Type d’exercice">
      ${catalogue.types.map((t) => `<button class="puce" data-type="${t.id}">
        <span class="icone" aria-hidden="true">${t.icone}</span><span><strong>${t.libelle}</strong><small>${t.sousTitre}</small></span>
      </button>`).join('')}
    </div>
    <div class="recherche">
      <input type="search" id="texte" placeholder="Rechercher" aria-label="Rechercher une vidéo" value="${esc(filtres.texte)}">
      <button class="puce" id="mes-favoris">❤️ Mes favoris</button>
      <span id="compteur" class="discret" aria-live="polite"></span>
    </div>
    <ul class="grille" id="grille"></ul>
    <div class="vide" id="vide" hidden>
      <p>Aucune vidéo avec ces filtres.</p>
      <button class="bouton primaire" id="tout">Tout afficher</button>
    </div>
    <p class="pied"><button class="bouton" id="plus">Voir plus de vidéos</button></p>`;

  $$('[data-profs]').forEach((b) => b.addEventListener('click', () => filtrer({ profs: basculerProfs(filtres.profs, b.dataset.profs.split(','), ordre) })));
  $$('[data-niveau]').forEach((b) => b.addEventListener('click', () => filtrer({ niveau: b.dataset.niveau })));
  $$('[data-type]').forEach((b) => b.addEventListener('click', () => filtrer({ type: filtres.type === b.dataset.type ? null : b.dataset.type })));
  $('#texte').addEventListener('input', (e) => filtrer({ texte: e.target.value }));
  $('#mes-favoris').addEventListener('click', () => filtrer({ favoris: !filtres.favoris }));
  $('#tout').addEventListener('click', () => {
    $('#texte').value = '';
    filtrer({ niveau: null, type: null, texte: '', favoris: false });
  });
  $('#plus').addEventListener('click', () => {
    filtres.limite += PAR_PAGE;
    afficherGrille();
  });
  $('#grille').addEventListener('click', (e) => {
    const coeur = e.target.closest('[data-favori]');
    if (!coeur) return;
    sauver(basculerFavori(etat, coeur.dataset.favori, new Date().toISOString()));
    const favori = etat.favoris.includes(coeur.dataset.favori);
    coeur.setAttribute('aria-pressed', favori);
    coeur.textContent = favori ? '❤️' : '🤍';
    if (filtres.favoris) afficherGrille();
  });
  afficherGrille();
}

// --- écran : lecture ---

function celebrer(zone, texte, badgesAvant) {
  const jour = aujourdhui();
  const nouveaux = badgesObtenus(parcours, etat, jour).filter((b) => !badgesAvant.has(b.id));
  const items = etat.seance?.jour === jour ? etat.seance.items.map(detailItem).filter(Boolean) : [];
  const suivant = itemSuivant(items, etat, jour);
  zone.innerHTML = `${eclatDeNotes}
    <p class="message-retour">${esc(texte)}</p>
    ${nouveaux.map((b) => `<p class="nouveau-badge"><span aria-hidden="true">${b.icone}</span> Nouvelle récompense : <strong>${esc(b.titre)}</strong></p>`).join('')}
    ${suivant
      ? `<a class="bouton primaire" href="${suivant.lien}">Étape suivante : ${esc(suivant.titre)}</a>
         <a class="lien" href="#/">Revenir à ma séance</a>`
      : '<a class="bouton primaire" href="#/">Voir ma séance</a>'}`;
  zone.scrollIntoView({ block: 'nearest' });
}

const badgesActuels = () => new Set(badgesObtenus(parcours, etat, aujourdhui()).map((b) => b.id));

const insecable = (texte) => esc(texte).replace(/(\d+) min (\d{2})/g, '$1&nbsp;min&nbsp;$2');
const consigneHtml = (texte) => decouperConsigne(texte).map(({ texte: t, secondes }) => (secondes === null
  ? insecable(t)
  : `<button class="repere" data-temps="${secondes}" aria-label="Aller à ${esc(t)} dans la vidéo">▶ ${insecable(t)}</button>`)).join('');

function aideFrancais(video) {
  return `<details class="carte aide">
    <summary>${video.vf ? '🗣️ Voix ou sous-titres en français' : '💬 Sous-titres en français'}</summary>
    ${video.vf ? `<p><strong>Cette vidéo existe avec une voix française.</strong> Si elle parle anglais : roue dentée › Piste audio › Français.</p>
      <p class="discret">Pas de « Piste audio » ici ? <a href="https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}" target="_blank" rel="noopener">Ouvrir sur YouTube</a></p>` : ''}
    <p>Les sous-titres en français se mettent tout seuls au démarrage. Si tu ne les vois pas :</p>
    <ol>
      <li>Clique sur la roue dentée, en bas à droite de la vidéo (sur tablette, d’abord sur les trois points).</li>
      <li>Choisis « Sous-titres ».</li>
      <li>Choisis « Traduire automatiquement ».</li>
      <li>Choisis « Français ».</li>
    </ol>
    <p class="discret">La traduction est automatique : elle peut être imparfaite, et n’existe pas sur toutes les vidéos.</p>
  </details>`;
}

function carteEnFrancais(video) {
  const liste = memeSujetEnFrancais(catalogue, video, etat);
  if (!liste.length) return '';
  return `<section class="carte en-francais">
    <h2>🗣️ Le même sujet en français</h2>
    <ul>
      ${liste.map((v) => `<li><a href="#/video/${v.id}">
        ${miniature(v.id)}
        <span>${esc(v.titreFr)}<small>${esc(nomProf(v))} · ${minutesVideo(v)} min</small></span>
      </a></li>`).join('')}
    </ul>
  </section>`;
}

function ecranLecture(videoId, etapeId) {
  const video = videos.get(videoId);
  if (!video) {
    location.replace('#/');
    return;
  }
  const trouve = etapes.get(etapeId);
  const etape = trouve?.etape.videoId === videoId ? trouve.etape : null;
  const francaise = langueDe(catalogue, video) === 'fr';

  ecran.innerHTML = `
    <article class="lecture">
      <div class="haut">
        <button class="bouton retour">← Retour</button>
        <div>
          <h1 ${etape || video.titreFr ? '' : 'lang="en"'}>${esc(etape?.titre ?? video.titreFr ?? video.titre)}</h1>
          <p class="discret">Avec ${esc(nomProf(video))}</p>
        </div>
      </div>
      <div class="scene">
        <div class="colonne-video">
          <div class="lecteur"></div>
          <div class="commandes">
            <button class="bouton" id="ralentir" aria-pressed="false">🐢 Ralentir</button>
            <button class="bouton tactile" id="reculer">⏪ Revoir ${PAS} s</button>
            <p class="astuce-clavier discret">Flèches <kbd>←</kbd> <kbd>→</kbd> du clavier : reculer ou avancer de ${PAS} secondes</p>
          </div>
        </div>
        <aside class="colonne-guide">
          ${etape ? `<section class="carte exercice"><h2>Ton exercice</h2><p>${consigneHtml(etape.consigne)}</p></section>` : ''}
          ${francaise ? '' : `<p class="etat-st" role="status" hidden></p>
          ${aideFrancais(video)}`}
          <section class="carte retour-panneau" aria-live="polite">
            ${etape ? `<h2>Comment ça s’est passé ?</h2>
              <div class="choix">
                <button class="bouton facile" data-retour="facile"><strong>😄 Facile</strong><small>Je peux passer à la suite</small></button>
                <button class="bouton bien" data-retour="bien"><strong>🙂 Bien</strong><small>J’ai compris, je réviserai</small></button>
                <button class="bouton difficile" data-retour="difficile"><strong>🤔 Difficile</strong><small>J’ai besoin de plus de temps</small></button>
              </div>`
            : `<div class="commandes">
                <button class="bouton primaire" id="fini">✓ J’ai fini</button>
                <button class="bouton" id="favori"></button>
              </div>`}
          </section>
          ${carteEnFrancais(video)}
        </aside>
      </div>
    </article>`;

  const ralentir = $('#ralentir');
  const etatSousTitres = $('.etat-st');
  lecteur = ouvrir($('.lecteur'), videoId, {
    sousTitres: !francaise,
    surFrancais: (confirme) => {
      etatSousTitres.textContent = confirme
        ? '💬 Sous-titres en français activés.'
        : '💬 Sous-titres en français demandés. Rien à l’écran ? Ouvre l’aide ci-dessous.';
      etatSousTitres.hidden = false;
    },
    surVitesse: (vitesse) => ralentir.setAttribute('aria-pressed', vitesse < 1),
  });

  clavier = new AbortController();
  document.addEventListener('keydown', (evenement) => {
    const secondes = actionFleche(evenement);
    if (!secondes) return;
    evenement.preventDefault();
    lecteur?.deplacer(secondes); // pas de message : la touche peut rester enfoncée
  }, { signal: clavier.signal });

  $('.retour').addEventListener('click', () => {
    if (aNavigue) history.back();
    else location.hash = '#/';
  });
  const pasPrete = () => toast('Patiente un instant, la vidéo n’est pas encore prête.');
  ralentir.addEventListener('click', () => {
    const auRalenti = ralentir.getAttribute('aria-pressed') === 'true';
    if (!lecteur.vitesse(auRalenti ? 1 : 0.75)) return pasPrete();
    ralentir.setAttribute('aria-pressed', !auRalenti);
  });
  $('#reculer').addEventListener('click', () => { if (!lecteur.deplacer(-PAS)) pasPrete(); });
  $$('.repere').forEach((bouton) => bouton.addEventListener('click', () => {
    if (!lecteur.allerA(Number(bouton.dataset.temps))) return pasPrete();
    $('.lecteur').scrollIntoView({ block: 'nearest' });
  }));

  const panneau = $('.retour-panneau');
  $$('[data-retour]').forEach((bouton) => bouton.addEventListener('click', () => {
    const avant = badgesActuels();
    sauver(enregistrerRetour(etat, parcours, etape.id, bouton.dataset.retour, aujourdhui()));
    celebrer(panneau, MESSAGES[bouton.dataset.retour], avant);
  }));

  const favori = $('#favori');
  if (favori) {
    const libeller = () => { favori.textContent = etat.favoris.includes(videoId) ? '❤️ Dans mes favoris' : '🤍 Favori'; };
    libeller();
    favori.addEventListener('click', () => {
      sauver(basculerFavori(etat, videoId, new Date().toISOString()));
      libeller();
    });
    $('#fini').addEventListener('click', () => {
      const avant = badgesActuels();
      sauver(enregistrerVue(etat, videoId, aujourdhui()));
      celebrer(panneau, 'Bien joué ! C’est noté dans tes progrès.', avant);
    });
  }
}

// --- navigation ---

function rendre() {
  lecteur?.detruire();
  lecteur = null;
  clavier?.abort();
  clavier = null;
  const [chemin, requete] = location.hash.slice(1).split('?');
  const [, page = '', id] = chemin.split('/');
  if (!etat && page !== 'bienvenue') return location.replace('#/bienvenue');
  if (etat && page === 'bienvenue') return location.replace('#/');

  jourAffiche = aujourdhui();
  const onglet = { '': 'seance', parcours: 'parcours', videos: 'videos' }[page];
  $('#onglets').hidden = page === 'bienvenue';
  $$('#onglets a').forEach((a) => {
    if (a.dataset.onglet === onglet) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  if (page === 'bienvenue') ecranBienvenue();
  else if (page === 'parcours') ecranParcours();
  else if (page === 'videos') ecranVideos();
  else if (page === 'video') ecranLecture(id, new URLSearchParams(requete).get('etape'));
  else ecranSeance();
  window.scrollTo(0, 0);
}

async function demarrer() {
  const lire = async (url) => {
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error(`${url} : ${reponse.status}`);
    return reponse.json();
  };
  try {
    [catalogue, parcours] = await Promise.all([lire('data/catalogue.json'), lire('data/parcours.json')]);
  } catch (erreur) {
    console.error(erreur);
    ecran.innerHTML = '<section class="carte message"><h1>Les vidéos n’ont pas pu être chargées</h1><p>Ferme cette page puis relance « Lancer Piano Coach ».</p></section>';
    return;
  }
  videos = new Map(catalogue.videos.map((v) => [v.id, v]));
  etapes = new Map(parcours.modules.flatMap((module) => module.etapes.map((etape) => [etape.id, { module, etape }])));
  dansLeParcours = new Set([...etapes.values()].map((x) => x.etape.videoId));
  etat = charger();
  code = lireCode();
  navigator.storage?.persist?.();

  window.addEventListener('hashchange', () => { aNavigue = true; rendre(); });
  // plusieurs onglets ouverts : on repart toujours des progrès les plus récents
  window.addEventListener('storage', (e) => {
    if (e.key === CLE) etat = charger() ?? etat;
    if (e.key === CLE_CODE) {
      code = lireCode();
      afficherSynchro();
    }
  });
  window.addEventListener('online', synchroniser);
  // application restée ouverte après minuit : nouvelle séance au retour
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && jourAffiche !== aujourdhui() && !lecteur) rendre();
    if (!document.hidden) synchroniser();
  });
  // lien personnel « #code=… » : le code quitte la barre d'adresse, puis le dialogue se valide tout seul
  const lien = SYNCHRO ? codeDuLien(location.hash) : null;
  if (lien !== null) history.replaceState(null, '', `${location.pathname}${location.search}${etat ? '#/' : '#/bienvenue'}`);
  rendre();
  if (lien !== null && !(code && normaliserCode(lien) === code)) ecranCode(lien);
  synchroniser();
}

demarrer();
