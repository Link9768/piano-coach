import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { construireWorkflow } from '../scripts/workflow.js';
import { fusionner } from '../app/js/synchro.js';
import { etatInitial, enregistrerVue, basculerFavori } from '../app/js/coach.js';
import { simuler, baseVide } from './simulateur-n8n.js';

const racine = fileURLToPath(new URL('..', import.meta.url));
const lire = (chemin) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');
const texteJson = lire('n8n/piano-coach-sync.json');
const workflow = JSON.parse(texteJson);
const noeud = (nom) => workflow.nodes.find((n) => n.name === nom);

const MOTIF_CODE = /[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}/g;
const CODE_M = 'MMMM-2222-3333';
const CODE_F = 'FFFF-4444-5555';
const CODE_T = 'K7QM-3XRA-P9TD';
// codes fictifs publics : l'exemple affiché à l'écran, le code inconnu du test de fumée, les codes des tests
const FICTIFS = ['ABCD-EFGH-JKMN', 'AAAA-AAAA-AAAA', CODE_M, CODE_F, CODE_T];
const CODES = { [CODE_M]: 'maman', [CODE_F]: 'fils', [CODE_T]: 'test' };
const ORIGINES = 'https://link9768.github.io,http://localhost:8765';
const CLES_NOEUD = ['id', 'name', 'webhookId', 'type', 'typeVersion', 'position', 'parameters', 'alwaysOutputData', 'credentials'];

const avecCodes = construireWorkflow(CODES);
const jsVerifier = (w) => w.nodes.find((n) => n.name === 'Verifier').parameters.jsCode;

test('le JSON du dépôt est à jour (sinon : lance npm run workflow) et sans code', () => {
  assert.deepStrictEqual(workflow, JSON.parse(JSON.stringify(construireWorkflow())));
  assert.ok(jsVerifier(workflow).includes('const CODES = {};'));
  assert.equal(texteJson.match(MOTIF_CODE), null);
});

test('construireWorkflow : les codes n’entrent que dans Verifier ; entrées invalides refusées', () => {
  const texte = JSON.stringify(avecCodes);
  for (const code of Object.keys(CODES)) {
    assert.equal(texte.split(code).length - 1, 1, code);
    assert.ok(jsVerifier(avecCodes).includes(code));
  }
  assert.throws(() => construireWorkflow({ abc: 'x' }));
  assert.throws(() => construireWorkflow({ [CODE_M]: 'Maman!' }));
  assert.throws(() => construireWorkflow({ [CODE_M.toLowerCase()]: 'maman' }));
  assert.deepStrictEqual(
    construireWorkflow({ [CODE_F]: 'fils', [CODE_M]: 'maman' }),
    construireWorkflow({ [CODE_M]: 'maman', [CODE_F]: 'fils' }),
  );
});

test('le code partagé est recopié à l’identique', () => {
  const source = lire('app/js/synchro.js').replace(/\r\n/g, '\n');
  const bloc = source.slice(source.indexOf('// <partage>'), source.indexOf('// </partage>'));
  assert.ok(bloc.length > 500);
  assert.doesNotMatch(bloc, /^\s*(import|export)\b/m);
  for (const nom of ['Verifier', 'Fusionner']) assert.ok(noeud(nom).parameters.jsCode.includes(bloc), nom);
});

test('structure du workflow', () => {
  assert.deepEqual(Object.keys(workflow).sort(), ['connections', 'name', 'nodes', 'settings']);
  assert.equal(workflow.name, 'Piano Coach - synchro');
  assert.deepEqual(workflow.settings, { executionOrder: 'v1', saveDataSuccessExecution: 'none', saveManualExecutions: false });
  assert.deepEqual(workflow.nodes.map((n) => [n.name, n.type.replace('n8n-nodes-base.', ''), n.typeVersion]), [
    ['Webhook', 'webhook', 2], ['Verifier', 'code', 2], ['Valide ?', 'if', 2], ['Table', 'dataTable', 1],
    ['Lire', 'dataTable', 1], ['Fusionner', 'code', 2], ['Ecrire ?', 'if', 2], ['Enregistrer', 'dataTable', 1],
    ['Effacer ?', 'if', 2], ['Supprimer', 'dataTable', 1],
    ['Repondre', 'respondToWebhook', 1.1], ['Repondre apres ecriture', 'respondToWebhook', 1.1],
  ]);
  for (const n of workflow.nodes) {
    for (const cle of Object.keys(n)) assert.ok(CLES_NOEUD.includes(cle), `${n.name} : ${cle}`);
    assert.equal('credentials' in n, false, n.name);
  }
  const w = noeud('Webhook');
  assert.deepEqual(
    [w.parameters.httpMethod, w.parameters.path, w.parameters.responseMode, w.parameters.options.allowedOrigins],
    ['POST', 'piano-coach-sync', 'responseNode', ORIGINES],
  );
  assert.equal('authentication' in w.parameters, false);
  assert.match(w.webhookId, /^[0-9a-f-]{36}$/);
  for (const nom of ['Lire', 'Enregistrer', 'Supprimer']) assert.equal(noeud(nom).alwaysOutputData, true, nom);
  const t = noeud('Table').parameters;
  assert.deepEqual([t.resource, t.operation, t.tableName, t.options], ['table', 'create', 'pianocoach_progres', { createIfNotExists: true }]);
});

test('aucun nœud Respond ne pose d’en-tête CORS', () => {
  for (const n of workflow.nodes.filter((x) => x.type.endsWith('respondToWebhook'))) {
    assert.doesNotMatch(JSON.stringify(n), /access-control/i, n.name);
  }
});

test('chaque chemin finit sur une réponse', () => {
  const visiter = (nom, vus) => {
    assert.ok(!vus.includes(nom), `boucle sur ${nom}`);
    const sorties = workflow.connections[nom]?.main;
    if (!sorties) return assert.equal(noeud(nom).type, 'n8n-nodes-base.respondToWebhook', nom);
    if (noeud(nom).type === 'n8n-nodes-base.if') assert.equal(sorties.length, 2, nom);
    for (const sortie of sorties) {
      assert.ok(sortie.length, nom);
      for (const { node } of sortie) visiter(node, [...vus, nom]);
    }
  };
  visiter('Webhook', []);
});

test('aucun code utilisateur ni clé dans les fichiers du dépôt', () => {
  // suivis par git, et nouveaux fichiers non ignorés
  const fichiers = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: racine, encoding: 'utf8' })
    .split('\0').filter(Boolean).filter((f) => existsSync(new URL(`../${f}`, import.meta.url)));
  assert.ok(fichiers.includes('app/js/app.js'));
  for (const fichier of fichiers) {
    const contenu = lire(fichier);
    const codes = (contenu.match(MOTIF_CODE) ?? []).filter((c) => !FICTIFS.includes(c));
    assert.deepEqual(codes, [], fichier);
    assert.doesNotMatch(contenu, /eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, fichier);
  }
});

test('les fichiers locaux sont ignorés par git', () => {
  for (const fichier of ['codes.local.json', 'n8n/piano-coach-sync.local.json']) {
    execFileSync('git', ['check-ignore', '-q', fichier], { cwd: racine });
  }
});

// --- simulation ---

const appeler = (corps, base = baseVide(), w = avecCodes) => simuler(w, corps, base);
const appareil = (jour, video) => basculerFavori(enregistrerVue(etatInitial('2026-12-01'), video, jour), video, `${jour}T10:00:00.000Z`);
const ligne = (personne, etat) => ({ personne, etat: JSON.stringify(etat) });
const baseAvec = (...lignes) => ({ tables: { pianocoach_progres: { id: 't1', name: 'pianocoach_progres' } }, lignes });

test('requêtes refusées, sans écriture ni table', () => {
  const cas = [
    ['x', 400, 'requete'],
    [null, 400, 'requete'],
    [[], 400, 'requete'],
    [{ action: 'inconnue', code: CODE_M }, 400, 'requete'],
    [{ action: 'lire', code: 'abc' }, 400, 'code'],
    [{ action: 'fusionner', code: CODE_M }, 400, 'etat'],
    [{ action: 'fusionner', code: CODE_M, etat: { gros: 'x'.repeat(210000) } }, 413, 'taille'],
    [{ action: 'fusionner', code: CODE_M, etat: { ...etatInitial('2026-12-01'), vues: JSON.parse('{"__proto__":"2026-12-01"}') } }, 400, 'etat'],
    [{ action: 'lire', code: '__proto__' }, 400, 'code'],
  ];
  for (const [corps, statut, erreur] of cas) {
    const r = appeler(corps);
    assert.deepEqual([r.statut, r.corps, r.ecritures, r.creations], [statut, { ok: false, erreur }, 0, 0], erreur);
    assert.deepEqual(r.base, baseVide());
  }
});

test('code bien formé mais absent : 403, table non créée', () => {
  for (const action of ['lire', 'fusionner', 'effacer']) {
    const r = appeler({ action, code: 'AAAA-AAAA-AAAA', etat: etatInitial('2026-12-01') });
    assert.deepEqual([r.statut, r.corps, r.ecritures, r.suppressions, r.creations], [403, { ok: false, erreur: 'inconnu' }, 0, 0, 0], action);
    assert.deepEqual(r.base, baseVide());
  }
});

test('effacer est réservé au code test', () => {
  const maman = ligne('maman', appareil('2026-12-02', 'a'));
  for (const code of [CODE_M, CODE_F]) {
    const base = baseAvec({ ...maman });
    const r = appeler({ action: 'effacer', code }, base);
    assert.deepEqual([r.statut, r.corps, r.suppressions, r.creations], [400, { ok: false, erreur: 'requete' }, 0, 0]);
    assert.deepEqual(base.lignes, [maman]);
  }
});

test('lire sur une base vide : etat null, table créée, aucune ligne', () => {
  const r = appeler({ action: 'lire', code: CODE_M });
  assert.deepEqual([r.statut, r.corps, r.creations, r.ecritures], [200, { ok: true, etat: null }, 1, 0]);
  assert.deepEqual(r.base.lignes, []);
});

test('code saisi en minuscules avec espaces : accepté', () => {
  const r = appeler({ action: 'lire', code: 'k7qm 3xra p9td' });
  assert.deepEqual([r.statut, r.corps], [200, { ok: true, etat: null }]);
});

test('fusionner : une ligne par personne, rejoué n’écrit plus, table réutilisée', () => {
  const envoi = { action: 'fusionner', code: CODE_M, etat: appareil('2026-12-02', 'a') };
  const base = baseVide();
  const premier = appeler(envoi, base);
  assert.equal(premier.statut, 200);
  assert.deepEqual([premier.ecritures, premier.creations], [1, 1]);
  assert.equal(premier.chemin.at(-1), 'Repondre apres ecriture');
  assert.deepEqual(base.lignes.map((l) => l.personne), ['maman']);
  assert.equal(base.lignes[0].etat, JSON.stringify(fusionner(null, envoi.etat)));
  assert.deepEqual(premier.corps.etat, JSON.parse(base.lignes[0].etat));
  const second = appeler(envoi, base);
  assert.deepEqual([second.statut, second.ecritures, second.creations, second.corps], [200, 0, 0, premier.corps]);
  assert.equal(base.lignes.length, 1);
});

test('isolation : fusionner avec un code ne touche pas la ligne d’une autre personne', () => {
  const base = baseVide();
  appeler({ action: 'fusionner', code: CODE_M, etat: appareil('2026-12-02', 'a') }, base);
  const maman = { ...base.lignes[0] };
  appeler({ action: 'fusionner', code: CODE_F, etat: appareil('2026-12-03', 'b') }, base);
  assert.deepEqual(base.lignes.map((l) => l.personne), ['maman', 'fils']);
  assert.deepEqual(base.lignes[0], maman);
  assert.deepEqual(JSON.parse(base.lignes[1].etat).favoris, ['b']);
  assert.deepEqual(appeler({ action: 'lire', code: CODE_M }, base).corps.etat.favoris, ['a']);
});

test('lire une ligne vide ou illisible : etat null', () => {
  for (const contenu of ['', null, '{pas du json', '{"app":"autre"}']) {
    const r = appeler({ action: 'lire', code: CODE_M }, baseAvec({ personne: 'maman', etat: contenu }));
    assert.deepEqual([r.statut, r.corps, r.ecritures], [200, { ok: true, etat: null }, 0]);
  }
});

test('fusion trop grosse : 413, sans écriture', () => {
  const vues = (prefixe) => Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [`${prefixe}${i}`, '2026-12-01']));
  const stocke = { ...etatInitial('2026-12-01'), vues: vues('a') };
  const r = appeler({ action: 'fusionner', code: CODE_M, etat: { ...etatInitial('2026-12-01'), vues: vues('b') } }, baseAvec(ligne('maman', stocke)));
  assert.deepEqual([r.statut, r.corps, r.ecritures], [413, { ok: false, erreur: 'taille' }, 0]);
});

test('deux appareils : A, puis B, puis A', () => {
  const base = baseVide();
  let a = appareil('2026-12-02', 'a');
  let b = appareil('2026-12-03', 'b');
  const synchro = (etat) => fusionner(etat, appeler({ action: 'fusionner', code: CODE_M, etat }, base).corps.etat);
  a = synchro(a);
  b = synchro(b);
  a = synchro(a);
  assert.equal(JSON.stringify(a), base.lignes[0].etat);
  assert.equal(JSON.stringify(b), base.lignes[0].etat);
  assert.deepEqual(a.favoris, ['a', 'b']);
});

test('effacer avec le code test : supprime sa ligne seulement', () => {
  const base = baseVide();
  appeler({ action: 'fusionner', code: CODE_M, etat: appareil('2026-12-02', 'a') }, base);
  appeler({ action: 'fusionner', code: CODE_F, etat: appareil('2026-12-03', 'b') }, base);
  appeler({ action: 'fusionner', code: CODE_T, etat: appareil('2026-12-04', 'c') }, base);
  assert.equal(base.lignes.length, 3);
  const avant = base.lignes.filter((l) => l.personne !== 'test').map((l) => ({ ...l }));
  const r = appeler({ action: 'effacer', code: CODE_T }, base);
  assert.deepEqual([r.statut, r.corps, r.suppressions], [200, { ok: true, etat: null }, 1]);
  assert.deepEqual(base.lignes, avant);
  assert.deepEqual(appeler({ action: 'lire', code: CODE_T }, base).corps, { ok: true, etat: null });
});
