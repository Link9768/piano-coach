import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choisirPiste, optionsLecteur } from '../app/js/lecteur.js';

const FR = { languageCode: 'fr', languageName: 'Français' };
const traductions = [{ languageCode: 'es', languageName: 'Espagnol' }, FR];

test('une piste française existe : elle est choisie telle quelle', () => {
  const fr = { languageCode: 'fr', kind: '' };
  assert.equal(choisirPiste([{ languageCode: 'en' }, fr], traductions), fr);
  const ca = { languageCode: 'fr-CA' };
  assert.equal(choisirPiste([{ languageCode: 'de' }, ca], traductions), ca);
});

test('anglais automatique seulement : traduction vers le français', () => {
  assert.deepEqual(choisirPiste([{ languageCode: 'en', kind: 'asr' }], traductions),
    { languageCode: 'en', kind: 'asr', translationLanguage: FR });
});

test('une vraie piste est préférée à l’automatique', () => {
  const pistes = [{ languageCode: 'en', kind: 'asr' }, { languageCode: 'en', kind: '' }];
  assert.equal(choisirPiste(pistes, traductions).kind, '');
});

test('liste de traductions vide ou absente', () => {
  for (const t of [[], undefined]) {
    assert.deepEqual(choisirPiste([{ languageCode: 'en' }], t).translationLanguage, { languageCode: 'fr' });
  }
});

test('aucune piste : null', () => {
  assert.equal(choisirPiste([], traductions), null);
  assert.equal(choisirPiste(undefined, traductions), null);
});

test('les arguments ne sont pas modifiés', () => {
  const pistes = [{ languageCode: 'en', kind: 'asr' }];
  const copie = structuredClone([pistes, traductions]);
  choisirPiste(pistes, traductions);
  assert.deepStrictEqual([pistes, traductions], copie);
});

test('options du lecteur : sous-titres français pour Pianote seulement', () => {
  const origin = 'http://localhost:8765';
  assert.deepEqual(optionsLecteur({ sousTitres: true, origin }),
    { cc_load_policy: 1, cc_lang_pref: 'fr', hl: 'fr', rel: 0, playsinline: 1, origin });
  assert.deepEqual(optionsLecteur({ sousTitres: false, origin }), { hl: 'fr', rel: 0, playsinline: 1, origin });
});
