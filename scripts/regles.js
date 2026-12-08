// Classement déterministe d'une vidéo à partir de son titre puis de ses playlists.
// Toute correction de règle s'accompagne d'un cas dans tests/regles.test.js.

export const TYPES = [
  { id: 'posture', libelle: 'Bien démarrer', sousTitre: 'Posture et clavier', icone: '🪑' },
  { id: 'lecture', libelle: 'Lire les notes', sousTitre: 'Lire une partition', icone: '🎼' },
  { id: 'rythme', libelle: 'Rythme', sousTitre: 'Garder le tempo', icone: '🥁' },
  { id: 'gammes', libelle: 'Gammes', sousTitre: 'Les notes à la suite', icone: '🎹' },
  { id: 'arpeges', libelle: 'Arpèges', sousTitre: 'Un accord, note après note', icone: '🌊' },
  { id: 'accords', libelle: 'Accords', sousTitre: 'Plusieurs notes ensemble', icone: '🎶' },
  { id: 'technique', libelle: 'Technique', sousTitre: 'Agilité des doigts', icone: '✋' },
  { id: 'theorie', libelle: 'Comprendre la musique', sousTitre: 'Oreille et théorie', icone: '👂' },
  { id: 'styles', libelle: 'Styles', sousTitre: 'Jazz, blues, gospel…', icone: '🎷' },
  { id: 'morceaux', libelle: 'Morceaux', sousTitre: 'Jouer de vrais airs', icone: '🎵' },
];

export const NIVEAUX = [
  { id: 'debutant', libelle: 'Débutant' },
  { id: 'intermediaire', libelle: 'Intermédiaire' },
  { id: 'avance', libelle: 'Avancé' },
];

// Playlists de la chaîne (titre normalisé). type : repli ; exclue : divertissement.
export const PLAYLISTS = {
  'beginner piano lessons': { debutant: true },
  'scales': { type: 'gammes' },
  'chords': { type: 'accords' },
  'arpeggios & riffs': { type: 'arpeges' },
  'piano technique': { type: 'technique' },
  'how to read music': { type: 'lecture' },
  'music theory': { type: 'theorie' },
  'play jazz, blues and gospel': { type: 'styles' },
  'play popular songs': { type: 'morceaux' },
  'play movie soundtracks': { type: 'morceaux' },
  'play christmas music (performances & tutorials)': { type: 'morceaux' },
  '101 tutorials': {},
  '5 levels series': {},
  'learns on the spot': { exclue: true },
  'hears for the first time': { exclue: true },
  'performances': { exclue: true },
  'the "genius of" series': { exclue: true },
};

export function normaliser(titre) {
  return titre
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[\p{Extended_Pictographic}️]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const EXCLUSIONS = [
  ['short', /#shorts?\b/],
  ['direct', /\blive\b|livestream|\bq ?& ?a\b/],
  ['divertissement', /learns .* on the spot|hears? .* (for the )?first time|\breacts?\b|reaction/],
  ['analyse', /genius of|overrated|iconic (keys|keyboard)/],
  ['materiel', /\breview\b|unboxing|which (digital )?piano|best (digital )?pianos?\b(?! technical)|buying guide|\bgear\b/],
  ['hors-cours', /podcast|vlog|interview|behind the scenes|trailer|announcement|giveaway|\bmerch\b/],
  ['concert', /\bperforms?\b|\(performance\)|in concert|full concert/],
];

const REGLES_TYPE = [
  ['morceaux', /(how to play|learn to play|tutorial).*"[^"]+"|"[^"]+".*(tutorial|piano lesson)/],
  ['posture', /how to play (the )?piano\b|first (piano )?lesson|posture|hand position|how to sit|finger numbers|piano basics|absolute beginners?|middle c|keyboard layout/],
  ['theorie', /\bby ear\b|ear training|improvi[sz]|music theory|\bintervals?\b|circle of fifths|key signatures?|\bmodes?\b|transpos/],
  ['rythme', /rhythm|metronome|time signature|counting|\btempo\b|groove|syncopat/],
  ['lecture', /read(ing)? (music|notes|sheet|piano music)|(?<!with |\+ )sheet music(?! included)|\bclefs?\b|ledger|accidentals|lead ?sheet|sight.?read|note names/],
  ['arpeges', /arpeggi/],
  ['gammes', /\bscales?\b|pentatonic/],
  ['accords', /chords?\b|inversions?|progressions?|voicings?|reharmoni|\b\d-\d-\d(-\d)?\b|\btriads?\b/],
  ['technique', /technique|exercises?|warm ?-?ups?|hand independence|both hands|left hand|right hand|finger|hanon|dexterity|practice routine|how to practice/],
  ['styles', /jazz|blues|gospel|boogie|ragtime|r ?& ?b|neo ?soul|cocktail|cinematic|latin|bossa|stride|walking bass|lo-?fi|funk|classical/],
  ['morceaux', /\bsongs?\b|how to play:? .+|tutorial|\briffs?\b|\bintros?\b/],
];

// Dernier recours, après les playlists : ne change aucun classement obtenu plus haut.
const REGLES_APPOINT = [
  ['posture', /getting started|days to learning piano|learn piano in \d+ days|learn to play piano - a guide|piano as an adult/],
  ['rythme', /cut time|tied notes/],
  ['technique', /practic(e|ing)|piano routine|\bpedal\b/],
  ['theorie', /harmoni[sz]e|melod|dynamics?\b|crescendo|piano rests|notation|number system|\bimprov\b|theory/],
  ['styles', /tango|rock organ|pop music 101/],
  ['morceaux', /\bpieces?\b|piano theme from/],
];

function raisonExclusion(video, titre, playlists, contexte) {
  if (contexte.shorts.has(video.id) || (video.duree && video.duree < 120)) return 'short';
  if (contexte.lives.has(video.id) || video.duree > 5400) return 'direct';
  const regle = EXCLUSIONS.find(([, re]) => re.test(titre));
  if (regle) return regle[0];
  if (playlists.length && playlists.every((p) => PLAYLISTS[p]?.exclue)) return 'playlist-divertissement';
  return null;
}

function trouverType(titre, playlists) {
  return REGLES_TYPE.find(([, re]) => re.test(titre))?.[0]
    ?? playlists.map((p) => PLAYLISTS[p]?.type).find(Boolean)
    ?? REGLES_APPOINT.find(([, re]) => re.test(titre))?.[0]
    ?? null;
}

function trouverNiveau(titre, playlists) {
  if (/beginner,? (to|intermediate)|5 levels|levels of|all levels/.test(titre)) return 'intermediaire';
  if (/\badvanced\b/.test(titre) && !titre.includes('beginner')) return 'avance';
  if (/beginners?|\beasy\b|easiest|\b101\b|first lesson|basics|absolute|simple|\bin \d+ days\b|step.by.step|getting started/.test(titre)) return 'debutant';
  if (/intermediate/.test(titre)) return 'intermediaire';
  if (/\bpro (pianist|level)\b|professional|impossible|hardest|virtuos|insane|reharmoni|jordan rudess/.test(titre)) return 'avance';
  if (playlists.some((p) => PLAYLISTS[p]?.debutant)) return 'debutant';
  return 'intermediaire';
}

export function classerVideo(video, contexte, override = {}) {
  const titre = normaliser(video.titre);
  const playlists = (video.playlists ?? []).map(normaliser);
  const type = override.type ?? trouverType(titre, playlists);
  const niveau = override.niveau ?? trouverNiveau(titre, playlists);

  if (override.exclure === true) return { garder: false, raison: 'override' };
  if (override.exclure === false) {
    if (!type) throw new Error(`override ${video.id} : type obligatoire`);
  } else {
    const raison = raisonExclusion(video, titre, playlists, contexte) ?? (type ? null : 'non-classe');
    if (raison) return { garder: false, raison };
  }
  return { garder: true, niveau, type, titreFr: override.titreFr ?? null };
}
