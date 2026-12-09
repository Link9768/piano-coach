// Codes personnels, fichier d'import n8n et test réel. Aucun appel à l'API n8n : le workflow s'importe à la main.
//   node scripts/n8n.js generer   crée codes.local.json et n8n/piano-coach-sync.local.json (ignorés par git)
//   node scripts/n8n.js tester    aller-retour réel par le webhook public, avec le code « test »
//   node scripts/n8n.js etat      comptes de progrès de chaque personne (jamais l'état ni le code)
import { randomInt } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALPHABET, normaliserCode, fusionner } from '../app/js/synchro.js';
import { etatInitial, enregistrerVue, basculerFavori } from '../app/js/coach.js';
import { construireWorkflow } from './workflow.js';

const URL_SYNCHRO = 'https://n8n.srv1250642.hstgr.cloud/webhook/piano-coach-sync';
const URL_PAGES = 'https://link9768.github.io/piano-coach/';
const URL_LOCAL = 'http://localhost:8765/';
const ORIGINE = 'https://link9768.github.io';
const PERSONNES = ['maman', 'fils'];
const RACINE = fileURLToPath(new URL('..', import.meta.url));
const FICHIERS = ['codes.local.json', 'n8n/piano-coach-sync.local.json'];

export function genererCode() {
  return normaliserCode(Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''));
}

export function liens(code) {
  return { lien: `${URL_PAGES}#code=${code}`, lienLocal: `${URL_LOCAL}#code=${code}` };
}

// existant : contenu de codes.local.json. Garde les codes présents, ajoute maman, fils et test s'ils manquent.
export function completerCodes(existant, generer = genererCode) {
  const sortie = {};
  const vus = new Set();
  const noter = (personne, code) => {
    if (normaliserCode(code) !== code) throw new Error(`code invalide pour ${personne}`);
    if (vus.has(code)) throw new Error(`le même code est utilisé deux fois (${personne})`);
    vus.add(code);
  };
  for (const [personne, entree] of Object.entries(existant)) {
    if (!/^[a-z]{1,20}$/.test(personne)) throw new Error(`personne invalide : ${personne}`);
    noter(personne, entree?.code);
  }
  for (const personne of [...PERSONNES, 'test']) {
    if (!existant[personne]) {
      let code;
      do code = generer(); while (vus.has(code));
      noter(personne, code);
      existant = { ...existant, [personne]: { code } };
    }
  }
  for (const [personne, { code }] of Object.entries(existant)) {
    sortie[personne] = personne === 'test' ? { code } : { code, ...liens(code) };
  }
  return sortie;
}

export const tableDesCodes = (codes) => Object.fromEntries(Object.entries(codes).map(([personne, { code }]) => [code, personne]));

const ignore = (fichier) => {
  try {
    execFileSync('git', ['check-ignore', '-q', fichier], { cwd: RACINE, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};

// Écrit les deux fichiers locaux. Ne renvoie jamais un code.
export function generer({ racine = RACINE, estIgnore = ignore, generer: tirer = genererCode } = {}) {
  for (const fichier of FICHIERS) {
    if (!estIgnore(fichier)) throw new Error(`${fichier} n'est pas ignoré par git : rien n'est écrit`);
  }
  const chemin = join(racine, FICHIERS[0]);
  const existant = existsSync(chemin) ? JSON.parse(readFileSync(chemin, 'utf8')) : {};
  const codes = completerCodes(existant, tirer);
  const workflow = construireWorkflow(tableDesCodes(codes));
  mkdirSync(join(racine, 'n8n'), { recursive: true });
  writeFileSync(chemin, `${JSON.stringify(codes, null, 2)}\n`);
  writeFileSync(join(racine, FICHIERS[1]), `${JSON.stringify(workflow, null, 2)}\n`);
  return { personnes: Object.keys(codes), fichiers: FICHIERS, nouveaux: Object.keys(codes).filter((p) => !existant[p]) };
}

export function resumer(etat) {
  const e = etat ?? { etapes: {}, vues: {}, jours: [], favoris: [] };
  return {
    etapes: Object.keys(e.etapes).length,
    acquises: Object.values(e.etapes).filter((r) => r.acquis).length,
    vues: Object.keys(e.vues).length,
    jours: e.jours.length,
    favoris: e.favoris.length,
  };
}

const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function appeler(url, corps) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGINE },
    body: JSON.stringify(corps),
  });
  return { statut: r.status, corps: await r.json().catch(() => null), origine: r.headers.get('access-control-allow-origin') };
}

// Aller-retour réel avec le code « test » : seule la ligne « test » est lue, écrite puis effacée.
// Renvoie la liste des étapes { etape, ok, detail } et s'arrête au premier échec.
export async function tester(url, code, { pause: attente = 1000, essais = 5 } = {}) {
  const etapes = [];
  const verifier = (etape, ok, detail = '') => {
    etapes.push({ etape, ok: Boolean(ok), detail });
    return Boolean(ok);
  };
  const appareil = (jour, video) => basculerFavori(enregistrerVue(etatInitial('2026-12-01'), video, jour), video, `${jour}T10:00:00.000Z`);
  const A = appareil('2026-12-02', 'a');
  const B = appareil('2026-12-03', 'b');
  const texte = (x) => JSON.stringify(x);
  const requete = async (corps) => {
    try {
      return await appeler(url, corps);
    } catch (erreur) {
      return { statut: 0, corps: null, origine: null, erreur: String(erreur.cause?.code ?? erreur.message) };
    }
  };
  const nettoyage = () => requete({ action: 'effacer', code });

  try {
    let options;
    try {
      options = await fetch(url, {
        method: 'OPTIONS',
        headers: { Origin: ORIGINE, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
      });
    } catch (erreur) {
      options = { status: 0, headers: new Headers(), erreur: String(erreur.cause?.code ?? erreur.message) };
    }
    if (!verifier('OPTIONS depuis Pages : 204 et origine autorisée',
      options.status === 204 && options.headers.get('access-control-allow-origin') === ORIGINE,
      `statut ${options.status}${options.erreur ? ` (${options.erreur})` : ''}`)) return etapes;

    let r;
    for (let i = 0; i < essais; i++) {
      r = await requete({ action: 'effacer', code });
      if (r.statut === 200) break;
      if (i < essais - 1) await pause(attente);
    }
    if (!verifier('effacer (remise à zéro du code test) : 200', r.statut === 200, `statut ${r.statut}`)) return etapes;

    r = await requete({ action: 'lire', code });
    if (!verifier('lire : 200, aucun état', r.statut === 200 && r.corps?.ok === true && r.corps.etat === null, `statut ${r.statut}`)) return etapes;

    r = await requete({ action: 'fusionner', code, etat: A });
    if (!verifier('fusionner A : 200, origine renvoyée, état = A',
      r.statut === 200 && r.origine === ORIGINE && texte(r.corps?.etat) === texte(fusionner(null, A)), `statut ${r.statut}`)) return etapes;

    r = await requete({ action: 'fusionner', code, etat: B });
    const favoris = r.corps?.etat?.favoris;
    if (!verifier('fusionner B : 200, A et B réunis', r.statut === 200 && texte(favoris) === texte(['a', 'b']), `statut ${r.statut}`)) return etapes;
    const reunion = r.corps.etat;

    r = await requete({ action: 'lire', code });
    if (!verifier('lire : l’état relu égale la fusion', r.statut === 200 && texte(r.corps?.etat) === texte(reunion), `statut ${r.statut}`)) return etapes;

    r = await requete({ action: 'lire', code: 'AAAA-AAAA-AAAA' });
    if (!verifier('code inconnu : 403 inconnu', r.statut === 403 && r.corps?.erreur === 'inconnu', `statut ${r.statut}`)) return etapes;

    r = await requete({ action: 'effacer', code });
    verifier('effacer : 200', r.statut === 200, `statut ${r.statut}`);
    if (!etapes.at(-1).ok) return etapes;
    r = await requete({ action: 'lire', code });
    verifier('lire après effacement : aucun état', r.statut === 200 && r.corps?.etat === null, `statut ${r.statut}`);
    return etapes;
  } finally {
    if (etapes.some((e) => !e.ok)) await nettoyage();
  }
}

function lireCodes() {
  const chemin = join(RACINE, FICHIERS[0]);
  if (!existsSync(chemin)) throw new Error('codes.local.json absent : lance d’abord « npm run n8n -- generer »');
  return JSON.parse(readFileSync(chemin, 'utf8'));
}

async function principal(commande) {
  if (commande === 'generer') {
    const r = generer();
    console.log(`Fichiers écrits : ${r.fichiers.join(', ')}`);
    console.log(`Personnes : ${r.personnes.join(', ')}${r.nouveaux.length ? ` (nouveaux codes : ${r.nouveaux.join(', ')})` : ' (aucun nouveau code)'}`);
    console.log('Les codes et les liens sont dans codes.local.json. Importe n8n/piano-coach-sync.local.json dans n8n, puis publie-le.');
  } else if (commande === 'tester') {
    const codes = lireCodes();
    if (!codes.test) throw new Error('code test absent : relance « npm run n8n -- generer »');
    const etapes = await tester(URL_SYNCHRO, codes.test.code);
    for (const e of etapes) console.log(`${e.ok ? 'OK' : 'KO'}  ${e.etape}${e.ok ? '' : ` (${e.detail})`}`);
    if (etapes.some((e) => !e.ok)) process.exitCode = 1;
  } else if (commande === 'etat') {
    const codes = lireCodes();
    for (const personne of PERSONNES) {
      const r = await appeler(URL_SYNCHRO, { action: 'lire', code: codes[personne]?.code });
      console.log(r.statut === 200 ? `${personne} : ${JSON.stringify(resumer(r.corps?.etat))}` : `${personne} : statut ${r.statut}`);
    }
  } else {
    console.log('Usage : npm run n8n -- <generer|tester|etat>');
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal(process.argv[2]).catch((erreur) => {
    console.error(`Erreur : ${erreur.message}`);
    process.exitCode = 1;
  });
}
