import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliserFr, nettoyerTitre, estPiano, PLAYLISTS_FR, classerVideoFr } from '../scripts/regles-fr.js';

const contexte = { shorts: new Set(['ID_SHORT']), lives: new Set(['ID_LIVE']) };
const classer = (titre, prof, playlists = [], extra = {}, override) =>
  classerVideoFr({ id: 'x', titre, duree: 600, playlists, ...extra }, prof, contexte, override);

test('normalisation française : minuscules, sans accent ni emoji', () => {
  assert.equal(normaliserFr('Apprendre à lire les NOTES 🎹 (Lecture de partition)'),
    'apprendre a lire les notes (lecture de partition)');
});

test('titre nettoyé : sans emoji, casse conservée', () => {
  const cas = [
    ['🎹Leçon Piano Grands Débutants - Tuto facile (Episode 2) - Eric Legaud Prof de piano',
      'Leçon Piano Grands Débutants - Tuto facile (Episode 2) - Eric Legaud Prof de piano'],
    ['Apprends : All I Want For Christmas is You de Mariah Carrey 🎅🏻💖🎄☃️', 'Apprends : All I Want For Christmas is You de Mariah Carrey'],
    ['Tuto : LES ARISTOCHATS “Gammes et Arpèges” 🐈‍⬛🐈', 'Tuto : LES ARISTOCHATS “Gammes et Arpèges”'],
    ['Les 4 accords magiques au piano', 'Les 4 accords magiques au piano'],
    // pas d'espace orpheline dans les parenthèses
    ['Le morceau (et un morceau magnifique 🙂)', 'Le morceau (et un morceau magnifique)'],
  ];
  for (const [brut, propre] of cas) assert.equal(nettoyerTitre(brut), propre);
});

test('piano seulement : décidé sur le titre brut, doute = non', () => {
  for (const t of [
    '🎹 Un arpège piano éblouissant ! 😎 Augmente ta technique facilement',
    "Mother's journey (Yann Tiersen) - Tuto Piano",
    'Comme un boomerang (Gainsbourg) - Piano Débutants - (Episode 4) - Part 2/2',
  ]) assert.equal(estPiano(t), true, t);
  for (const t of [
    'Heart of Gold (Neil Young) - Tuto Guitare Facile Eric Legaud',
    'Sex machine (James Brown) - Tuto guitare ET piano, funk electric lesson',
    '🎹🎸Bella Ciao (Casa de Papel Soundtrack/Thomas Fersen) - Tuto Guitare + Melodica',
    '🏆Bob Marley (Jamming) - Tuto Guitare + Piano + Basse - (Apprendre à jouer en groupe)',
    'Lady Madonna (Beatles) - Tutoriel Piano & Guitare (Part 2/2)',
    'IMAGINE (John Lennon) - UKULELE Lesson - COVER & Easy TUTORIAL',
    'Heart of Gold (Neil Young) - Tuto Harmonica Facile',
    'Dès que le vent soufflera (Renaud) - Tuto carte postale Normandie',
  ]) assert.equal(estPiano(t), false, t);
});

// [titre réel, prof, playlists réelles, type, niveau]
const CLASSEMENT = [
  ['Apprendre le piano - Leçon n°1 pour débutant 🎹', 'pianoenligne', [], 'posture', 'debutant'],
  ['6 arpèges simples & plaisants à jouer pour les pianistes débutants', 'pianoenligne', [], 'arpeges', 'debutant'],
  ['Comment jouer en arpèges ? (guide complet pour débutants) 🎹', 'pianoenligne', [], 'arpeges', 'debutant'],
  ['5 arpèges impressionnants que tout le monde peut jouer 🌟', 'pianoenligne', [], 'arpeges', 'debutant'],
  ['Apprenez TOUTES les gammes majeures au piano', 'pianoenligne', ['Théorie musicale', 'Débutant'], 'gammes', 'debutant'],
  ['Les 4 accords magiques au piano', 'pianoenligne', ['Débutant'], 'accords', 'debutant'],
  ['Apprendre à lire les notes de musique (Lecture de partition)', 'pianoenligne', [], 'lecture', 'debutant'],
  ['Indépendance des mains au piano : 3 exercices pour débutants', 'pianoenligne', [], 'technique', 'debutant'],
  ['Comment utiliser le métronome pour améliorer son rythme ?', 'pianoenligne', [], 'rythme', 'intermediaire'],
  ['Apprenez votre premier morceau au piano 🎹', 'pianoenligne', [], 'morceaux', 'debutant'],
  ['Tutoriel Piano : Joyeux Anniversaire 🎂 (débutant + version avancée)', 'pianoenligne', [], 'morceaux', 'intermediaire'],
  ['Comment jouer un blues au piano ?', 'pianoenligne', [], 'styles', 'intermediaire'],
  ["Apprendre à reconnaitre les notes à l'oreille (oreille relative)", 'pianoenligne', ['Débutant'], 'theorie', 'debutant'],
  ['Introduction aux MODES (Dorien, Phrygien, Lydien, Myxolidien...)', 'pianoenligne', [], 'theorie', 'intermediaire'],
  ['Ton 1er COURS de piano, pour jouer IMMEDIATEMENT', 'grandouvert', [], 'posture', 'debutant'],
  ['5 morceaux très simples pour briller en public 😎 (Piano débutant)', 'grandouvert', [], 'morceaux', 'debutant'],
  ['Les 3 arpèges ESSENTIELS et très PLAISANTS à jouer 👌🏻🎵', 'grandouvert', [], 'arpeges', 'intermediaire'],
  ['Tuto Bohemian Rhapsody de Queen au Piano (niveau 1 à 5)', 'grandouvert', [], 'morceaux', 'intermediaire'],
  ["Solfège : 5 astuces MAGIQUES que j'aurais aimé connaître dès le début", 'grandouvert', [], 'lecture', 'debutant'],
  ['Apprends 4 rythmes qui claquent pour passer au niveau supérieur', 'grandouvert', [], 'rythme', 'intermediaire'],
  ["L'Indépendance des Mains : tout ce que tu dois savoir pour la maitriser", 'grandouvert', ['Je réponds aux meilleures questions de mes Pianistes'], 'technique', 'intermediaire'],
  ['APPRENDS LE PIANO : Le Guide Complet 🎹', 'grandouvert', [], 'posture', 'debutant'],
  ['🎹 Apprendre à jouer du Piano - Leçon Débutants Facile, Tuto Musique (Episode 1)', 'legaud', [], 'posture', 'debutant'],
  ['🎹 Un arpège piano éblouissant ! 😎 Augmente ta technique facilement', 'legaud', ['Piano Tutoriels'], 'arpeges', 'debutant'],
  ['🎹La Panthère Rose (H.Mancini) - Tuto piano indispensable débutants', 'legaud', [], 'morceaux', 'debutant'],
  ['🎹 JOHN LENNON (Imagine) - TUTO Piano Très FACILE - Tonalité originale en Do (C)', 'legaud', [], 'morceaux', 'debutant'],
  ['🎹 THE WALKING DEAD (Piano Theme) - COVER & TUTO - The Ones Who Live #ocs', 'legaud', [], 'morceaux', 'intermediaire'],
  ['🎹 U2 - With Or Without You - COVER & TUTO PIANO de la Rentrée 🔥', 'legaud', [], 'morceaux', 'intermediaire'],
  ['Comme un boomerang (Gainsbourg) - Piano Débutants - (Episode 4) - Part 2/2', 'legaud', [], 'morceaux', 'debutant'],
  ['🎹The Haunting of Hill House Music - Theme Piano Cover + Tutorial (How to play) OST Netflix', 'legaud', ['Piano Tutoriels'], 'morceaux', 'intermediaire'],
  ["🎹Bohemian Rhapsody (Queen) - Piano Tuto Part 3, attention ça dépote !", 'legaud', [], 'morceaux', 'intermediaire'],
];

test('classement : type et niveau sur de vrais titres', () => {
  for (const [titre, prof, playlists, type, niveau] of CLASSEMENT) {
    const r = classer(titre, prof, playlists);
    assert.deepEqual([r.garder, r.type, r.niveau], [true, type, niveau], `${titre} (${r.raison ?? ''})`);
    assert.equal(r.titreFr, nettoyerTitre(titre));
  }
});

test('exclusions sur de vrais titres', () => {
  const cas = [
    ['pianoenligne', 'Quel piano acheter pour débuter en 2026 ? (piano numérique entre 0 et 1000€)', 'materiel'],
    ['pianoenligne', "Je réagis à vos vidéos (et c'est top)", 'divertissement'],
    ['pianoenligne', 'Apprendre la batterie en 30 jours (défi)', 'divertissement'],
    ['grandouvert', 'Test COMPLET du YAMAHA P-145 (anciennement P45) : tout ce que tu dois savoir se trouve ici 😊', 'materiel'],
    ['grandouvert', 'Mad World - Gary Jules (piano cover)', 'concert'],
    ['grandouvert', 'BLIND TEST : Musiques de FILMS', 'divertissement'],
    ['grandouvert', 'IMPROVISATION - La Tempête', 'concert'],
    ['legaud', 'Heart of Gold (Neil Young) - Tuto Guitare Facile Eric Legaud', 'pas-piano'],
    ['legaud', '🎹 GNOSSIENNE n°3 (Erik Satie) - PIANO COVER par Erik Legaud', 'concert'],
    ['legaud', 'Piano Débutants Vol.2 - Méthode vidéo Galago enfin dispo ! :D', 'hors-cours'],
    ['legaud', '🎹Quel clavier choisir quand on débute le piano ? Test 2019 chez Paul Beuscher', 'materiel'],
    ['legaud', '🎹Prelude n°1 in C - (BACH) - Piano Cover/Tutorial Teaser', 'hors-cours'],
  ];
  for (const [prof, titre, raison] of cas) assert.deepEqual(classer(titre, prof), { garder: false, raison }, titre);
  assert.equal(classer('Une jolie vidéo au piano', 'grandouvert', ['Mes Improvisations au Piano']).raison, 'playlist-divertissement');
});

test('shorts et directs : onglet ou durée', () => {
  const titre = 'Les 4 accords magiques au piano';
  assert.equal(classer(titre, 'pianoenligne', [], { id: 'ID_SHORT' }).raison, 'short');
  assert.equal(classer(titre, 'pianoenligne', [], { duree: 58 }).raison, 'short');
  assert.equal(classer(titre, 'pianoenligne', [], { id: 'ID_LIVE' }).raison, 'direct');
});

test('corrections manuelles', () => {
  const guitare = 'Heart of Gold (Neil Young) - Tuto Guitare Facile Eric Legaud';
  assert.equal(classer('Les 4 accords magiques au piano', 'pianoenligne', [], {}, { exclure: true }).raison, 'override');
  assert.deepEqual(classer(guitare, 'legaud', [], {}, { exclure: false, type: 'morceaux' }),
    { garder: true, niveau: 'debutant', type: 'morceaux', titreFr: guitare });
  assert.throws(() => classer('Bonjour', 'pianoenligne', [], {}, { exclure: false }), /type/);
  assert.equal(classer('🎹 Les 4 accords magiques', 'pianoenligne', [], {}, { titreFr: 'Mon titre' }).titreFr, 'Mon titre');
});

test('playlists : chaque clé est déjà normalisée', () => {
  assert.deepEqual(Object.keys(PLAYLISTS_FR).sort(), ['grandouvert', 'legaud', 'pianoenligne']);
  for (const listes of Object.values(PLAYLISTS_FR)) {
    for (const cle of Object.keys(listes)) assert.equal(normaliserFr(cle), cle);
  }
});

test('relecture : un tuto de morceau reste un morceau', () => {
  for (const titre of [
    'Apprends Ninao de Gims : Tuto facile grâce à des techniques précises',
    'TUTO : Hallelujah - Leonard Cohen (version intégrale + voix main droite)',
    "TUTO : CA C'EST VRAIMENT TOI de Téléphone (parfait pour travailler tes deux mains)",
    'TUTO : GREASE Summer Nights (technique Question-Réponse !)',
    'TUTO : LiLi (U-turn) - Aaron (émotion garantie !)',
    'Apprends 5 MAGNIFIQUES intros EMOTIONNELLES au piano (top 5 + partition)',
    "Apprends un MORCEAU DRAMATIQUE et PLEIN D'EMOTIONS au Piano (style musique de film 🎬)",
  ]) assert.equal(classer(titre, 'grandouvert').type, 'morceaux', titre);
  // sans morceau à apprendre, le sujet l'emporte toujours
  assert.equal(classer('TUTO : Joue avec EXPRESSIVITÉ au Piano (pour augmenter ton niveau)', 'grandouvert').type, 'theorie');
});

test('relecture : « Rocket Man » n’est pas du rock, « sans solfège » n’est pas de la lecture', () => {
  assert.equal(classer('🎹ELTON JOHN (Song for Guy) - Piano Pop TUTO Facile Rocket Man', 'legaud').type, 'morceaux');
  assert.equal(classer('🎹 PIANO ROCK au NEW NOTE - Tuto Facile Débutants à la LITTLE RICHARDS', 'legaud').type, 'styles');
  assert.equal(classer('JOUE 3 CHANSONS FACILES en 5 min au PIANO ⏱️ (sans solfège)', 'grandouvert').type, 'morceaux');
});
