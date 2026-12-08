// Note quelles vidéos ont une voix française (métadonnées yt-dlp, aucun téléchargement).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ENV = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
const chemin = (p) => new URL(`../${p}`, import.meta.url);
const lire = (p) => JSON.parse(readFileSync(chemin(p), 'utf8'));
const SORTIE = 'data/brut/langues.json';

export function aVoixFrancaise(info) {
  return (info.formats ?? []).some((f) => f.vcodec === 'none' && f.acodec !== 'none' && String(f.language ?? '').startsWith('fr'));
}

// Les profs français parlent déjà français : seules les vidéos Pianote sont interrogées.
export function aInterroger(catalogue, parcours, connues, tout) {
  const debutant = catalogue.videos
    .filter((v) => (v.prof ?? 'pianote') === 'pianote' && v.niveau === 'debutant').map((v) => v.id);
  const duParcours = parcours.modules.flatMap((m) => m.etapes.map((e) => e.videoId));
  return [...new Set([...debutant, ...duParcours])].filter((id) => tout || !connues[id]);
}

function principal() {
  const connues = existsSync(chemin(SORTIE)) ? lire(SORTIE) : {};
  const aFaire = aInterroger(lire('app/data/catalogue.json'), lire('app/data/parcours.json'), connues, process.argv.includes('--tout'));
  let echecs = 0;
  console.log(`${aFaire.length} vidéos à interroger`);
  for (const [i, id] of aFaire.entries()) {
    try {
      const sortie = execFileSync('python', ['-m', 'yt_dlp', '--skip-download', '--no-warnings', '-j', `https://www.youtube.com/watch?v=${id}`], {
        encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024, env: ENV, stdio: ['ignore', 'pipe', 'pipe'],
      });
      connues[id] = { vf: aVoixFrancaise(JSON.parse(sortie)), le: new Date().toISOString().slice(0, 10) };
      // écrit après chaque vidéo : une coupure ne fait rien perdre
      writeFileSync(chemin(SORTIE), `${JSON.stringify(connues, null, 1)}\n`);
      console.log(`${i + 1}/${aFaire.length} ${id} ${connues[id].vf ? 'voix française' : '-'}`);
    } catch (e) {
      echecs++; // non inscrite : réessayée la prochaine fois
      console.warn(`${i + 1}/${aFaire.length} ${id} échec : ${String(e.stderr || e.message).trim().split('\n').pop()}`);
    }
  }
  console.log(`${Object.values(connues).filter((x) => x.vf).length} vidéos avec voix française, ${echecs} échecs`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
