import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classerVideo, normaliser, TYPES, NIVEAUX } from '../scripts/regles.js';

const contexte = { shorts: new Set(['ID_SHORT']), lives: new Set(['ID_LIVE']) };
const classer = (titre, playlists = [], extra = {}, override) =>
  classerVideo({ id: 'x', titre, duree: 600, playlists, ...extra }, contexte, override);

test('normaliser : minuscules, guillemets droits, sans emoji, espaces réduits', () => {
  assert.equal(normaliser('How To Play “Mad  World”  🎹 You’re'), 'how to play "mad world" you\'re');
});

test('listes des types et des niveaux', () => {
  assert.equal(TYPES.length, 10);
  assert.deepEqual(NIVEAUX.map((n) => n.id), ['debutant', 'intermediaire', 'avance']);
});

const CAS = [
  ['How To Play Piano (Beginner Piano Lesson)', 'posture', 'debutant'],
  ['Arpeggios 101 (Beginner Piano Lesson)', 'arpeges', 'debutant'],
  ['3 Essential Arpeggios (Beginner Piano Lesson)', 'arpeges', 'debutant'],
  ['5 Levels Of Piano Arpeggios (Beginner To Pro)', 'arpeges', 'intermediaire'],
  ['5 Levels Of The Blues Scale (Piano Lesson)', 'gammes', 'intermediaire'],
  ['Jordan Rudess Teaches How To Play Scales FASTER🔥', 'gammes', 'avance'],
  ['How To Actually Play The Blues Scale On Piano (How To Solo On The Piano)', 'gammes', 'intermediaire'],
  ['Piano Chords for Beginners (Play Any Chord)', 'accords', 'debutant'],
  ['Piano Reharmonization ft Anomalie (Piano Lesson)🔥', 'accords', 'avance'],
  ['How to Read Notes The EASY Way You Weren’t Taught', 'lecture', 'debutant'],
  ['Understanding Time Signatures in Music ⏰', 'rythme', 'intermediaire'],
  ['How To Use a Metronome (Piano Practice Tips)', 'rythme', 'debutant', ['Beginner Piano Lessons']],
  ['Play Any Song By Ear in 3 Simple Steps (Piano Lesson)', 'theorie', 'debutant'],
  ['4 Easy Songs For Beginners (Piano Tutorial)', 'morceaux', 'debutant'],
  ['How to play River Flows In You by Yiruma 🎹 (Beginner Piano Tutorial)', 'morceaux', 'debutant'],
  ['How To Play "Mad World" Gary Jules version (Beginner Piano Tutorial)', 'morceaux', 'debutant'],
  ['Blues Piano 101 (Beginner Piano Lesson)', 'styles', 'debutant'],
  ['Left Hand Accompaniment 101 (Beginner Piano Lesson)', 'technique', 'debutant'],
  ['Piano Exercises For Both Hands Together 2022 (Beginner Piano Lesson)', 'technique', 'debutant'],
  ['From OK To AMAZING On The Piano', 'arpeges', 'intermediaire', ['Arpeggios & Riffs']],
  // erreurs relevées à la relecture du catalogue réel
  ['The Best Piano Technical Exercise (Multi-Octave Scales)', 'gammes', 'intermediaire'],
  ['How To Learn A Song On The Spot Ft. Frank Tedesco', 'morceaux', 'intermediaire'],
  ['How to play: Clair de Lune 🌕🎹 (Beginner piano lesson)', 'morceaux', 'debutant'],
  ['How To Play Canon In D For Beginners (Piano Tutorial with Sheet Music)', 'morceaux', 'debutant'],
  ['4 Easy & Beautiful Piano Pieces for Beginners', 'morceaux', 'debutant'],
  ['Learn Piano In 5 Days (Beginner Piano Lesson)', 'posture', 'debutant'],
  ['Getting Started On Piano - Piano Lessons (Pianote)', 'posture', 'debutant'],
  ['Cut Time 101 (Beginner Piano Lesson)', 'rythme', 'debutant'],
  ['The Perfect Piano Routine for Beginners (3 Easy Steps)', 'technique', 'debutant'],
  ['How To Harmonize A Melody (Beginner Piano Lesson)', 'theorie', 'debutant'],
  ['Tango Piano 101 (Beginner Piano Lesson)', 'styles', 'debutant'],
];

for (const [titre, type, niveau, playlists] of CAS) {
  test(`classement : ${titre}`, () => {
    const r = classer(titre, playlists);
    assert.deepEqual({ garder: r.garder, type: r.type, niveau: r.niveau }, { garder: true, type, niveau });
  });
}

const EXCLUS = [
  ['Learn This Simple Piano Trick In 60 Seconds #Shorts', 'short'],
  ['Une vidéo courte', 'short', [], { duree: 58 }],
  ['Chords', 'short', [], { id: 'ID_SHORT' }],
  ['Chords', 'direct', [], { id: 'ID_LIVE' }],
  ['Professional Pianist Learns Rush E On The Spot', 'divertissement'],
  ['The Genius Of Stevie Wonder', 'analyse'],
  ['Let It Be: Overrated or Genius?!', 'analyse'],
  ['Live With Sangah Noona! Piano styles & techniques', 'direct'],
  ['Piano Chords In Action', 'playlist-divertissement', ['Performances']],
  ['Something Completely Different', 'non-classe'],
];

for (const [titre, raison, playlists, extra] of EXCLUS) {
  test(`exclusion ${raison} : ${titre}`, () => {
    assert.deepEqual(classer(titre, playlists, extra), { garder: false, raison });
  });
}

test('« live » à l’intérieur d’un mot ne suffit pas à exclure', () => {
  assert.equal(classer('Chords That Deliver').garder, true);
});

test('override exclure: true écarte une vidéo valide', () => {
  assert.equal(classer('Arpeggios 101', [], {}, { exclure: true }).garder, false);
});

test('override niveau change le niveau', () => {
  assert.equal(classer('Understanding Time Signatures', [], {}, { niveau: 'debutant' }).niveau, 'debutant');
});

test('override titreFr se retrouve dans la sortie', () => {
  assert.equal(classer('Arpeggios 101', [], {}, { titreFr: 'Les arpèges' }).titreFr, 'Les arpèges');
});

test('override exclure: false force une vidéo écartée, avec type et niveau', () => {
  const r = classer('The Genius Of Bach', [], {}, { exclure: false, type: 'theorie', niveau: 'avance' });
  assert.deepEqual({ garder: r.garder, type: r.type, niveau: r.niveau }, { garder: true, type: 'theorie', niveau: 'avance' });
});

test('override exclure: false sans type trouvable est une erreur', () => {
  assert.throws(() => classer('Something Completely Different', [], {}, { exclure: false }), /type/);
});
