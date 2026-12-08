// Collecte les métadonnées des chaînes des profs avec yt-dlp (aucun téléchargement).
// node scripts/collecter.js            : tous les profs
// node scripts/collecter.js legaud ... : ceux-là seulement
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { PROFS } from './profs.js';

const ENV = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };

function ytdlp(args) {
  return execFileSync('python', ['-m', 'yt_dlp', ...args], {
    encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: ENV, stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function collecter(prof) {
  const francais = prof.langue === 'fr';
  // sans cette option YouTube traduit les titres français en anglais ; jamais pour Pianote
  const langue = francais ? ['--extractor-args', 'youtube:lang=fr'] : [];
  const lire = (url) => (JSON.parse(ytdlp(['--flat-playlist', '-J', '--no-warnings', ...langue, url])).entries ?? []).filter(Boolean);

  // Un onglet peut ne pas exister (pas de direct, par exemple).
  const lireOnglet = (nom) => {
    try {
      return lire(`${prof.url}/${nom}`);
    } catch (e) {
      console.warn(`Onglet ${nom} illisible : ${String(e.stderr ?? e.message).trim().split('\n').pop()}`);
      return [];
    }
  };

  const videos = new Map();
  // seulementConnues : une playlist peut contenir des vidéos d'autres chaînes, elle ne fait qu'annoter
  const ajouter = (e, playlist, seulementConnues = false) => {
    if (!e.id || !e.title || /^\[(private|deleted) video\]$/i.test(e.title)) return false;
    if (seulementConnues && !videos.has(e.id)) return false;
    const v = videos.get(e.id) ?? { id: e.id, titre: e.title, duree: null, vues: null, playlists: [] };
    v.duree ??= e.duration ?? null;
    v.vues ??= e.view_count ?? null;
    if (playlist && !v.playlists.includes(playlist)) v.playlists.push(playlist);
    videos.set(e.id, v);
    return true;
  };

  const playlists = [];
  const lirePlaylists = () => {
    for (const p of lire(`${prof.url}/playlists`)) {
      if (francais && p.id.startsWith('FL')) continue; // favoris
      console.log(`Playlist : ${p.title}`);
      const ids = lire(`https://www.youtube.com/playlist?list=${p.id}`)
        .filter((e) => ajouter(e, p.title, francais)).map((e) => e.id);
      playlists.push({ id: p.id, titre: p.title, videos: ids });
    }
  };
  const onglets = {};
  const lireOnglets = () => {
    for (const nom of ['videos', 'shorts', 'streams']) {
      console.log(`Onglet : ${nom}`);
      onglets[nom] = lireOnglet(nom).filter((e) => ajouter(e)).map((e) => e.id);
    }
  };
  if (francais) { lireOnglets(); lirePlaylists(); } else { lirePlaylists(); lireOnglets(); }

  if (videos.size < prof.min.videos || playlists.length < prof.min.playlists) {
    throw new Error(`Collecte incomplète (${videos.size} vidéos, ${playlists.length} playlists) : ancien fichier conservé.`);
  }

  const sortie = new URL(`../${prof.fichier}`, import.meta.url);
  mkdirSync(new URL('.', sortie), { recursive: true });
  writeFileSync(sortie, JSON.stringify({
    collecteLe: new Date().toISOString(), chaine: prof.chaine, playlists,
    videos: [...videos.values()], shorts: onglets.shorts, lives: onglets.streams,
  }, null, 1));
  console.log(`${prof.nom} : ${videos.size} vidéos, ${playlists.length} playlists, ${onglets.shorts.length} shorts, ${onglets.streams.length} directs`);
}

const demandes = process.argv.slice(2);
const inconnus = demandes.filter((id) => !PROFS.some((p) => p.id === id));
if (inconnus.length) {
  console.error(`Prof inconnu : ${inconnus.join(', ')}. Choix : ${PROFS.map((p) => p.id).join(', ')}`);
  process.exit(1);
}

try {
  ytdlp(['--version']);
} catch {
  console.error('yt-dlp est introuvable. Lance : python -m pip install --user -U yt-dlp');
  process.exit(1);
}

for (const prof of PROFS.filter((p) => !demandes.length || demandes.includes(p.id))) {
  console.log(`--- ${prof.nom}`);
  try {
    collecter(prof);
  } catch (e) {
    console.error(`${prof.nom} : ${String(e.stderr || e.message).trim().split('\n').pop()}`);
    process.exitCode = 1;
  }
}
