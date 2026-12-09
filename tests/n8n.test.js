import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readFileSync as lireFichier, existsSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normaliserCode } from '../app/js/synchro.js';
import { construireWorkflow } from '../scripts/workflow.js';
import { simuler, baseVide } from './simulateur-n8n.js';
import { completerCodes, liens, tableDesCodes, generer, resumer, tester, genererCode } from '../scripts/n8n.js';

const MOTIF = /[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}/;
let n = 0;
const gen = () => `${'ABCDEFGH'[n % 8].repeat(4)}-${String(2 + (n++ % 8)).repeat(4)}-JKMN`; // codes valides et distincts

test('genererCode : forme valide et tirage différent', () => {
  const a = genererCode();
  assert.equal(normaliserCode(a), a);
  assert.notEqual(a, genererCode());
});

test('completerCodes : maman, fils et test, valides et différents', () => {
  const c = completerCodes({}, gen);
  assert.deepEqual(Object.keys(c).sort(), ['fils', 'maman', 'test']);
  const codes = Object.values(c).map((x) => x.code);
  for (const code of codes) assert.equal(normaliserCode(code), code);
  assert.equal(new Set(codes).size, 3);
  assert.deepEqual(c.maman, { code: c.maman.code, ...liens(c.maman.code) });
  assert.deepEqual(Object.keys(c.test), ['code']); // le code de test n'a pas de lien
});

test('completerCodes : garde l’existant, n’ajoute que le manquant, idempotent', () => {
  const c = completerCodes({ maman: { code: 'ABCD-EFGH-JKMN' } }, gen);
  assert.equal(c.maman.code, 'ABCD-EFGH-JKMN');
  assert.ok(c.fils && c.test);
  assert.deepEqual(completerCodes(c, () => assert.fail('aucun nouveau code attendu')), c);
});

test('completerCodes : refus', () => {
  const ok = 'ABCD-EFGH-JKMN';
  assert.throws(() => completerCodes({ Maman: { code: ok } }, gen), /personne/);
  assert.throws(() => completerCodes({ 'a b': { code: ok } }, gen), /personne/);
  assert.throws(() => completerCodes({ maman: { code: 'abc' } }, gen), /code/);
  assert.throws(() => completerCodes({ maman: { code: ok }, fils: { code: ok } }, gen), /même code/);
  assert.throws(() => completerCodes({ maman: { code: ok }, test: { code: ok } }, gen), /même code/);
});

test('liens', () => {
  assert.deepEqual(liens('ABCD-EFGH-JKMN'), {
    lien: 'https://link9768.github.io/piano-coach/#code=ABCD-EFGH-JKMN',
    lienLocal: 'http://localhost:8765/#code=ABCD-EFGH-JKMN',
  });
});

test('tableDesCodes : { code: personne }, test compris', () => {
  const c = completerCodes({}, gen);
  assert.deepEqual(tableDesCodes(c), { [c.maman.code]: 'maman', [c.fils.code]: 'fils', [c.test.code]: 'test' });
});

test('resumer : comptes seulement', () => {
  assert.deepEqual(resumer(null), { etapes: 0, acquises: 0, vues: 0, jours: 0, favoris: 0 });
  const etat = {
    etapes: { a: { acquis: true }, b: { acquis: false } }, vues: { x: 'd', y: 'd', z: 'd' }, jours: ['d'], favoris: ['x', 'y'],
  };
  assert.deepEqual(resumer(etat), { etapes: 2, acquises: 1, vues: 3, jours: 1, favoris: 2 });
});

test('generer : écrit les deux fichiers locaux, relancé ne change rien', () => {
  const racine = mkdtempSync(join(tmpdir(), 'pc-'));
  try {
    const r1 = generer({ racine, estIgnore: () => true, generer: gen });
    const codes = JSON.parse(lireFichier(join(racine, 'codes.local.json'), 'utf8'));
    const importe = JSON.parse(lireFichier(join(racine, 'n8n', 'piano-coach-sync.local.json'), 'utf8'));
    assert.deepEqual(Object.keys(codes).sort(), ['fils', 'maman', 'test']);
    assert.deepEqual(importe, JSON.parse(JSON.stringify(construireWorkflow(tableDesCodes(codes)))));
    const texte = JSON.stringify(r1);
    for (const { code } of Object.values(codes)) assert.ok(!texte.includes(code), 'la sortie ne doit pas citer un code');
    const avant = lireFichier(join(racine, 'codes.local.json'), 'utf8');
    generer({ racine, estIgnore: () => true, generer: () => assert.fail('aucun code à créer') });
    assert.equal(lireFichier(join(racine, 'codes.local.json'), 'utf8'), avant);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
});

test('generer : refuse d’écrire si git n’ignore pas les fichiers', () => {
  const racine = mkdtempSync(join(tmpdir(), 'pc-'));
  try {
    assert.throws(() => generer({ racine, estIgnore: () => false, generer: gen }), /ignor/);
    assert.equal(existsSync(join(racine, 'codes.local.json')), false);
    assert.equal(existsSync(join(racine, 'n8n')), false);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
});

// --- aller-retour réel contre un faux webhook (le workflow simulé derrière un vrai serveur HTTP) ---

async function avecFauxWebhook(workflow, fonction) {
  const base = baseVide();
  const origines = ['https://link9768.github.io', 'http://localhost:8765'];
  const serveur = createServer((req, rep) => {
    const origine = req.headers.origin;
    const entetes = origine ? { 'Access-Control-Allow-Origin': origines.includes(origine) ? origine : origines[0] } : {};
    if (req.method === 'OPTIONS') return rep.writeHead(204, entetes).end();
    let texte = '';
    req.on('data', (morceau) => { texte += morceau; });
    req.on('end', () => {
      const r = simuler(workflow, JSON.parse(texte), base);
      rep.writeHead(r.statut, { ...entetes, 'Content-Type': 'application/json' }).end(JSON.stringify(r.corps));
    });
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  try {
    return await fonction(`http://127.0.0.1:${serveur.address().port}/webhook/piano-coach-sync`, base);
  } finally {
    await new Promise((ok) => serveur.close(ok));
  }
}

const CODES = { 'MMMM-2222-3333': 'maman', 'FFFF-4444-5555': 'fils', 'K7QM-3XRA-P9TD': 'test' };

test('tester : aller-retour complet, sans toucher aux autres personnes', async () => {
  await avecFauxWebhook(construireWorkflow(CODES), async (url, base) => {
    const maman = { personne: 'maman', etat: '{"x":1}' };
    base.tables.pianocoach_progres = { id: 't1', name: 'pianocoach_progres' };
    base.lignes.push({ ...maman });
    const etapes = await tester(url, 'K7QM-3XRA-P9TD', { pause: 0 });
    assert.ok(etapes.length >= 8);
    assert.deepEqual(etapes.filter((e) => !e.ok), []);
    assert.deepEqual(base.lignes, [maman]); // la ligne test est effacée, celle de maman intacte
  });
});

test('tester : s’arrête au premier KO (code absent du workflow)', async () => {
  const sansTest = { 'MMMM-2222-3333': 'maman' };
  await avecFauxWebhook(construireWorkflow(sansTest), async (url) => {
    const etapes = await tester(url, 'K7QM-3XRA-P9TD', { pause: 0 });
    assert.equal(etapes.at(-1).ok, false);
    assert.equal(etapes.filter((e) => !e.ok).length, 1);
  });
});

test('tester : un webhook injoignable donne un KO, pas une exception', async () => {
  const etapes = await tester('http://127.0.0.1:9/webhook/x', 'K7QM-3XRA-P9TD', { pause: 0, essais: 2 });
  assert.equal(etapes.at(-1).ok, false);
});

test('le script ne contient ni clé API ni chemin vers un autre projet', () => {
  const source = readFileSync(new URL('../scripts/n8n.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /N8N_API_KEY|\.mcp\.json|N8N consultant|X-N8N-API-KEY/i);
  assert.doesNotMatch(source.replaceAll('AAAA-AAAA-AAAA', ''), MOTIF); // seul le code inconnu fictif est admis
});
