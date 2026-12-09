// Logique du coach : fonctions pures. Les jours sont des chaînes « AAAA-MM-JJ ».
import { entrelacer } from './filtres.js';

export const INTERVALLES = [1, 2, 4, 7, 14, 30];
export const MINUTES_MAX = 30;

export function etatInitial(jour) {
  return {
    app: 'piano-coach', version: 1, prenom: '', creeLe: jour,
    etapes: {}, dernierRetourNouvelle: null, jours: [], vues: {}, favoris: [], favorisLe: {}, seance: null,
  };
}

export function ajouterJours(jour, n) {
  const [a, m, j] = jour.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}

// Seul endroit qui lit une Date ; réservé à l'interface.
export function jourLocal(date) {
  const deux = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

const ajouterJour = (jours, jour) => (jours.includes(jour) ? jours : [...jours, jour].sort());
const etapesDe = (parcours) => parcours.modules.flatMap((module) => module.etapes.map((etape) => ({ module, etape })));
const acquise = (etat, id) => Boolean(etat.etapes[id]?.acquis);

export function enregistrerRetour(etat, parcours, etapeId, retour, jour) {
  if (!etapesDe(parcours).some((x) => x.etape.id === etapeId)) return etat;
  const avant = etat.etapes[etapeId] ?? { boite: 0, acquis: false, difficilesDeSuite: 0, essais: 0 };
  const difficile = retour === 'difficile';
  const boite = difficile ? 0 : Math.min(avant.boite + (retour === 'facile' ? 2 : 1), INTERVALLES.length - 1);
  const difficilesDeSuite = difficile ? avant.difficilesDeSuite + 1 : 0;
  const apres = {
    boite,
    difficilesDeSuite,
    // au 3e « difficile » d'affilée on avance quand même : le coach ne bloque jamais
    acquis: !difficile || avant.acquis || difficilesDeSuite >= 3,
    essais: avant.essais + 1,
    derniere: jour,
    prochaine: ajouterJours(jour, INTERVALLES[boite]),
  };
  return {
    ...etat,
    etapes: { ...etat.etapes, [etapeId]: apres },
    jours: ajouterJour(etat.jours, jour),
    dernierRetourNouvelle: avant.acquis ? etat.dernierRetourNouvelle : retour,
  };
}

export function enregistrerVue(etat, videoId, jour) {
  return { ...etat, vues: { ...etat.vues, [videoId]: jour }, jours: ajouterJour(etat.jours, jour) };
}

// « horodatage » du clic : la synchro sait ainsi qu'un retrait est plus récent qu'un ajout
export function basculerFavori(etat, videoId, horodatage) {
  const favoris = etat.favoris.includes(videoId)
    ? etat.favoris.filter((id) => id !== videoId)
    : [...etat.favoris, videoId];
  if (!horodatage) return { ...etat, favoris };
  return { ...etat, favoris, favorisLe: { ...etat.favorisLe, [videoId]: horodatage } };
}

export function moduleTermine(module, etat) {
  return module.etapes.every((e) => acquise(etat, e.id));
}

export function moduleDisponible(parcours, module, etat) {
  return module.prerequis.every((id) => moduleTermine(parcours.modules.find((m) => m.id === id), etat));
}

export function prochaineEtape(parcours, etat) {
  const module = parcours.modules.find((m) => !moduleTermine(m, etat) && moduleDisponible(parcours, m, etat));
  return module ? { module, etape: module.etapes.find((e) => !acquise(etat, e.id)) } : null;
}

export function revisionsDues(parcours, etat, jour) {
  // le tri est stable : à date égale, l'ordre du parcours est conservé
  return etapesDe(parcours)
    .filter(({ etape }) => acquise(etat, etape.id) && etat.etapes[etape.id].prochaine <= jour)
    .sort((a, b) => etat.etapes[a.etape.id].prochaine.localeCompare(etat.etapes[b.etape.id].prochaine));
}

// sans « prof » ou sans liste des profs : Pianote, en anglais
export function langueDe(catalogue, video) {
  return catalogue.profs?.find((p) => p.id === video.prof)?.langue ?? 'en';
}

export function memeSujetEnFrancais(catalogue, video, etat, n = 3) {
  if (langueDe(catalogue, video) === 'fr') return [];
  const candidates = catalogue.videos
    .filter((v) => langueDe(catalogue, v) === 'fr' && v.type === video.type && v.niveau === video.niveau && !etat.vues[v.id])
    .sort((a, b) => (b.vues ?? 0) - (a.vues ?? 0));
  return entrelacer(candidates).slice(0, n);
}

function decouverte(parcours, catalogue, etat) {
  const duParcours = new Set(etapesDe(parcours).map((x) => x.etape.videoId));
  const vusParType = {};
  for (const v of catalogue.videos) if (etat.vues[v.id]) vusParType[v.type] = (vusParType[v.type] ?? 0) + 1;
  const francaise = (v) => Number(langueDe(catalogue, v) === 'fr');
  return catalogue.videos
    .filter((v) => v.niveau === 'intermediaire' && !etat.vues[v.id] && !duParcours.has(v.id))
    .sort((a, b) => francaise(b) - francaise(a)
      || (vusParType[a.type] ?? 0) - (vusParType[b.type] ?? 0) || (b.vues ?? 0) - (a.vues ?? 0))[0];
}

export function seanceDuJour(parcours, catalogue, etat, jour) {
  if (etat.seance?.jour === jour) return { etat, items: etat.seance.items };

  const toutes = etapesDe(parcours);
  const minutes = new Map(toutes.map((x) => [x.etape.id, x.etape.minutes]));
  const prochaine = prochaineEtape(parcours, etat);
  const id = prochaine?.etape.id;

  let appui = null;
  if (id && etat.etapes[id]?.difficilesDeSuite >= 2) {
    appui = toutes[toutes.findIndex((x) => x.etape.id === id) - 1]?.etape.id ?? null;
  }
  let revisions = revisionsDues(parcours, etat, jour)
    .map((x) => x.etape.id)
    .filter((r) => r !== appui)
    .slice(0, prochaine ? 1 : 2);

  const nouvelles = id ? [id] : [];
  if (id && etat.dernierRetourNouvelle === 'facile') {
    const suivante = prochaine.module.etapes.find((e) => e.id !== id && !acquise(etat, e.id));
    if (suivante) nouvelles.push(suivante.id);
  }

  const total = () => [appui, ...revisions, ...nouvelles].reduce((s, x) => s + (minutes.get(x) ?? 0), 0);
  while (revisions.length && total() > MINUTES_MAX) revisions = revisions.slice(0, -1);

  const items = [
    ...(appui ? [{ etapeId: appui, raison: 'appui' }] : []),
    ...revisions.map((etapeId) => ({ etapeId, raison: 'revision' })),
    ...nouvelles.map((etapeId) => ({ etapeId, raison: 'nouvelle' })),
  ];
  if (!prochaine) {
    const video = decouverte(parcours, catalogue, etat);
    if (video) items.push({ videoId: video.id, raison: 'decouverte' });
  }
  return { etat: { ...etat, seance: { jour, items } }, items };
}

export function etendreSeance(parcours, etat, jour) {
  const id = prochaineEtape(parcours, etat)?.etape.id;
  if (!id || etat.seance?.jour !== jour || etat.seance.items.some((i) => i.etapeId === id)) return etat;
  return { ...etat, seance: { jour, items: [...etat.seance.items, { etapeId: id, raison: 'nouvelle' }] } };
}

export function itemFait(item, etat, jour) {
  return item.etapeId ? etat.etapes[item.etapeId]?.derniere === jour : etat.vues[item.videoId] === jour;
}

export function itemSuivant(items, etat, jour) {
  return items.find((item) => !itemFait(item, etat, jour)) ?? null;
}

// Découpe une consigne ; « secondes » n'est donné que pour les endroits où se placer
// (pas pour « jusqu'à », « Arrête-toi à », la fin d'un intervalle ou un minutage seul entre parenthèses).
export function decouperConsigne(texte) {
  const segments = [];
  let fin = 0;
  for (const trouve of texte.matchAll(/(\d{1,2}) min (\d{2})/g)) {
    const avant = texte.slice(0, trouve.index);
    const depart = /(?:^|[\s(])(?:à|À|de) $/.test(avant)
      && !/jusqu['’]à $|arrête-toi à $|\d+ min \d{2} à $/i.test(avant);
    if (!depart) continue;
    segments.push({ texte: texte.slice(fin, trouve.index), secondes: null });
    segments.push({ texte: trouve[0], secondes: Number(trouve[1]) * 60 + Number(trouve[2]) });
    fin = trouve.index + trouve[0].length;
  }
  segments.push({ texte: texte.slice(fin), secondes: null });
  return segments.filter((s) => s.texte);
}

export function serie(jours, jour) {
  const faits = new Set(jours);
  let courant = faits.has(jour) ? jour : ajouterJours(jour, -1);
  let n = 0;
  for (; faits.has(courant); courant = ajouterJours(courant, -1)) n++;
  return n;
}

export function progression(parcours, etat) {
  const toutes = etapesDe(parcours);
  const acquises = toutes.filter((x) => acquise(etat, x.etape.id)).length;
  return {
    acquises,
    total: toutes.length,
    pourcent: toutes.length ? Math.round((acquises / toutes.length) * 100) : 0,
    moduleCourant: prochaineEtape(parcours, etat)?.module ?? null,
  };
}

const retourApresPause = (jours) => jours.some((d, i) => i > 0 && d >= ajouterJours(jours[i - 1], 7));

export const BADGES = [
  { id: 'premiere-etape', icone: '🎵', titre: 'Premières notes', description: 'Ta première étape réussie', obtenu: (c) => c.p.acquises >= 1 },
  { id: 'trois-jours', icone: '🌱', titre: 'Trois jours de suite', description: 'Trois jours d’affilée au piano', obtenu: (c) => c.serie >= 3 },
  { id: 'sept-jours', icone: '🌟', titre: 'Une semaine en musique', description: 'Sept jours d’affilée au piano', obtenu: (c) => c.serie >= 7 },
  { id: 'dix-jours', icone: '📅', titre: 'Dix jours de piano', description: 'Dix jours où tu as joué', obtenu: (c) => c.etat.jours.length >= 10 },
  { id: 'premier-module', icone: '🏅', titre: 'Premier module terminé', description: 'Un module entier réussi', obtenu: (c) => c.parcours.modules.some((m) => moduleTermine(m, c.etat)) },
  { id: 'mi-parcours', icone: '⛰️', titre: 'À mi-chemin', description: 'La moitié du parcours', obtenu: (c) => c.p.pourcent >= 50 },
  { id: 'parcours', icone: '🏆', titre: 'Parcours terminé', description: 'Toutes les étapes réussies', obtenu: (c) => c.p.pourcent === 100 },
  { id: 'retour', icone: '🤗', titre: 'Le retour au piano', description: 'Revenir après une pause', obtenu: (c) => retourApresPause(c.etat.jours) },
  { id: 'exploratrice', icone: '🧭', titre: 'Exploratrice', description: 'Cinq vidéos découvertes', obtenu: (c) => Object.keys(c.etat.vues).length >= 5 },
];

export function badgesObtenus(parcours, etat, jour) {
  const contexte = { parcours, etat, p: progression(parcours, etat), serie: serie(etat.jours, jour) };
  return BADGES.filter((b) => b.obtenu(contexte));
}

export function prochainBadge(parcours, etat, jour) {
  const obtenus = new Set(badgesObtenus(parcours, etat, jour).map((b) => b.id));
  return BADGES.find((b) => !obtenus.has(b.id)) ?? null;
}

const estObjet = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);

export function validerSauvegarde(obj) {
  const valide = estObjet(obj)
    && obj.app === 'piano-coach'
    && obj.version === 1
    && estObjet(obj.etapes)
    && Array.isArray(obj.jours) && obj.jours.every((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
    && Array.isArray(obj.favoris)
    && (obj.favorisLe === undefined || estObjet(obj.favorisLe))
    && estObjet(obj.vues);
  return valide
    ? { ok: true, erreur: null }
    : { ok: false, erreur: 'Ce fichier n’est pas une sauvegarde de Piano Coach.' };
}

export function exporter(etat, jour) {
  return { ...etat, exporteLe: jour };
}
