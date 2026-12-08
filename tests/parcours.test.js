// Vérifie les vrais fichiers de l'application.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TYPES, NIVEAUX } from '../scripts/regles.js';
import { estPiano, normaliserFr, PLAYLISTS_FR } from '../scripts/regles-fr.js';

const lire = (p) => JSON.parse(readFileSync(new URL(`../app/data/${p}`, import.meta.url), 'utf8'));
const parcours = () => lire('parcours.json').modules;
const catalogue = () => lire('catalogue.json');
const etapes = () => parcours().flatMap((m) => m.etapes);
const unique = (liste) => assert.deepEqual(liste.filter((x, i) => liste.indexOf(x) !== i), []);

test('10 modules, 30 à 45 étapes, 2 à 5 par module', () => {
  assert.equal(parcours().length, 10);
  assert.ok(etapes().length >= 30 && etapes().length <= 45);
  for (const m of parcours()) assert.ok(m.etapes.length >= 2 && m.etapes.length <= 5, m.id);
});

test('identifiants uniques, vidéos jamais en double', () => {
  unique(parcours().map((m) => m.id));
  unique(etapes().map((e) => e.id));
  unique(etapes().map((e) => e.videoId));
});

test('chaque prérequis désigne un module placé avant', () => {
  const vus = new Set();
  for (const m of parcours()) {
    for (const p of m.prerequis) assert.ok(vus.has(p), `${m.id} -> ${p}`);
    vus.add(m.id);
  }
});

test('textes présents, minutes entre 5 et 30', () => {
  for (const m of parcours()) for (const t of [m.titre, m.description, m.icone]) assert.ok(t?.trim(), m.id);
  for (const e of etapes()) {
    assert.ok(e.titre?.trim() && e.consigne?.trim(), e.id);
    assert.ok(Number.isInteger(e.minutes) && e.minutes >= 5 && e.minutes <= 30, e.id);
  }
});

test('vidéos présentes au catalogue, de niveau débutant (sauf la passerelle m10)', () => {
  const videos = new Map(catalogue().videos.map((v) => [v.id, v]));
  for (const m of parcours()) {
    for (const e of m.etapes) {
      assert.ok(videos.has(e.videoId), `${e.id} : ${e.videoId} absente du catalogue`);
      assert.equal(videos.get(e.videoId).niveau, m.id === 'm10' ? 'intermediaire' : 'debutant', e.id);
    }
  }
});

test('catalogue : types et niveaux valides, sans doublon', () => {
  const { videos } = catalogue();
  const types = new Set(TYPES.map((t) => t.id));
  const niveaux = new Set(NIVEAUX.map((n) => n.id));
  unique(videos.map((v) => v.id));
  for (const v of videos) assert.ok(types.has(v.type) && niveaux.has(v.niveau), v.id);
});

test('catalogue : chaque vidéo débutant a un titre français', () => {
  assert.deepEqual(catalogue().videos.filter((v) => v.niveau === 'debutant' && !v.titreFr).map((v) => v.id), []);
});

test('catalogue : au moins 60 débutant, dont 5 en arpèges, gammes et accords', () => {
  const debutant = catalogue().videos.filter((v) => v.niveau === 'debutant');
  assert.ok(debutant.length >= 60);
  for (const type of ['arpeges', 'gammes', 'accords']) {
    assert.ok(debutant.filter((v) => v.type === type).length >= 5, type);
  }
});

test('catalogue : « vf » est absent ou vrai, jamais faux', () => {
  assert.deepEqual(catalogue().videos.filter((v) => 'vf' in v && v.vf !== true).map((v) => v.id), []);
});

const FRANCAIS = ['pianoenligne', 'grandouvert', 'legaud'];
const francaises = () => catalogue().videos.filter((v) => FRANCAIS.includes(v.prof));

test('catalogue : les quatre profs, et chaque vidéo en a un', () => {
  const { profs, videos } = catalogue();
  assert.deepEqual(profs.map((p) => [p.id, p.langue]),
    [['pianote', 'en'], ['pianoenligne', 'fr'], ['grandouvert', 'fr'], ['legaud', 'fr']]);
  const ids = new Set(profs.map((p) => p.id));
  assert.deepEqual(videos.filter((v) => !ids.has(v.prof)).map((v) => v.id), []);
});

test('catalogue : assez de vidéos par prof français', () => {
  const seuils = { pianoenligne: [130, 35], grandouvert: [160, 35], legaud: [80, 25] };
  for (const [prof, [total, debutant]] of Object.entries(seuils)) {
    const siennes = catalogue().videos.filter((v) => v.prof === prof);
    assert.ok(siennes.length >= total, `${prof} : ${siennes.length}`);
    assert.ok(siennes.filter((v) => v.niveau === 'debutant').length >= debutant, `${prof} débutant`);
  }
  assert.ok(francaises().filter((v) => v.niveau === 'debutant' && v.type === 'arpeges').length >= 3);
});

test('catalogue : Éric Legaud, piano seulement', () => {
  assert.deepEqual(catalogue().videos.filter((v) => v.prof === 'legaud' && !estPiano(v.titre)).map((v) => v.titre), []);
});

test('catalogue : ni voix « vf » ni emoji dans les titres français', () => {
  assert.deepEqual(francaises().filter((v) => v.vf).map((v) => v.id), []);
  assert.deepEqual(francaises().filter((v) => /\p{Extended_Pictographic}/u.test(v.titreFr)).map((v) => v.titreFr), []);
});

test('parcours : uniquement des vidéos Pianote', () => {
  const videos = new Map(catalogue().videos.map((v) => [v.id, v]));
  assert.deepEqual(etapes().filter((e) => videos.get(e.videoId)?.prof !== 'pianote').map((e) => e.id), []);
});

test('playlists des profs français : toutes déclarées', () => {
  for (const prof of FRANCAIS) {
    const { playlists } = JSON.parse(readFileSync(new URL(`../data/brut/collecte-${prof}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(playlists.map((p) => p.titre).filter((t) => !PLAYLISTS_FR[prof][normaliserFr(t)]), [], prof);
  }
});
