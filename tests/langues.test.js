import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aVoixFrancaise, aInterroger } from '../scripts/langues.js';

const format = (vcodec, acodec, language) => ({ vcodec, acodec, language });

test('voix française : une piste audio seule en français', () => {
  assert.equal(aVoixFrancaise({ formats: [format('none', 'opus', 'en-US'), format('none', 'opus', 'fr-FR')] }), true);
  assert.equal(aVoixFrancaise({ formats: [format('none', 'mp4a', 'fr')] }), true);
});

test('une image en « fr » ou une piste sans son ne compte pas', () => {
  assert.equal(aVoixFrancaise({ formats: [format('avc1', 'none', 'fr')] }), false);
  assert.equal(aVoixFrancaise({ formats: [format('none', 'none', 'fr')] }), false);
  assert.equal(aVoixFrancaise({ formats: [format('none', 'opus', 'en')] }), false);
});

test('formats absents', () => {
  assert.equal(aVoixFrancaise({}), false);
});

test('à interroger : Pianote débutant et parcours, jamais les profs français', () => {
  const catalogue = { videos: [
    { id: 'el', prof: 'legaud', niveau: 'debutant' },
    { id: 'neuve', prof: 'pianote', niveau: 'debutant' },
    { id: 'connue', prof: 'pianote', niveau: 'debutant' },
    { id: 'inter', prof: 'pianote', niveau: 'intermediaire' },
  ] };
  const parcours = { modules: [{ etapes: [{ videoId: 'passerelle' }] }] };
  const connues = { connue: { vf: false } };
  assert.deepEqual(aInterroger(catalogue, parcours, connues, false), ['neuve', 'passerelle']);
  assert.deepEqual(aInterroger(catalogue, parcours, connues, true), ['neuve', 'connue', 'passerelle']);
});
