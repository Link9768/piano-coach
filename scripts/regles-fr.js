// Classement des vidéos des profs français. Les expressions sont écrites sans accents.
// Toute correction de règle s'accompagne d'un cas dans tests/regles-fr.test.js.
import { normaliser } from './regles.js';
import { PROFS } from './profs.js';

export const normaliserFr = (t) => normaliser(t).normalize('NFD').replace(/\p{M}/gu, '');

// Titre affiché : celui de la chaîne, sans les emojis (la casse des noms propres est gardée).
export function nettoyerTitre(titre) {
  return titre
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\u{FE0F}\u{200D}\u{1F1E6}-\u{1F1FF}]/gu, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\( | (?=\))/g, (m) => m.trim())
    .replace(/^[\s\-–—|]+|[\s\-–—|]+$/g, '');
}

// Sur le titre brut (les emojis comptent). En cas de doute : pas du piano.
const PIANO = /piano|🎹/iu;
const AUTRE_INSTRUMENT = /guitar|gratte|🎸|ukul|\buke\b|harmonica|melodica|mélodica|\bbasse\b|\bbass\b|batterie|\btabs?\b|drop d|open g|fingerstyle|fingerpicking|bottleneck/iu;
export const estPiano = (titreBrut) => PIANO.test(titreBrut) && !AUTRE_INSTRUMENT.test(titreBrut);

// Playlists des chaînes (titre normalisé). type : repli ; exclue : divertissement.
export const PLAYLISTS_FR = {
  pianoenligne: {
    'debutant': { debutant: true },
    'tutoriels de morceaux': { type: 'morceaux' },
    "suites d'accords": { type: 'accords' },
    'les accords au piano': { type: 'accords' },
    'theorie musicale': { type: 'theorie' },
    'technique de jeu': { type: 'technique' },
    'rythme': { type: 'rythme' },
    'independance des mains': { type: 'technique' },
    'improvisation': { type: 'theorie' },
    'conseils pour progresser & analyses': {},
  },
  grandouvert: {
    "maitrise l'independance des mains au piano": { type: 'technique' },
    'les videos amusantes sur le piano': { exclue: true },
    'les 4 accords magiques au piano': { type: 'accords' },
    'apprends le jazz au piano': { type: 'styles' },
    'apprends le boogie-woogie au piano': { type: 'styles' },
    'apprends le blues et piano-bar au piano': { type: 'styles' },
    'apprends le solfege au piano': { type: 'lecture' },
    // contient de vraies leçons : ne pas l'exclure
    'je reponds aux meilleures questions de mes pianistes': {},
    'shorts au piano': { exclue: true },
    'les videos incontournables au piano (a voir absolument)': {},
    'joue des suites d\'accords magnifiques au piano': { type: 'accords' },
    'apprends des styles musicaux divers au piano': { type: 'styles' },
    'tous mes tests complets de pianos': { exclue: true },
    'apprends les musiques de noel au piano': { type: 'morceaux' },
    'sujets passionnants au piano': {},
    'apprends a improviser au piano pour jouer ta musique': { type: 'theorie' },
    'debutant au piano : tout pour commencer tranquillement et te faire plaisir': { debutant: true },
    'ameliore ta technique au piano': { type: 'technique' },
    'apprends les musiques celebres au piano': { type: 'morceaux' },
    'blind test : devine les musiques que je joue au piano': { exclue: true },
    'mes improvisations au piano': { exclue: true },
    'mes reprises des musiques legendaires au piano': { exclue: true },
  },
  legaud: {
    'tutos piano facile pour grands debutants - apprenez a jouer rapidement !': { debutant: true },
    'piano tutoriels': {},
    "les covers et compos d'eric legaud": { exclue: true },
    'les lives galagomusic': { exclue: true },
    'favoris': {},
    // guitare, ukulélé, Galago : leurs vidéos sont déjà écartées (piano seulement)
    "tutos & covers d'artistes de chez dixiefrog pour galago ;)": {},
    'tutos guitare facile pour grand debutants - apprenez a jouer rapidement !': {},
    'les tutos galago durant le grand enfermement': {},
    'les videos "cartes blanches" de galago music': {},
    'mes tutos guitare preferes (les miens et ceux des autres ;))': {},
    'tutos chansons francaises a la guitare acoustique': {},
    'nirvana guitar tutorials - tutos guitare pour jouer du nirvana a la gratte': {},
    'que jouer durant les sorties galago ?': {},
    'comment draguer en soiree - morceaux de guitare faciles et efficaces': {},
    "l'histoire de la musique par galago": {},
    "la reunion, tutos guitare tournees sur l'ile intense": {},
    'tutos blues guitare': {},
    "electric guitar rock tutorials - que jouer a la guitare eletrique, ce qu'il faut savoir pour sonner comme vos stars !": {},
    'guitare acoustique tutoriels': {},
    'guitar lessons - english subtitles': {},
    'guitartech : la rubrique a francois': {},
  },
};

const EXCLUSIONS_FR = [
  ['divertissement', /blind test|quiz|je reagis|reagis a|je teste la routine|j'ai teste la routine|24h dans ma vie|je joue du piano pendant|publicites|hors-serie|\bdefi\b|concours|betisier|making of|devant vous|je deviens|piano vs|sans piano|insolite|bad buzz|plus de \d+ abonnes/],
  ['materiel', /\btests?\b|quel piano|quel clavier|quel casque|choisir un piano|piano (numerique|acoustique) ou|numerique ou acoustique|accessoires?|rubans? led|pliable|transportables?|yamaha|roland|casio|thomann|\bappli\b|reface|tester la qualite|fonction supreme/],
  ['hors-cours', /podcast|vlog|f\.?a\.?q\b|reponds a (vos|toutes)|questions|\(merci\)|nouveau projet|songbook|pre-?ventes|methode video|bande-?annonce|teaser|rencontre|dedicace|emission|\brtl|bfm|interview|gagner de l'argent|films a voir|documentaire|histoire|origine|faits|programme|rentree (des classes|galago)|benefices|annee|voeux|avis du public|ia a-t-elle|l'i\.a\.|chat ?gpt|squid game|pourquoi vous detestez|generique de piano en ligne|ma musique d'introduction/],
  ['concert', /\bcover\b(?!.*(tuto|tutori|lecon|cours))|^improvisation - |travel relaxation|\bcompo\b(?!.*tuto)|mes improvisations/],
];

const TYPES_FR = [
  ['posture', /apprendre (a jouer du |le )piano(?! (adulte|est|ca|en ligne))|apprends le piano|debuter le piano|premiers? (cours|lecon|pas)|1er cours|lecon n.?1|lecon (piano )?(facile )?(grands )?debutants|\bposition\b|posture|bien debuter|commencer le piano|repartir de 0|re-?apprendre le piano|reperer les notes|7 lecons|cours complet special debutant|petites mains|douleurs/],
  ['lecture', /lire (les )?notes|lecture|(?<!sans )solfege|(?<!sans |\+ )partition(?!s? gratuite)|cle de (sol|fa)|vocabulaire/],
  ['rythme', /rythm|metronome|tempo|groove|accelerer/],
  ['arpeges', /arpege/],
  ['gammes', /\bgammes?\b|pentatonique|\bpenta\b/],
  ['accords', /\baccords?\b|renversements?|voicing|enchainement d'accord|\b25?1\b|\b9eme\b|extensions/],
  // un morceau à apprendre reste un morceau, même s'il parle de technique ou d'émotion
  ['morceaux', /\btuto\b.*(main (droite|gauche)|deux mains|emotion|technique)|apprends (un |\d+ )(magnifiques )?(morceau|intros)\b/],
  ['technique', /technique|exercices?|\bexos?\b|independance|main gauche|main droite|deux mains|mains ensemble|coordination|doigte|doigts|agilite|dexterite|pedale|routine|trilles|vitesse|jouer vite|delier|pratiquer|pratique|travailler un passage|passage difficile/],
  ['theorie', /oreille|improvis|\bimpros?\b|theorie|intervalles?|\bmodes?\b|tonalite(?! originale)|transposer|harmonis|compos|nuances|expressivite|emotion|accompagn|arranger|adapter un morceau|blue-?note|licks?\b|solos?\b/],
  ['styles', /jazz|blues|boogie|gospel|funk|salsa|flamenco|latino|piano.?bar|neo soul|lo-?fi|de la house|reggae|ragtime|disco|electro|celtique|hip-hop|\brock\b/],
  ['morceaux', /tuto|tutoriel|tutorial|morceaux?|chansons?|melodie|musiques?|theme|intros?\b|apprends|comment jouer|joue |hits?\b|\bairs?\b|refrain|episode \d/],
];

// Dernier recours, après les playlists.
const APPOINT_FR = [
  ['technique', /progress|memoris|retenir|souvenir|oublier|habitude|motivation|methode|conseils|erreurs?|apprendre un morceau|niveau|stress|serein/],
  ['theorie', /musicien|talent/],
];

function niveauFr(titre, playlists, prof, type) {
  if (/5 niveaux|niveau 1 a 5|de facile a confirme|debutant (a|\+) (avance|confirme)|debutant \+ version avancee|quel que soit|debutant ou intermediaire|tous niveaux/.test(titre)) return 'intermediaire';
  if (/\bavance\b|confirme|expert|virtuose|pas fastoche/.test(titre)) return 'avance';
  if (/debut|facile|simple|premiers?\b|1er\b|de 0\b|de zero|jamais touche|commencer|tranquillement|fastoche|lecon n.?1|en \d+ min|tout le monde peut/.test(titre)) return 'debutant';
  if (/intermediaire/.test(titre)) return 'intermediaire';
  if (playlists.some((p) => PLAYLISTS_FR[prof][p]?.debutant)) return 'debutant';
  if (type === 'posture' || type === 'lecture') return 'debutant';
  return 'intermediaire';
}

const trouver = (regles, titre) => regles.find(([, re]) => re.test(titre))?.[0];

function raisonExclusion(video, titre, playlists, prof, contexte) {
  if (PROFS.find((p) => p.id === prof).pianoSeulement && !estPiano(video.titre)) return 'pas-piano';
  if (contexte.shorts.has(video.id) || (video.duree && video.duree < 120)) return 'short';
  if (contexte.lives.has(video.id) || video.duree > 5400) return 'direct';
  const regle = trouver(EXCLUSIONS_FR, titre);
  if (regle) return regle;
  if (playlists.length && playlists.every((p) => PLAYLISTS_FR[prof][p]?.exclue)) return 'playlist-divertissement';
  return null;
}

export function classerVideoFr(video, prof, contexte, override = {}) {
  const titre = normaliserFr(video.titre);
  const playlists = (video.playlists ?? []).map(normaliserFr);
  const type = override.type
    ?? trouver(TYPES_FR, titre)
    ?? playlists.map((p) => PLAYLISTS_FR[prof][p]?.type).find(Boolean)
    ?? trouver(APPOINT_FR, titre)
    ?? null;

  if (override.exclure === true) return { garder: false, raison: 'override' };
  if (override.exclure === false) {
    if (!type) throw new Error(`override ${video.id} : type obligatoire`);
  } else {
    const raison = raisonExclusion(video, titre, playlists, prof, contexte) ?? (type ? null : 'non-classe');
    if (raison) return { garder: false, raison };
  }
  const niveau = override.niveau ?? niveauFr(titre, playlists, prof, type);
  return { garder: true, niveau, type, titreFr: override.titreFr ?? nettoyerTitre(video.titre) };
}
