import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const chemin = (nom) => new URL(`../${nom}`, import.meta.url);
const lire = (nom) => readFileSync(chemin(nom), 'utf8');

test('pages.yml : tests puis publication du dossier app', () => {
  const yml = lire('.github/workflows/pages.yml');
  assert.match(yml, /push:\s*\{\s*branches:\s*\[main\]\s*\}/);
  assert.match(yml, /pages: write/);
  assert.match(yml, /id-token: write/);
  assert.match(yml, /path: app\b/);
  assert.ok(yml.indexOf('run: npm test') > 0);
  assert.ok(yml.indexOf('run: npm test') < yml.indexOf('upload-pages-artifact'));
  assert.ok(yml.indexOf('upload-pages-artifact') < yml.indexOf('deploy-pages'));
});

test('l’ancien déploiement VPS a disparu', () => {
  for (const nom of ['deploy', 'scripts/code.js', 'tests/deploiement.test.js', '.gitattributes']) {
    assert.equal(existsSync(chemin(nom)), false, nom);
  }
  const paquet = JSON.parse(lire('package.json'));
  assert.equal('code' in paquet.scripts, false);
  assert.equal(paquet.scripts.n8n, 'node scripts/n8n.js');
});

test('.gitignore : fichiers locaux ignorés, plus de deploy/', () => {
  const lignes = lire('.gitignore').split(/\r?\n/);
  assert.ok(lignes.includes('codes.local.json'));
  assert.ok(lignes.includes('n8n/piano-coach-sync.local.json'));
  assert.equal(lignes.some((l) => l.startsWith('deploy/')), false);
});

test('scripts Windows en ASCII pur', () => {
  for (const nom of ['scripts/serveur.ps1', 'Lancer Piano Coach.cmd']) {
    assert.doesNotMatch(lire(nom), /[^\x00-\x7F]/, nom);
  }
});

test('appli : webhook n8n en dur, synchro en https et sur localhost:8765, lien personnel', () => {
  const app = lire('app/js/app.js');
  assert.ok(app.includes("URL_SYNCHRO = 'https://n8n.srv1250642.hstgr.cloud/webhook/piano-coach-sync'"));
  assert.ok(app.includes('fetch(URL_SYNCHRO'));
  assert.doesNotMatch(app, /api\/sync/);
  assert.match(app, /SYNCHRO = location\.protocol === 'https:' \|\| location\.host === 'localhost:8765'/);
  assert.ok(app.includes('codeDuLien('));
});

test('origines CORS du webhook = Pages et le serveur local', () => {
  const workflow = JSON.parse(lire('n8n/piano-coach-sync.json'));
  const origines = workflow.nodes.find((n) => n.name === 'Webhook').parameters.options.allowedOrigins;
  assert.deepEqual(origines.split(','), ['https://link9768.github.io', 'http://localhost:8765']);
});
