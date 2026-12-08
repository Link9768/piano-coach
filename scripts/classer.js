// Applique les règles et les corrections manuelles aux collectes, et écrit le catalogue.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { classerVideo, normaliser, TYPES, NIVEAUX, PLAYLISTS } from './regles.js';
import { classerVideoFr, normaliserFr, PLAYLISTS_FR } from './regles-fr.js';
import { PROFS } from './profs.js';

const chemin = (p) => new URL(`../${p}`, import.meta.url);
const lire = (p) => JSON.parse(readFileSync(chemin(p), 'utf8'));

const overrides = lire('data/overrides.json');
const langues = existsSync(chemin('data/brut/langues.json')) ? lire('data/brut/langues.json') : {};

const videos = [];
const exclus = [];
const collectes = new Map();
const profDe = new Map();
for (const prof of PROFS) {
  if (!existsSync(chemin(prof.fichier))) {
    console.warn(`Collecte absente pour ${prof.nom} : lance npm run collecte`);
    continue;
  }
  const collecte = lire(prof.fichier);
  collectes.set(prof.id, collecte);
  const contexte = { shorts: new Set(collecte.shorts), lives: new Set(collecte.lives) };
  const anglais = prof.langue === 'en';
  for (const v of collecte.videos) {
    if (profDe.has(v.id)) throw new Error(`Vidéo ${v.id} présente chez ${profDe.get(v.id)} et ${prof.id}`);
    profDe.set(v.id, prof.id);
    const r = anglais ? classerVideo(v, contexte, overrides[v.id]) : classerVideoFr(v, prof.id, contexte, overrides[v.id]);
    if (r.garder) {
      videos.push({ id: v.id, prof: prof.id, titre: v.titre, titreFr: r.titreFr, duree: v.duree, vues: v.vues, niveau: r.niveau, type: r.type, playlists: v.playlists, ...(prof.id === 'pianote' && langues[v.id]?.vf ? { vf: true } : {}) });
    } else {
      exclus.push({ id: v.id, prof: prof.id, titre: v.titre, raison: r.raison });
    }
  }
}

const rang = (liste, id) => liste.findIndex((x) => x.id === id);
videos.sort((a, b) => rang(NIVEAUX, a.niveau) - rang(NIVEAUX, b.niveau)
  || rang(TYPES, a.type) - rang(TYPES, b.type)
  || (b.vues ?? 0) - (a.vues ?? 0));

// un objet par ligne : fichiers lisibles et faciles à relire
const lignes = (liste) => `[\n${liste.map((x) => JSON.stringify(x)).join(',\n')}\n]`;
mkdirSync(chemin('app/data'), { recursive: true });
writeFileSync(chemin('app/data/catalogue.json'), `{"genereLe":"${new Date().toISOString()}",
"types":${JSON.stringify(TYPES)},
"niveaux":${JSON.stringify(NIVEAUX)},
"profs":${JSON.stringify(PROFS.map(({ id, nom, langue }) => ({ id, nom, langue })))},
"videos":${lignes(videos)}}\n`);
writeFileSync(chemin('data/exclus.json'), `${lignes(exclus)}\n`);

console.log(`${videos.length} vidéos gardées, ${exclus.length} écartées`);
for (const prof of PROFS.filter((p) => collectes.has(p.id))) {
  const siennes = videos.filter((v) => v.prof === prof.id);
  console.log(`\n${prof.nom} : ${siennes.length} vidéos`);
  console.table(Object.fromEntries(NIVEAUX.map((n) => [n.id, Object.fromEntries(
    TYPES.map((t) => [t.id, siennes.filter((v) => v.niveau === n.id && v.type === t.id).length]),
  )])));
  const parRaison = {};
  for (const e of exclus) if (e.prof === prof.id) parRaison[e.raison] = (parRaison[e.raison] ?? 0) + 1;
  console.log('Exclusions :', Object.entries(parRaison).map(([r, n]) => `${r} ${n}`).join(', '));
  const connue = prof.langue === 'en'
    ? (t) => PLAYLISTS[normaliser(t)]
    : (t) => PLAYLISTS_FR[prof.id][normaliserFr(t)];
  const inconnues = collectes.get(prof.id).playlists.map((p) => p.titre).filter((t) => !connue(t));
  console.log(`Playlists inconnues : ${inconnues.length}${inconnues.length ? ` (${inconnues.join(', ')})` : ''}`);
  console.log(`Vidéos débutant sans titre français : ${siennes.filter((v) => v.niveau === 'debutant' && !v.titreFr).length}`);
}
