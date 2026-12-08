import { test } from 'node:test';
import assert from 'node:assert/strict';
import { basculerProfs, entrelacer } from '../app/js/filtres.js';

const ORDRE = ['pianote', 'pianoenligne', 'grandouvert', 'legaud'];
const FRANCAIS = ['pianoenligne', 'grandouvert', 'legaud'];

test('ajouter les trois français, puis retirer Pianote', () => {
  const tous = basculerProfs(['pianote'], FRANCAIS, ORDRE);
  assert.deepEqual(tous, ORDRE);
  assert.deepEqual(basculerProfs(tous, ['pianote'], ORDRE), FRANCAIS);
});

test('la sélection n’est jamais vide', () => {
  assert.deepEqual(basculerProfs(['pianote'], ['pianote'], ORDRE), ['pianote']);
  assert.deepEqual(basculerProfs(FRANCAIS, FRANCAIS, ORDRE), FRANCAIS);
});

test('l’ordre du catalogue est conservé', () => {
  assert.deepEqual(basculerProfs(['pianote'], ['legaud'], ORDRE), ['pianote', 'legaud']);
  assert.deepEqual(basculerProfs(['legaud'], ['pianote'], ORDRE), ['pianote', 'legaud']);
});

test('entrelacer : à tour de rôle par prof, sans modifier la liste', () => {
  const v = (id, prof) => (prof ? { id, prof } : { id });
  const liste = [v('p1', 'a'), v('p2', 'a'), v('p3', 'a'), v('f1', 'b'), v('f2', 'b')];
  const copie = structuredClone(liste);
  assert.deepEqual(entrelacer(liste).map((x) => x.id), ['p1', 'f1', 'p2', 'f2', 'p3']);
  assert.deepStrictEqual(liste, copie);
  const seul = [v('a', 'x'), v('b', 'x')];
  assert.deepEqual(entrelacer(seul), seul);
  // sans prof = Pianote
  assert.deepEqual(entrelacer([v('a'), v('b', 'pianote'), v('c', 'legaud')]).map((x) => x.id), ['a', 'c', 'b']);
  assert.deepEqual(entrelacer([]), []);
});
