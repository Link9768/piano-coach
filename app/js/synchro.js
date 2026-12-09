// Code partagé entre l'appli et le workflow n8n : fonctions pures (aucun DOM, aucune horloge, aucun réseau).
// Le bloc ci-dessous est recopié dans le workflow par « npm run workflow » : ni import ni export dedans.
// <partage>
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RETOURS = ['facile', 'bien', 'difficile'];
const RAISONS = ['nouvelle', 'revision', 'appui', 'decouverte'];

function normaliserCode(saisie) {
  if (typeof saisie !== 'string') return null;
  const code = saisie.replace(/[\s-]/g, '').toUpperCase();
  if (code.length !== 12 || ![...code].every((c) => ALPHABET.includes(c))) return null;
  return code.slice(0, 4) + '-' + code.slice(4, 8) + '-' + code.slice(8);
}

const estObjet = (o) => o !== null && typeof o === 'object' && !Array.isArray(o);
const estDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const estHorodatage = (h) => typeof h === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(h);
const estId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)
  && !['__proto__', 'constructor', 'prototype'].includes(id);
const estEntier = (n, max) => Number.isInteger(n) && n >= 0 && n <= max;
const lu = (objet, cle) => (Object.hasOwn(objet, cle) ? objet[cle] : undefined);
const unique = (liste) => [...new Set(liste)].sort();
const comparer = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const comparerListes = (a, b) => {
  for (let i = 0; i < a.length; i++) {
    const c = comparer(a[i], b[i]);
    if (c) return c;
  }
  return 0;
};

// objet aux clés triées ; null si une clé ou une valeur est refusée
function nettoyerTable(objet, max, nettoyerValeur) {
  if (!estObjet(objet)) return null;
  const cles = Object.keys(objet);
  if (cles.length > max) return null;
  const sortie = {};
  for (const cle of cles.sort()) {
    const valeur = estId(cle) ? nettoyerValeur(objet[cle]) : null;
    if (valeur === null) return null;
    sortie[cle] = valeur;
  }
  return sortie;
}

function nettoyerReleve(r) {
  const valide = estObjet(r) && estEntier(r.boite, 5) && typeof r.acquis === 'boolean'
    && estEntier(r.essais, 100000) && estEntier(r.difficilesDeSuite, 100000)
    && estDate(r.derniere) && estDate(r.prochaine);
  return valide ? {
    acquis: r.acquis, boite: r.boite, derniere: r.derniere, difficilesDeSuite: r.difficilesDeSuite,
    essais: r.essais, prochaine: r.prochaine,
  } : null;
}

function nettoyerItem(item) {
  if (!estObjet(item) || !RAISONS.includes(item.raison)) return null;
  const cle = item.etapeId !== undefined ? 'etapeId' : 'videoId';
  if (!estId(item[cle])) return null;
  return cle === 'etapeId' ? { etapeId: item.etapeId, raison: item.raison } : { raison: item.raison, videoId: item.videoId };
}

function nettoyerSeance(seance) {
  if (!estObjet(seance) || !estDate(seance.jour) || !Array.isArray(seance.items) || seance.items.length > 100) return null;
  const items = seance.items.map(nettoyerItem);
  return items.includes(null) ? null : { items, jour: seance.jour };
}

// état canonique (clés triées), ou null s'il est refusé
function nettoyer(etat) {
  if (!estObjet(etat) || etat.app !== 'piano-coach' || etat.version !== 1) return null;
  const prenom = etat.prenom === undefined ? '' : etat.prenom;
  const retour = etat.dernierRetourNouvelle === undefined ? null : etat.dernierRetourNouvelle;
  if (typeof prenom !== 'string' || prenom.length > 30 || !estDate(etat.creeLe)) return null;
  if (retour !== null && !RETOURS.includes(retour)) return null;
  if (!Array.isArray(etat.jours) || etat.jours.length > 10000 || !etat.jours.every(estDate)) return null;
  if (!Array.isArray(etat.favoris) || etat.favoris.length > 5000 || !etat.favoris.every(estId)) return null;
  const etapes = nettoyerTable(etat.etapes, 1000, nettoyerReleve);
  const vues = nettoyerTable(etat.vues, 20000, (d) => (estDate(d) ? d : null));
  const favorisLe = nettoyerTable(etat.favorisLe === undefined ? {} : etat.favorisLe, 5000, (h) => (estHorodatage(h) ? h : null));
  if (!etapes || !vues || !favorisLe) return null;
  return {
    app: 'piano-coach', creeLe: etat.creeLe, dernierRetourNouvelle: retour, etapes,
    favoris: unique(etat.favoris), favorisLe, jours: unique(etat.jours), prenom,
    seance: nettoyerSeance(etat.seance), version: 1, vues,
  };
}

function fusionnerTables(a, b, choisir) {
  const sortie = {};
  for (const cle of unique([...Object.keys(a), ...Object.keys(b)])) {
    const x = lu(a, cle);
    const y = lu(b, cle);
    sortie[cle] = x === undefined ? y : y === undefined ? x : choisir(x, y);
  }
  return sortie;
}

function fusionnerReleves(a, b) {
  const cle = (r) => [r.derniere, r.essais, r.boite, r.prochaine, r.difficilesDeSuite];
  const gagnant = comparerListes(cle(a), cle(b)) >= 0 ? a : b;
  return { ...gagnant, acquis: a.acquis || b.acquis }; // une étape réussie ne se perd jamais
}

// sans perte ; commutative, associative et idempotente
function fusionner(un, deux) {
  const a = nettoyer(un);
  const b = nettoyer(deux);
  if (!a || !b) return a || b;

  const dernierJour = (e) => Object.values(e.etapes).reduce((max, r) => (r.derniere > max ? r.derniere : max), '');
  const cleRetour = (e) => [dernierJour(e), e.dernierRetourNouvelle || ''];

  const favorisLe = fusionnerTables(a.favorisLe, b.favorisLe, (x, y) => (x > y ? x : y));
  // pour chaque vidéo, le côté au clic le plus récent décide ; à égalité, « favori » l'emporte
  const favoris = unique([...a.favoris, ...b.favoris]).filter((id) => [a, b].some((e) => e.favoris.includes(id)
    && (lu(e.favorisLe, id) || '') === (lu(favorisLe, id) || '')));

  const cleSeance = (s) => (s ? [s.jour, s.items.length, JSON.stringify(s)] : ['', 0, '']);

  return {
    app: 'piano-coach',
    creeLe: a.creeLe < b.creeLe ? a.creeLe : b.creeLe,
    dernierRetourNouvelle: (comparerListes(cleRetour(a), cleRetour(b)) >= 0 ? a : b).dernierRetourNouvelle,
    etapes: fusionnerTables(a.etapes, b.etapes, fusionnerReleves),
    favoris,
    favorisLe,
    jours: unique([...a.jours, ...b.jours]),
    prenom: a.prenom > b.prenom ? a.prenom : b.prenom,
    seance: comparerListes(cleSeance(a.seance), cleSeance(b.seance)) >= 0 ? a.seance : b.seance,
    version: 1,
    vues: fusionnerTables(a.vues, b.vues, (x, y) => (x > y ? x : y)),
  };
}

function aDesProgres(etat) {
  return Boolean(etat && (Object.keys(etat.etapes).length || Object.keys(etat.vues).length
    || etat.jours.length || etat.favoris.length));
}
// </partage>

// code d'un lien personnel (hash « #code=... », non validé), ou null
function codeDuLien(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#code=')) return null;
  try {
    return decodeURIComponent(hash.slice(6));
  } catch {
    return null;
  }
}

export { ALPHABET, normaliserCode, nettoyer, fusionner, aDesProgres, codeDuLien };
