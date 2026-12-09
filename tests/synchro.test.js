import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ALPHABET, normaliserCode, nettoyer, fusionner, aDesProgres, codeDuLien } from '../app/js/synchro.js';
import {
  etatInitial, enregistrerRetour, enregistrerVue, basculerFavori, seanceDuJour, validerSauvegarde, exporter,
} from '../app/js/coach.js';

const lire = (chemin) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf8'));
const parcours = lire('../app/data/parcours.json');
const catalogue = lire('../app/data/catalogue.json');
const txt = (x) => JSON.stringify(x);
const H = (jour, heure = '10') => `2026-12-${jour}T${heure}:00:00.000Z`;

const releve = (autres = {}) => ({
  boite: 1, acquis: true, difficilesDeSuite: 0, essais: 1, derniere: '2026-12-07', prochaine: '2026-12-09', ...autres,
});
const base = (autres = {}) => ({ ...etatInitial('2026-12-01'), ...autres });

// la sauvegarde « compatibilité » de coach.test.js
const ancienne = {
  app: 'piano-coach', version: 1, prenom: 'Martine', creeLe: '2026-12-01',
  etapes: { 'm1-e1': releve() },
  dernierRetourNouvelle: 'bien', jours: ['2026-12-07'], vues: {}, favoris: ['tEtukfFv3Wk'],
  seance: { jour: '2026-12-07', items: [{ etapeId: 'm1-e1', raison: 'nouvelle' }] },
};

const ETATS = [
  base(),
  ancienne,
  base({
    prenom: 'Zoé', creeLe: '2026-11-15', etapes: { 'm1-e1': releve({ acquis: false, derniere: '2026-12-08', essais: 3 }) },
    dernierRetourNouvelle: 'difficile', jours: ['2026-12-08', '2026-11-15'], vues: { abc: '2026-12-08', toString: '2026-12-02' },
    favoris: ['b', 'a'], favorisLe: { a: H('02'), c: H('05') },
    seance: { jour: '2026-12-08', items: [{ videoId: 'abc', raison: 'decouverte' }] },
  }),
  base({
    prenom: 'Anne', etapes: { 'm1-e1': releve({ boite: 2 }), 'm1-e2': releve({ derniere: '2026-12-08' }) },
    dernierRetourNouvelle: 'facile', vues: { abc: '2026-12-03' }, favorisLe: { a: H('03'), b: H('03') }, favoris: ['b'],
    seance: { jour: '2026-12-08', items: [{ etapeId: 'm1-e2', raison: 'nouvelle' }, { etapeId: 'm1-e1', raison: 'revision' }] },
  }),
  base({ favoris: ['c', 'toString'], favorisLe: { c: H('05') }, dernierRetourNouvelle: 'bien', jours: ['2026-12-03'] }),
  base({
    creeLe: '2026-10-01', etapes: { 'm1-e1': releve({ essais: 2, difficilesDeSuite: 1 }) }, dernierRetourNouvelle: null,
    favorisLe: { c: H('05') }, seance: { jour: '2026-12-08', items: [{ etapeId: 'm1-e3', raison: 'nouvelle' }] },
  }),
];

test('code : saisie tolérante', () => {
  assert.equal(ALPHABET.length, 31);
  assert.doesNotMatch(ALPHABET, /[01OIL]/);
  assert.equal(normaliserCode('abcd efgh jkmn'), 'ABCD-EFGH-JKMN');
  assert.equal(normaliserCode('ABCDEFGHJKMN'), 'ABCD-EFGH-JKMN');
  assert.equal(normaliserCode(' abcd-efgh-jkmn '), 'ABCD-EFGH-JKMN');
});

test('code : refuse les mauvaises longueurs, 0 O 1 I L et les non-chaînes', () => {
  for (const mauvais of ['ABCDEFGHJKM', 'ABCDEFGHJKMNP', '', ...[...'0O1IL'].map((c) => `ABCDEFGHJKM${c}`),
    null, undefined, 123456789012, {}, ['ABCDEFGHJKMN']]) {
    assert.equal(normaliserCode(mauvais), null, String(mauvais));
  }
});

test('nettoyer : garde une ancienne sauvegarde', () => {
  assert.deepStrictEqual(JSON.parse(txt(nettoyer(ancienne))), { ...ancienne, favorisLe: {} });
});

test('nettoyer : supprime exporteLe et les champs inconnus', () => {
  const propre = nettoyer({ ...exporter(ancienne, '2026-12-08'), surprise: 1 });
  assert.equal('exporteLe' in propre, false);
  assert.equal('surprise' in propre, false);
});

test('nettoyer : refuse les clés dangereuses', () => {
  for (const cle of ['__proto__', 'constructor', 'prototype', 'a b', 'x'.repeat(65), '']) {
    const piege = (valeur) => JSON.parse(`{${txt(cle)}:${txt(valeur)}}`);
    assert.equal(nettoyer(base({ etapes: piege(releve()) })), null, `étape ${cle}`);
    assert.equal(nettoyer(base({ vues: piege('2026-12-01') })), null, `vue ${cle}`);
    assert.equal(nettoyer(base({ favorisLe: piege(H('01')) })), null, `favorisLe ${cle}`);
    assert.equal(nettoyer(base({ favoris: [cle] })), null, `favori ${cle}`);
  }
});

test('nettoyer : refuse les types faux, les dates invalides et les relevés incomplets', () => {
  const sans = (champ) => { const r = releve(); delete r[champ]; return r; };
  const mauvais = [
    null, 'x', [], { ...base(), app: 'x' }, { ...base(), version: 2 },
    base({ etapes: [] }), base({ vues: [] }), base({ jours: {} }), base({ favoris: {} }), base({ favorisLe: [] }),
    base({ prenom: 3 }), base({ prenom: 'x'.repeat(31) }), base({ creeLe: 'hier' }), base({ dernierRetourNouvelle: 4 }),
    base({ jours: ['hier'] }), base({ vues: { a: '1/12' } }), base({ favoris: [3] }), base({ favorisLe: { a: '2026-12-01' } }),
    ...Object.keys(releve()).map((champ) => base({ etapes: { a: sans(champ) } })),
    ...[{ boite: 6 }, { boite: 1.5 }, { essais: -1 }, { essais: 100001 }, { difficilesDeSuite: '0' }, { acquis: 'oui' },
      { derniere: 'x' }, { prochaine: null }].map((a) => base({ etapes: { a: releve(a) } })),
  ];
  mauvais.forEach((m, i) => assert.equal(nettoyer(m), null, `cas ${i}`));
});

test('nettoyer : refuse les dépassements de limites', () => {
  const objet = (n, v) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, v]));
  const liste = (n) => Array.from({ length: n }, (_, i) => `k${i}`);
  assert.ok(nettoyer(base({ etapes: objet(1000, releve()) })));
  assert.equal(nettoyer(base({ etapes: objet(1001, releve()) })), null);
  assert.equal(nettoyer(base({ vues: objet(20001, '2026-12-01') })), null);
  assert.equal(nettoyer(base({ favoris: liste(5001) })), null);
  assert.equal(nettoyer(base({ favorisLe: objet(5001, H('01')) })), null);
  assert.equal(nettoyer(base({ jours: Array(10001).fill('2026-12-01') })), null);
});

test('nettoyer : une séance invalide devient null', () => {
  for (const seance of [3, {}, { jour: 'x', items: [] }, { jour: '2026-12-08', items: {} },
    { jour: '2026-12-08', items: [null] }, { jour: '2026-12-08', items: [{ raison: 'nouvelle' }] },
    { jour: '2026-12-08', items: [{ etapeId: '__proto__', raison: 'nouvelle' }] },
    { jour: '2026-12-08', items: [{ etapeId: 'a', raison: '<b>' }] }]) {
    assert.equal(nettoyer(base({ seance })).seance, null, txt(seance));
  }
});

test('nettoyer : résultat valide, stable et canonique', () => {
  for (const x of ETATS) {
    const propre = nettoyer(x);
    assert.equal(validerSauvegarde(propre).ok, true);
    assert.equal(txt(nettoyer(propre)), txt(propre));
    assert.deepEqual(Object.keys(propre), Object.keys(propre).sort());
  }
});

test('nettoyer : n’altère pas un état produit par coach.js sur le vrai parcours', () => {
  const [e1, e2] = parcours.modules[0].etapes;
  let etat = { ...etatInitial('2026-12-01'), prenom: 'Martine' };
  etat = seanceDuJour(parcours, catalogue, etat, '2026-12-01').etat;
  etat = enregistrerRetour(etat, parcours, e1.id, 'facile', '2026-12-01');
  etat = enregistrerRetour(etat, parcours, e2.id, 'difficile', '2026-12-02');
  for (const v of catalogue.videos.slice(0, 30)) etat = enregistrerVue(etat, v.id, '2026-12-02');
  for (const v of catalogue.videos.slice(0, 5)) etat = basculerFavori(etat, v.id, H('02'));
  etat = basculerFavori(etat, catalogue.videos[0].id, H('03'));
  etat = seanceDuJour(parcours, catalogue, etat, '2026-12-03').etat;
  assert.deepStrictEqual(JSON.parse(txt(nettoyer(etat))), { ...etat, favoris: [...etat.favoris].sort() });
});

test('fusionner : avec rien, rend l’autre nettoyé', () => {
  assert.equal(fusionner(null, null), null);
  for (const x of ETATS) {
    assert.equal(txt(fusionner(x, null)), txt(nettoyer(x)));
    assert.equal(txt(fusionner(null, x)), txt(nettoyer(x)));
  }
});

test('fusionner : idempotente, commutative et associative', () => {
  ETATS.forEach((a, i) => {
    assert.equal(txt(fusionner(a, a)), txt(nettoyer(a)), `idempotence ${i}`);
    ETATS.forEach((b, j) => {
      const ab = fusionner(a, b);
      assert.ok(ab, `${i},${j}`);
      assert.equal(txt(ab), txt(fusionner(b, a)), `commutativité ${i},${j}`);
      assert.equal(txt(fusionner(ab, b)), txt(ab), `absorption ${i},${j}`);
      ETATS.forEach((c, k) => {
        assert.equal(txt(fusionner(ab, c)), txt(fusionner(a, fusionner(b, c))), `associativité ${i},${j},${k}`);
      });
    });
  });
});

test('règle app et version', () => {
  const f = fusionner(ETATS[1], ETATS[2]);
  assert.deepEqual([f.app, f.version], ['piano-coach', 1]);
});

test('règle prénom : le non vide, sinon le plus grand', () => {
  assert.equal(fusionner(base(), base({ prenom: 'Anne' })).prenom, 'Anne');
  assert.equal(fusionner(base({ prenom: 'Zoé' }), base({ prenom: 'Anne' })).prenom, 'Zoé');
});

test('règle creeLe : le plus ancien', () => {
  assert.equal(fusionner(base({ creeLe: '2026-12-05' }), base({ creeLe: '2026-11-01' })).creeLe, '2026-11-01');
});

test('règle étapes : le relevé le plus récent, et « acquis » jamais perdu', () => {
  const vieux = base({ etapes: { a: releve({ derniere: '2026-12-01', acquis: true, boite: 5 }) } });
  const neuf = base({ etapes: { a: releve({ derniere: '2026-12-08', acquis: false, boite: 0 }), b: releve() } });
  const f = fusionner(vieux, neuf);
  assert.deepEqual([f.etapes.a.derniere, f.etapes.a.boite, f.etapes.a.acquis], ['2026-12-08', 0, true]);
  assert.ok(f.etapes.b);
  const plus = fusionner(base({ etapes: { a: releve({ essais: 2 }) } }), base({ etapes: { a: releve({ essais: 5 }) } }));
  assert.equal(plus.etapes.a.essais, 5);
});

test('règle dernier retour : celui du côté le plus récent', () => {
  const vieux = base({ etapes: { a: releve({ derniere: '2026-12-01' }) }, dernierRetourNouvelle: 'facile' });
  const neuf = base({ etapes: { b: releve({ derniere: '2026-12-08' }) }, dernierRetourNouvelle: 'bien' });
  assert.equal(fusionner(vieux, neuf).dernierRetourNouvelle, 'bien');
  assert.equal(fusionner(base(), base({ dernierRetourNouvelle: 'bien' })).dernierRetourNouvelle, 'bien');
});

test('règle jours et vues : union, et date la plus récente', () => {
  const f = fusionner(base({ jours: ['2026-12-03', '2026-12-01'], vues: { a: '2026-12-01' } }),
    base({ jours: ['2026-12-01', '2026-12-02'], vues: { a: '2026-12-03', b: '2026-12-02' } }));
  assert.deepEqual(f.jours, ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(f.vues, { a: '2026-12-03', b: '2026-12-02' });
});

test('règle favoris : un retrait reste retiré, un ajout plus récent l’emporte', () => {
  const avec = basculerFavori(base(), 'x', H('01'));
  const sans = basculerFavori(avec, 'x', H('02'));
  assert.deepEqual(fusionner(sans, avec).favoris, []);
  const remis = basculerFavori(sans, 'x', H('03'));
  assert.deepEqual(fusionner(sans, remis).favoris, ['x']);
  assert.equal(fusionner(sans, remis).favorisLe.x, H('03'));
  // sans horodatage (ancienne sauvegarde) : gardé, mais perd face à tout clic horodaté
  assert.deepEqual(fusionner(base({ favoris: ['x'] }), base()).favoris, ['x']);
  assert.deepEqual(fusionner(base({ favoris: ['x'] }), sans).favoris, []);
});

test('règle séance : la plus récente, puis la plus longue ; null perd', () => {
  const s = (jour, ...ids) => ({ jour, items: ids.map((etapeId) => ({ etapeId, raison: 'nouvelle' })) });
  const f = (a, b) => fusionner(base({ seance: a }), base({ seance: b })).seance;
  assert.equal(f(s('2026-12-08', 'a'), s('2026-12-07', 'a', 'b')).jour, '2026-12-08');
  assert.equal(f(s('2026-12-08', 'a'), s('2026-12-08', 'a', 'b')).items.length, 2);
  assert.equal(f(null, s('2026-12-08', 'a')).jour, '2026-12-08');
});

test('a des progrès', () => {
  assert.equal(aDesProgres(null), false);
  assert.equal(aDesProgres(base()), false);
  for (const a of [{ etapes: { a: releve() } }, { vues: { a: '2026-12-01' } }, { jours: ['2026-12-01'] }, { favoris: ['a'] }]) {
    assert.equal(aDesProgres(base(a)), true);
  }
});

test('scénario : appareil neuf, le distant est adopté tel quel', () => {
  const distant = nettoyer(ETATS[2]);
  assert.equal(txt(fusionner(null, distant)), txt(distant));
});

test('scénario : deux appareils hors ligne puis synchro A, B, A', () => {
  const [e1, e2] = parcours.modules[0].etapes;
  const depart = etatInitial('2026-12-01');
  let a = enregistrerRetour(depart, parcours, e1.id, 'bien', '2026-12-02');
  a = basculerFavori(a, 'fav-a', H('02'));
  let b = enregistrerRetour(depart, parcours, e2.id, 'facile', '2026-12-03');
  b = enregistrerVue(b, 'vue-b', '2026-12-03');
  let serveur = null;
  const synchro = (etat) => { serveur = fusionner(serveur, etat); return fusionner(etat, serveur); };
  a = synchro(a);
  b = synchro(b);
  a = synchro(a);
  assert.equal(txt(a), txt(b));
  assert.equal(txt(a), txt(serveur));
  assert.deepEqual([a.etapes[e1.id].acquis, a.etapes[e2.id].acquis, a.favoris, a.jours],
    [true, true, ['fav-a'], ['2026-12-02', '2026-12-03']]);
});

test('scénario : progression locale et serveur vide', () => {
  assert.equal(txt(fusionner(ancienne, null)), txt(nettoyer(ancienne)));
});

test('codeDuLien : lit le code après #code=', () => {
  assert.equal(codeDuLien('#code=ABCD-EFGH-JKMN'), 'ABCD-EFGH-JKMN');
  assert.equal(codeDuLien('#code=abcd%20efgh%20jkmn'), 'abcd efgh jkmn');
  assert.equal(codeDuLien('#code='), '');
  for (const autre of ['#/', '', '#/video/x', '#/videos?code=ABCD', undefined, null]) assert.equal(codeDuLien(autre), null, String(autre));
  assert.equal(codeDuLien('#code=%E0%A4%A'), null); // décodage impossible
});
