import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actionFleche, PAS } from '../app/js/clavier.js';

const touche = (key, plus = {}) => ({ key, target: { tagName: 'DIV' }, ...plus });

test('flèches : 5 secondes en arrière ou en avant, comme le lecteur YouTube', () => {
  assert.equal(PAS, 5);
  for (const target of [{ tagName: 'BUTTON' }, { tagName: 'DIV' }, { tagName: 'BODY' }]) {
    assert.equal(actionFleche(touche('ArrowLeft', { target })), -5);
    assert.equal(actionFleche(touche('ArrowRight', { target })), 5);
  }
});

test('flèches ignorées pendant une saisie', () => {
  for (const target of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { tagName: 'DIV', isContentEditable: true }]) {
    assert.equal(actionFleche(touche('ArrowLeft', { target })), 0);
  }
});

test('flèches ignorées avec une touche de modification ou déjà traitées', () => {
  for (const mod of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey', 'defaultPrevented']) {
    assert.equal(actionFleche(touche('ArrowRight', { [mod]: true })), 0, mod);
  }
});

test('les autres touches ne sont pas prises', () => {
  for (const key of ['ArrowUp', 'ArrowDown', ' ', 'a']) assert.equal(actionFleche(touche(key)), 0, key);
});
