// Tests du Build-Up sous Node, module par module : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../js/glazing-model.js');
const T = require('../js/thermal-calc.js');
const OP = require('../js/glazing-optics.js');
const SV = require('../js/glazing-svg.js');
const K = require('./thermal-cases.js');

// ---------- modèle de composition ----------
test('saisie rapide : texte → modèle → texte, épaisseur totale', () => {
  for (const [txt, norm, tot] of K.TEXTS) {
    const c = M.parse(txt);
    assert.equal(M.serialize(c), norm, txt);
    assert.equal(M.serialize(M.parse(norm)), norm, `${norm} (idempotence)`);
    assert.ok(Math.abs(M.totals(c).total - tot) < 1e-9, `${txt} : ${M.totals(c).total} au lieu de ${tot}`);
  }
});
test('saisies invalides refusées avec un message', () => {
  for (const s of K.BAD) assert.throws(() => M.parse(s), Error, JSON.stringify(s));
});
test('feuilletés : PVB 0,38 et SentryGlas 0,89 par film', () => {
  assert.equal(M.parse('44.2').layers[0].inter.e, 0.76);
  assert.equal(M.parse('55.2SG').layers[0].inter.e, 1.78);
  assert.equal(M.parse('66.4A').layers[0].inter.e, 1.52);
});
test('retournement : ρ ↔ ρ′, ε ext ↔ ε int, couche ext ↔ int', () => {
  const L = M.parse('4#2').layers[0];
  L.opt = { tau: 0.62, rho: 0.22, rhop: 0.27, eExt: 0.89, eInt: 0.03 };
  M.flip(L);
  assert.deepEqual(L.opt, { tau: 0.62, rho: 0.27, rhop: 0.22, eExt: 0.03, eInt: 0.89 });
  assert.deepEqual(L.coat, ['ext']);
});
test('produit affecté : orienté selon la face de couche de la composition', () => {
  const p = { id: 'x', nom: 'x', face_couche: 'int', tau_e: 0.62, rho_e: 0.22, rho_e_prime: 0.27, eps_face_ext: 0.89, eps_face_int: 0.03 };
  const c = M.parse('4#2-16Ar85-4-16Ar85-4#5'), S = M.structure(c);
  M.applyProduct(S.comps[0], p); M.applyProduct(S.comps[2], p);
  assert.equal(S.comps[0].opt.eInt, 0.03);
  assert.deepEqual(S.comps[2].opt, { tau: 0.62, rho: 0.27, rhop: 0.22, eExt: 0.03, eInt: 0.89 });   // C.13 verre 3
});
test('avertissements : lame hors 6-24 mm, propriétés manquantes, plus de 3 composants', () => {
  const w = M.warnings(M.parse('4-4-4-16-4-16-4'));
  assert.ok(w.some((x) => /4 composants/.test(x)));
  assert.ok(w.some((x) => /Lame 1 de 4 mm/.test(x)));
  assert.ok(w.some((x) => /propriétés optiques/.test(x)));
});

// ---------- propriétés optiques des composants ----------
test('verres et feuilleté : τ_e proches des fiches publiées', () => {
  for (const [e, t] of [[4, 0.86], [6, 0.84], [8, 0.82], [10, 0.80]]) assert.ok(Math.abs(OP.pane('clear', e).t - t) <= 0.02, `clair ${e} mm`);
  for (const [e, t] of [[4, 0.91], [10, 0.89]]) assert.ok(Math.abs(OP.pane('xclear', e).t - t) <= 0.015, `extra-clair ${e} mm`);
  const lam = OP.component([{ t: 'g', glass: 'clear', e: 4 }, { t: 'i', mat: 'PVB', e: 0.76 }, { t: 'g', glass: 'clear', e: 4 }]);
  assert.ok(Math.abs(lam.tau - 0.76) <= 0.01);
});
test('couche : valeurs de la fiche restituées sur la feuille porteuse, dans les deux sens', () => {
  const c = { tau: 0.59, rho: 0.29, rhop: 0.25, eps: 0.03 };
  const a = OP.component([{ t: 'k', coat: c }, { t: 'g', glass: 'clear', e: 4 }]), b = OP.component([{ t: 'g', glass: 'clear', e: 4 }, { t: 'k', coat: c }]);
  for (const [x, y] of [[a.tau, 0.59], [a.rho, 0.29], [a.rhop, 0.25], [b.rho, 0.25], [b.rhop, 0.29]]) assert.ok(Math.abs(x - y) < 1e-9);
  assert.equal(a.eExt, 0.03); assert.equal(b.eInt, 0.03);
});
test('bibliothèque : émissivité hémisphérique → ε_n, absorption d’un verre fabricant', () => {
  assert.ok(Math.abs(OP.epsNormal(0.84) - 0.892) < 0.002);
  assert.ok(Math.abs(OP.epsNormal(T.epsC(0.03)) - 0.03) < 1e-9);
  const k = OP.kFromPane(0.871, 4);
  assert.ok(Math.abs(OP.component([{ t: 'g', glass: 'prod', prod: { k }, e: 4 }]).tau - 0.871) < 1e-9);
});
test('lignes → composition, ordres invalides refusés', () => {
  const cz = { tau: 0.59, rho: 0.29, rhop: 0.25, eps: 0.03 };
  const ok = OP.toComp([{ t: 'g', glass: 'clear', e: 6 }, { t: 'c', gas: 'ar', e: 16 }, { t: 'k', kind: 'lowe', coat: cz }, { t: 'g', glass: 'clear', e: 4 }, { t: 'i', mat: 'PVB', e: 0.76 }, { t: 'g', glass: 'clear', e: 4 }]);
  assert.ok(ok.ok); assert.equal(ok.comp.layers[2].t, 'lam'); assert.deepEqual(ok.comp.layers[2].coat, ['ext']); assert.equal(ok.comp.layers[1].gas.f, 0.9);
  assert.ok(T.compute(ok.comp, { preset: 'conv' }).valid);
  assert.equal(OP.toComp([{ t: 'g', e: 6 }, { t: 'g', e: 4 }]).ok, false);
  assert.equal(OP.toComp([{ t: 'g', e: 6 }, { t: 'i', mat: 'PVB', e: 0.76 }, { t: 'c', gas: 'air', e: 16 }, { t: 'g', e: 4 }]).ok, false);
  assert.equal(OP.toComp([{ t: 'k', kind: 'lowe', coat: cz }, { t: 'c', gas: 'air', e: 16 }, { t: 'g', e: 4 }]).ok, false);
});

// ---------- moteur thermique ----------
test('gaz NF P 78-470 annexe A et émissivité corrigée', () => {
  const ar = T.gasProps({ g: 'ar', f: 1 }, 20), air = T.gasProps({ g: 'air', f: 1 }, 30);
  assert.equal(ar.lam, 1.734e-2); assert.equal(ar.rho, 1.640);
  assert.ok(Math.abs(air.lam - 2.656e-2) < 1e-12);
  const mix = T.gasProps({ g: 'ar', f: 0.9 }, 20);
  assert.ok(Math.abs(mix.c - (0.9 * 519 + 0.1 * 1008)) < 1e-9);   // NF EN 673 éq. 10
  assert.ok(Math.abs(T.epsC(0.89) - 0.8376) < 1e-4);
  assert.ok(Math.abs(T.convA(90).A - 0.035) < 1e-12 && Math.abs(T.convA(90).n - 0.38) < 1e-12);
  assert.ok(Math.abs(T.convA(67.5).A - 0.0675) < 1e-12);
});
for (const c of K.CASES) {
  test(`NF P 78-470 ${c.id} : α_e ± 0,0005, T ± 1 °C`, () => {
    const R = T.compute(K.comp(M, c), K.cond(c));
    assert.ok(R.valid, R.warnings.join(' '));
    c.ae.forEach((a, i) => assert.ok(Math.abs(R.ae[i] - a) <= K.TOL_AE, `α_e${i + 1} = ${R.ae[i].toFixed(4)} au lieu de ${a}`));
    c.T.forEach((t, i) => assert.ok(Math.abs(R.T[i] - t) <= K.TOL_T, `T${i + 1} = ${R.T[i].toFixed(2)} au lieu de ${t}`));
  });
}
test('composant seul, option conduction, hors domaine', () => {
  const one = M.parse('6'); one.layers[0].opt = { tau: 0.81, rho: 0.07, rhop: 0.07, eExt: 0.89, eInt: 0.89 };
  const R1 = T.compute(one, { preset: 'conv' });
  assert.ok(R1.valid && Math.abs(R1.ae[0] - 0.12) < 1e-12);
  const c = K.comp(M, K.CASES[0]), Rc = T.compute(c, { preset: 'conv', conduction: true }), R0 = T.compute(c, { preset: 'conv' });
  assert.ok(Rc.valid && Rc.faces[0][0] !== Rc.faces[0][1]);
  assert.ok(Math.abs(Rc.T[0] - R0.T[0]) < 0.5);
  assert.equal(T.compute(M.parse('4-16-4-16-4-16-4'), { preset: 'conv' }).valid, false);
});

// ---------- coupe SVG ----------
test('coupe SVG : une zone cliquable par couche, mode températures', () => {
  const c = K.comp(M, K.CASES[4]), R = T.compute(c, K.cond(K.CASES[4]));
  const s = SV.svg(c, { mode: 'comp' }), st = SV.svg(c, { mode: 'temp', th: R });
  assert.equal((s.match(/data-idx="/g) || []).length, 5);
  assert.ok(/#2/.test(s) && /#5/.test(s));
  assert.ok(/T ext\./.test(st) && /lame/.test(st) && /NF P 78-470 § 6\.2\.2/.test(st));
});

// ---------- bibliothèque publiée (data/) ----------
test('bibliothèque IGDB publiée : métadonnées, licence et champs attendus', () => {
  const j = JSON.parse(readFileSync(new URL('../data/igsdb-library.json', import.meta.url), 'utf8'));
  const m = JSON.parse(readFileSync(new URL('../data/igsdb-library.meta.json', import.meta.url), 'utf8'));
  assert.equal(j.license, 'CC BY-ND 4.0'); assert.equal(m.count, j.products.length); assert.ok(m.igdb_version);
  for (const p of j.products) {
    const s = p.integrated_spectral_averages_summary;
    assert.ok(p.id && p.name && p.manufacturer_name && +p.thickness > 0, String(p.id));
    for (const k of ['tf_sol', 'rf_sol', 'rb_sol']) assert.ok(s[k] >= 0 && s[k] <= 1, `${p.id}.${k}`);
  }
  assert.ok(!/Token\s+[0-9a-f]{20,}/i.test(JSON.stringify(j)), 'aucun jeton dans le fichier');
});
