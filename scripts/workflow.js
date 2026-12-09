// Construit n8n/piano-coach-sync.json. Le code partagé vient de app/js/synchro.js (source unique).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normaliserCode } from '../app/js/synchro.js';

const SOURCE = new URL('../app/js/synchro.js', import.meta.url);
const DOSSIER = new URL('../n8n/', import.meta.url);

function blocPartage() {
  const texte = readFileSync(SOURCE, 'utf8').replace(/\r\n/g, '\n');
  const debut = texte.indexOf('// <partage>');
  const fin = texte.indexOf('// </partage>');
  if (debut < 0 || fin < debut) throw new Error('marqueurs <partage> introuvables dans synchro.js');
  return texte.slice(debut, fin);
}

const verifier = (codes) => `
const CODES = ${JSON.stringify(codes)};
const refuser = (statut, erreur) => [{ json: { ok: false, statut, reponse: { ok: false, erreur } } }];
const corps = $input.first().json.body;
if (!estObjet(corps) || !['lire', 'fusionner', 'effacer'].includes(corps.action)) return refuser(400, 'requete');
const code = normaliserCode(corps.code);
if (!code) return refuser(400, 'code');
const personne = Object.hasOwn(CODES, code) ? CODES[code] : null;
if (!personne) return refuser(403, 'inconnu');
if (corps.action === 'effacer' && personne !== 'test') return refuser(400, 'requete');
let etat = null;
if (corps.action === 'fusionner') {
  if ((JSON.stringify(corps.etat) || '').length > 200000) return refuser(413, 'taille');
  etat = nettoyer(corps.etat);
  if (!etat) return refuser(400, 'etat');
}
return [{ json: { ok: true, personne, action: corps.action, etat } }];
`;

const FUSIONNER = `
const ligne = $input.first().json;
const v = $('Verifier').first().json;
const repondre = (statut, reponse, suite = {}) => [{ json: {
  ok: true, statut, reponse, ecrire: false, effacer: false, personne: v.personne, ...suite,
} }];
if (v.action === 'effacer') return repondre(200, { ok: true, etat: null }, { effacer: true });
let stocke = null;
try { stocke = nettoyer(JSON.parse(ligne.etat)); } catch (e) { /* vide ou illisible */ }
if (v.action === 'lire') return repondre(200, { ok: true, etat: stocke });
const f = fusionner(stocke, v.etat);
const texte = JSON.stringify(f);
if (texte.length > 200000) return repondre(413, { ok: false, erreur: 'taille' });
const change = texte !== JSON.stringify(stocke);
return repondre(200, { ok: true, etat: f }, change ? { ecrire: true, etatTexte: texte } : {});
`;

const NOM_TABLE = 'pianocoach_progres';
const ORIGINES = 'https://link9768.github.io,http://localhost:8765';
const TABLE = { __rl: true, mode: 'id', value: "={{ $('Table').first().json.id }}" };

const siVrai = (champ) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' },
    conditions: [{
      id: `si-${champ}`, leftValue: `={{ $json.${champ} }}`, rightValue: '',
      operator: { type: 'boolean', operation: 'true', singleValue: true },
    }],
    combinator: 'and',
  },
  options: {},
});

const reponse = (source) => ({
  respondWith: 'json',
  responseBody: `={{ ${source}.reponse }}`,
  options: {
    responseCode: `={{ ${source}.statut }}`,
    responseHeaders: { entries: [{ name: 'Cache-Control', value: 'no-store' }] },
  },
});

const ligneDe = (valeur) => ({
  matchType: 'allConditions',
  filters: { conditions: [{ keyName: 'personne', condition: 'eq', keyValue: valeur }] },
});

const colonneTexte = (id) => ({ id, displayName: id, type: 'string', display: true, required: false, defaultMatch: false, canBeUsedToMatch: true });

// codes : { CODE: personne }. Le JSON du dépôt n'en contient aucun.
export function construireWorkflow(codes = {}) {
  for (const [code, personne] of Object.entries(codes)) {
    if (normaliserCode(code) !== code) throw new Error('code invalide');
    if (!/^[a-z]{1,20}$/.test(personne)) throw new Error('personne invalide');
  }
  const trie = Object.fromEntries(Object.entries(codes).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
  const partage = blocPartage();
  const noeud = (numero, name, type, typeVersion, position, parameters, autres = {}) => ({
    parameters,
    id: `9c1f0a52-6d3b-4a8e-9f17-${String(numero).padStart(12, '0')}`,
    name,
    type: `n8n-nodes-base.${type}`,
    typeVersion,
    position,
    ...autres,
  });
  const vers = (...sorties) => ({ main: sorties.map((node) => [{ node, type: 'main', index: 0 }]) });

  return {
    name: 'Piano Coach - synchro',
    nodes: [
      noeud(1, 'Webhook', 'webhook', 2, [0, 300],
        { httpMethod: 'POST', path: 'piano-coach-sync', responseMode: 'responseNode', options: { allowedOrigins: ORIGINES } },
        { webhookId: '4e7a2b90-1c5d-4f3a-8b62-7d09e5a1c4f8' }),
      noeud(2, 'Verifier', 'code', 2, [220, 300], { jsCode: partage + verifier(trie) }),
      noeud(3, 'Valide ?', 'if', 2, [440, 300], siVrai('ok')),
      noeud(4, 'Table', 'dataTable', 1, [660, 200], {
        resource: 'table',
        operation: 'create',
        tableName: NOM_TABLE,
        columns: { column: [{ name: 'personne', type: 'string' }, { name: 'etat', type: 'string' }] },
        options: { createIfNotExists: true },
      }),
      noeud(5, 'Lire', 'dataTable', 1, [880, 200],
        { resource: 'row', operation: 'get', dataTableId: TABLE, ...ligneDe("={{ $('Verifier').first().json.personne }}"), returnAll: false, limit: 1 },
        { alwaysOutputData: true }),
      noeud(6, 'Fusionner', 'code', 2, [1100, 200], { jsCode: partage + FUSIONNER }),
      noeud(7, 'Ecrire ?', 'if', 2, [1320, 200], siVrai('ecrire')),
      noeud(8, 'Enregistrer', 'dataTable', 1, [1540, 100], {
        resource: 'row',
        operation: 'upsert',
        dataTableId: TABLE,
        ...ligneDe('={{ $json.personne }}'),
        columns: {
          mappingMode: 'defineBelow',
          value: { personne: '={{ $json.personne }}', etat: '={{ $json.etatTexte }}' },
          matchingColumns: [],
          schema: [colonneTexte('personne'), colonneTexte('etat')],
        },
        options: {},
      }, { alwaysOutputData: true }),
      noeud(9, 'Effacer ?', 'if', 2, [1540, 300], siVrai('effacer')),
      noeud(10, 'Supprimer', 'dataTable', 1, [1760, 300],
        { resource: 'row', operation: 'deleteRows', dataTableId: TABLE, ...ligneDe('={{ $json.personne }}'), options: {} },
        { alwaysOutputData: true }),
      noeud(11, 'Repondre', 'respondToWebhook', 1.1, [1760, 500], reponse('$json')),
      noeud(12, 'Repondre apres ecriture', 'respondToWebhook', 1.1, [1980, 200], reponse("$('Fusionner').first().json")),
    ],
    connections: {
      Webhook: vers('Verifier'),
      Verifier: vers('Valide ?'),
      'Valide ?': vers('Table', 'Repondre'),
      Table: vers('Lire'),
      Lire: vers('Fusionner'),
      Fusionner: vers('Ecrire ?'),
      'Ecrire ?': vers('Enregistrer', 'Effacer ?'),
      Enregistrer: vers('Repondre apres ecriture'),
      'Effacer ?': vers('Supprimer', 'Repondre'),
      Supprimer: vers('Repondre apres ecriture'),
    },
    settings: { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveManualExecutions: false },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  mkdirSync(DOSSIER, { recursive: true });
  writeFileSync(new URL('piano-coach-sync.json', DOSSIER), `${JSON.stringify(construireWorkflow(), null, 2)}\n`);
  console.log('n8n/piano-coach-sync.json écrit.');
}
