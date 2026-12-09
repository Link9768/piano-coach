import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  etatInitial, ajouterJours, jourLocal, enregistrerRetour, enregistrerVue, basculerFavori,
  moduleTermine, moduleDisponible, prochaineEtape, revisionsDues, seanceDuJour, etendreSeance,
  itemFait, serie, progression, badgesObtenus, validerSauvegarde, exporter,
  decouperConsigne, itemSuivant, prochainBadge, langueDe, memeSujetEnFrancais,
} from '../app/js/coach.js';
import { readFileSync } from 'node:fs';

const etape = (id, minutes = 10) => ({ id, videoId: `v-${id}`, minutes });
const parcours = {
  modules: [
    { id: 'm1', prerequis: [], etapes: [etape('m1-e1'), etape('m1-e2'), etape('m1-e3')] },
    { id: 'm2', prerequis: ['m1'], etapes: [etape('m2-e1'), etape('m2-e2')] },
    { id: 'm3', prerequis: ['m1'], etapes: [etape('m3-e1'), etape('m3-e2')] },
  ],
};
const catalogue = {
  videos: [
    { id: 'v-m1-e1', niveau: 'intermediaire', type: 'gammes', vues: 999, duree: 600 },
    { id: 'deja-vue', niveau: 'intermediaire', type: 'gammes', vues: 900, duree: 600 },
    { id: 'gammes-2', niveau: 'intermediaire', type: 'gammes', vues: 800, duree: 600 },
    { id: 'accords-1', niveau: 'intermediaire', type: 'accords', vues: 100, duree: 600 },
    { id: 'accords-2', niveau: 'intermediaire', type: 'accords', vues: 500, duree: 600 },
    { id: 'debutante', niveau: 'debutant', type: 'accords', vues: 5000, duree: 600 },
  ],
};

const J = '2026-12-08';
const j = (n) => ajouterJours(J, n);
const retour = (etat, id, r, jour) => enregistrerRetour(etat, parcours, id, r, jour);
const seance = (etat, jour, p = parcours) => seanceDuJour(p, catalogue, etat, jour);
const resume = (items) => items.map((i) => `${i.raison}:${i.etapeId ?? i.videoId}`);
const acquerir = (etat, ids, jour, r = 'bien') => ids.reduce((e, id) => retour(e, id, r, jour), etat);
const TOUTES = parcours.modules.flatMap((m) => m.etapes.map((e) => e.id));

test('état vide : la première étape, et rien d’autre', () => {
  const etat = etatInitial(J);
  assert.equal(prochaineEtape(parcours, etat).etape.id, 'm1-e1');
  assert.deepEqual(resume(seance(etat, J).items), ['nouvelle:m1-e1']);
});

test('« bien » : acquis, boîte 1, révision à J+2 ; « facile » : boîte 2, J+4', () => {
  const bien = retour(etatInitial(J), 'm1-e1', 'bien', J).etapes['m1-e1'];
  assert.deepEqual([bien.acquis, bien.boite, bien.prochaine, bien.essais, bien.derniere], [true, 1, j(2), 1, J]);
  const facile = retour(etatInitial(J), 'm1-e1', 'facile', J).etapes['m1-e1'];
  assert.deepEqual([facile.boite, facile.prochaine], [2, j(4)]);
});

test('la boîte plafonne à 5 (30 jours)', () => {
  let etat = etatInitial(J);
  for (let i = 0; i < 5; i++) etat = retour(etat, 'm1-e1', 'facile', J);
  assert.deepEqual([etat.etapes['m1-e1'].boite, etat.etapes['m1-e1'].prochaine], [5, j(30)]);
});

test('une fois « difficile » : non acquise, reproposée le lendemain', () => {
  const etat = retour(etatInitial(J), 'm1-e1', 'difficile', J);
  assert.equal(etat.etapes['m1-e1'].acquis, false);
  assert.deepEqual(resume(seance(etat, j(1)).items), ['nouvelle:m1-e1']);
});

test('deux « difficile » : la séance commence par l’étape précédente en appui', () => {
  let etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  etat = retour(etat, 'm1-e2', 'difficile', j(1));
  etat = retour(etat, 'm1-e2', 'difficile', j(2));
  assert.deepEqual(resume(seance(etat, j(3)).items), ['appui:m1-e1', 'nouvelle:m1-e2']);
});

test('trois « difficile » : acquise, boîte 0, révision à J+1', () => {
  let etat = etatInitial(J);
  for (let i = 0; i < 3; i++) etat = retour(etat, 'm1-e1', 'difficile', j(i));
  const e = etat.etapes['m1-e1'];
  assert.deepEqual([e.acquis, e.boite, e.prochaine, e.difficilesDeSuite], [true, 0, j(3), 3]);
});

test('une étape acquise le reste après « difficile »', () => {
  let etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  etat = retour(etat, 'm1-e1', 'difficile', j(2));
  assert.deepEqual([etat.etapes['m1-e1'].acquis, etat.etapes['m1-e1'].boite], [true, 0]);
});

test('prérequis : module indisponible jamais proposé, parallèles dans l’ordre', () => {
  const [m1, m2, m3] = parcours.modules;
  let etat = etatInitial(J);
  assert.equal(moduleDisponible(parcours, m2, etat), false);
  etat = acquerir(etat, ['m1-e1', 'm1-e2', 'm1-e3'], J);
  assert.equal(moduleTermine(m1, etat), true);
  assert.equal(moduleDisponible(parcours, m3, etat), true);
  assert.equal(prochaineEtape(parcours, etat).etape.id, 'm2-e1');
});

test('un module aux prérequis non terminés est sauté', () => {
  const p = { modules: [
    { id: 'a', prerequis: [], etapes: [etape('a1')] },
    { id: 'b', prerequis: ['c'], etapes: [etape('b1')] },
    { id: 'c', prerequis: [], etapes: [etape('c1')] },
  ] };
  const etat = enregistrerRetour(etatInitial(J), p, 'a1', 'bien', J);
  assert.equal(prochaineEtape(p, etat).etape.id, 'c1');
});

test('révisions : la plus en retard d’abord, une seule s’il y a du nouveau', () => {
  let etat = retour(etatInitial(J), 'm1-e1', 'facile', j(-6)); // prochaine J-2
  etat = retour(etat, 'm1-e2', 'bien', j(-10)); // prochaine J-8
  assert.deepEqual(revisionsDues(parcours, etat, J).map((r) => r.etape.id), ['m1-e2', 'm1-e1']);
  etat = { ...etat, dernierRetourNouvelle: 'bien' };
  assert.deepEqual(resume(seance(etat, J).items), ['revision:m1-e2', 'nouvelle:m1-e3']);
});

test('parcours terminé : deux révisions au plus et une découverte', () => {
  let etat = acquerir(etatInitial(J), TOUTES, j(-20));
  etat = enregistrerVue(etat, 'deja-vue', j(-5));
  const items = seance(etat, J).items;
  assert.deepEqual(items.filter((i) => i.raison === 'revision').length, 2);
  // type le moins vu (accords), puis la plus vue ; jamais une vidéo du parcours ni déjà vue
  assert.equal(items.at(-1).raison, 'decouverte');
  assert.equal(items.at(-1).videoId, 'accords-2');
});

test('séance stable dans la journée, recalculée le lendemain', () => {
  const premiere = seance(etatInitial(J), J);
  const apres = retour(premiere.etat, 'm1-e1', 'bien', J);
  assert.deepEqual(seance(apres, J).items, premiere.items);
  assert.deepEqual(resume(seance(apres, j(1)).items), ['nouvelle:m1-e2']);
});

test('plus de 30 minutes : les révisions sont retirées, pas la nouvelle', () => {
  const long = { modules: [{ id: 'm1', prerequis: [], etapes: [etape('a', 20), etape('b', 20)] }] };
  const etat = enregistrerRetour(etatInitial(J), long, 'a', 'bien', j(-5));
  assert.deepEqual(resume(seanceDuJour(long, catalogue, etat, J).items), ['nouvelle:b']);
});

test('après « facile » sur une nouvelle étape : deux nouvelles du même module', () => {
  const etat = retour(etatInitial(J), 'm1-e1', 'facile', J);
  assert.equal(etat.dernierRetourNouvelle, 'facile');
  assert.deepEqual(resume(seance(etat, j(1)).items), ['nouvelle:m1-e2', 'nouvelle:m1-e3']);
});

test('« facile » sur une révision ne change pas le dernier retour nouvelle', () => {
  let etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  etat = retour(etat, 'm1-e1', 'facile', j(2));
  assert.equal(etat.dernierRetourNouvelle, 'bien');
});

test('encore une étape : ajoutée une seule fois, et item fait', () => {
  let { etat, items } = seance(etatInitial(J), J);
  assert.equal(itemFait(items[0], etat, J), false);
  etat = retour(etat, 'm1-e1', 'bien', J);
  assert.equal(itemFait(items[0], etat, J), true);
  etat = etendreSeance(parcours, etat, J);
  etat = etendreSeance(parcours, etat, J);
  assert.deepEqual(resume(etat.seance.items), ['nouvelle:m1-e1', 'nouvelle:m1-e2']);
  assert.equal(itemFait({ videoId: 'x' }, enregistrerVue(etat, 'x', J), J), true);
});

test('série de jours', () => {
  assert.equal(serie([J], J), 1);
  assert.equal(serie([j(-1), J], J), 2);
  assert.equal(serie([j(-3), j(-2)], J), 0);
  assert.equal(serie([j(-1)], J), 1);
  assert.equal(serie([], J), 0);
});

test('progression', () => {
  const etat = acquerir(etatInitial(J), ['m1-e1'], J);
  const p = progression(parcours, etat);
  assert.deepEqual([p.acquises, p.total, p.pourcent, p.moduleCourant.id], [1, 7, 14, 'm1']);
});

test('badges, dont le retour après 8 jours d’absence', () => {
  const ids = (etat, jour) => badgesObtenus(parcours, etat, jour).map((b) => b.id);
  assert.deepEqual(ids(etatInitial(J), J), []);
  let etat = retour(etatInitial(J), 'm1-e1', 'bien', j(-8));
  assert.deepEqual(ids(etat, j(-8)), ['premiere-etape']);
  etat = retour(etat, 'm1-e2', 'bien', J);
  assert.ok(ids(etat, J).includes('retour'));
  etat = acquerir(etatInitial(J), TOUTES, J);
  for (const v of ['a', 'b', 'c', 'd', 'e']) etat = enregistrerVue(etat, v, J);
  assert.deepEqual(ids(etat, J), ['premiere-etape', 'premier-module', 'mi-parcours', 'parcours', 'exploratrice']);
});

test('dates : changement d’heure et fin d’année', () => {
  assert.equal(ajouterJours('2026-03-28', 2), '2026-03-30');
  assert.equal(ajouterJours('2026-12-31', 1), '2027-01-01');
  assert.equal(jourLocal(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

test('sauvegarde : aller-retour accepté, entrées invalides refusées', () => {
  const etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  assert.equal(validerSauvegarde(JSON.parse(JSON.stringify(exporter(etat, J)))).ok, true);
  for (const mauvais of [{}, null, 'texte', { app: 'x' }, { ...etat, version: 2 },
    { ...etat, jours: ['hier'] }, { ...etat, etapes: [] }, { ...etat, favoris: {} }]) {
    const r = validerSauvegarde(mauvais);
    assert.equal(r.ok, false);
    assert.ok(r.erreur);
  }
});

test('favoris', () => {
  const un = basculerFavori(etatInitial(J), 'abc');
  assert.deepEqual(un.favoris, ['abc']);
  assert.deepEqual(basculerFavori(un, 'abc').favoris, []);
});

test('immutabilité des arguments', () => {
  const { etat } = seance(retour(etatInitial(J), 'm1-e1', 'bien', J), J);
  const copie = structuredClone(etat);
  retour(etat, 'm1-e2', 'facile', j(1));
  enregistrerVue(etat, 'x', j(1));
  basculerFavori(etat, 'x');
  seance(etat, j(1));
  etendreSeance(parcours, etat, J);
  assert.deepStrictEqual(etat, copie);
});

test('un même jour n’est jamais en double', () => {
  let etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  etat = retour(etat, 'm1-e2', 'bien', J);
  etat = enregistrerVue(etat, 'x', J);
  assert.deepEqual(etat.jours, [J]);
});

const vraiParcours = JSON.parse(readFileSync(new URL('../app/data/parcours.json', import.meta.url), 'utf8'));
const vraiesEtapes = vraiParcours.modules.flatMap((m) => m.etapes);

test('consigne découpée sans rien perdre du texte', () => {
  for (const e of vraiesEtapes) {
    assert.equal(decouperConsigne(e.consigne).map((s) => s.texte).join(''), e.consigne, e.id);
  }
});

test('minutages cliquables : seulement les points de départ', () => {
  const attendus = {
    'm1-e1': [376], 'm1-e4': [143], 'm2-e3': [], 'm4-e1': [20], 'm7-e3': [17, 171],
    'm7-e4': [287], 'm8-e3': [], 'm10-e1': [], 'm9-e4': [78],
  };
  for (const [id, secondes] of Object.entries(attendus)) {
    const consigne = vraiesEtapes.find((e) => e.id === id).consigne;
    assert.deepEqual(decouperConsigne(consigne).filter((s) => s.secondes !== null).map((s) => s.secondes), secondes, id);
  }
});

test('étape suivante de la séance', () => {
  const items = [{ etapeId: 'm1-e1' }, { etapeId: 'm1-e2' }];
  const etat = retour(etatInitial(J), 'm1-e1', 'bien', J);
  assert.equal(itemSuivant(items, etat, J), items[1]);
  assert.equal(itemSuivant(items, retour(etat, 'm1-e2', 'bien', J), J), null);
  assert.equal(itemSuivant([], etat, J), null);
});

test('prochaine récompense', () => {
  assert.equal(prochainBadge(parcours, etatInitial(J), J).id, 'premiere-etape');
  let etat = acquerir(etatInitial(J), TOUTES, J);
  for (const v of ['a', 'b', 'c', 'd', 'e']) etat = enregistrerVue(etat, v, J);
  etat = { ...etat, jours: [j(-20), j(-9), j(-8), j(-7), j(-6), j(-5), j(-4), j(-3), j(-2), j(-1), J] };
  assert.equal(prochainBadge(parcours, etat, J), null);
});

test('compatibilité : une progression déjà enregistrée reste acceptée', () => {
  const ancienne = {
    app: 'piano-coach', version: 1, prenom: 'Martine', creeLe: '2026-12-01',
    etapes: { 'm1-e1': { boite: 1, acquis: true, difficilesDeSuite: 0, essais: 1, derniere: '2026-12-07', prochaine: '2026-12-09' } },
    dernierRetourNouvelle: 'bien', jours: ['2026-12-07'], vues: {}, favoris: ['tEtukfFv3Wk'],
    seance: { jour: '2026-12-07', items: [{ etapeId: 'm1-e1', raison: 'nouvelle' }] },
  };
  assert.equal(validerSauvegarde(ancienne).ok, true);
  assert.equal(seanceDuJour(vraiParcours, catalogue, ancienne, '2026-12-07').items, ancienne.seance.items);
  assert.deepEqual(resume(seanceDuJour(vraiParcours, catalogue, ancienne, J).items), ['nouvelle:m1-e2']);
});

const PROFS = [
  { id: 'pianote', langue: 'en' }, { id: 'pianoenligne', langue: 'fr' },
  { id: 'grandouvert', langue: 'fr' }, { id: 'legaud', langue: 'fr' },
];
const arpege = (id, prof, vues, autres = {}) => ({ id, prof, vues, niveau: 'debutant', type: 'arpeges', ...autres });

test('langue d’une vidéo : anglais par défaut', () => {
  assert.equal(langueDe(catalogue, catalogue.videos[0]), 'en');
  assert.equal(langueDe({ profs: PROFS }, { prof: 'legaud' }), 'fr');
});

test('le même sujet en français : trois vidéos, une par prof, jamais vues', () => {
  const anglaise = arpege('en', 'pianote', 9999);
  const c = { profs: PROFS, videos: [
    anglaise,
    arpege('pel-1', 'pianoenligne', 500), arpege('pel-2', 'pianoenligne', 400),
    arpege('go-1', 'grandouvert', 300), arpege('el-1', 'legaud', 200),
    arpege('vue', 'legaud', 1000),
    arpege('inter', 'grandouvert', 800, { niveau: 'intermediaire' }),
    arpege('gamme', 'grandouvert', 800, { type: 'gammes' }),
  ] };
  const etat = enregistrerVue(etatInitial(J), 'vue', J);
  assert.deepEqual(memeSujetEnFrancais(c, anglaise, etat).map((v) => v.id), ['pel-1', 'go-1', 'el-1']);
  assert.deepEqual(memeSujetEnFrancais(c, c.videos[1], etat), []);
  assert.deepEqual(memeSujetEnFrancais(c, arpege('x', 'pianote', 1, { type: 'rythme' }), etat), []);
});

test('découverte : une vidéo française passe devant', () => {
  const c = { profs: PROFS, videos: [...catalogue.videos,
    { id: 'francaise', prof: 'legaud', niveau: 'intermediaire', type: 'gammes', vues: 1, duree: 600 }] };
  const etat = enregistrerVue(acquerir(etatInitial(J), TOUTES, j(-20)), 'deja-vue', j(-5));
  assert.equal(seanceDuJour(parcours, c, etat, J).items.at(-1).videoId, 'francaise');
});

test('sauvegarde : des identifiants inconnus restent acceptés', () => {
  const etat = { ...enregistrerVue(etatInitial(J), 'inconnue', J), favoris: ['autre-inconnue'] };
  assert.equal(validerSauvegarde(etat).ok, true);
});

test('favoris : horodatage du dernier clic, facultatif', () => {
  const h = '2026-12-08T10:00:00.000Z';
  assert.deepEqual(etatInitial(J).favorisLe, {});
  const un = basculerFavori(etatInitial(J), 'x', h);
  assert.deepEqual([un.favoris, un.favorisLe], [['x'], { x: h }]);
  const sans = basculerFavori(etatInitial(J), 'x');
  assert.deepEqual([sans.favoris, sans.favorisLe], [['x'], {}]);
});

test('sauvegarde : favorisLe absent ou objet, rien d’autre', () => {
  const { favorisLe, ...vieille } = etatInitial(J);
  assert.equal(validerSauvegarde(vieille).ok, true);
  for (const mauvais of [[], 'x', 3, null]) assert.equal(validerSauvegarde({ ...vieille, favorisLe: mauvais }).ok, false);
});
