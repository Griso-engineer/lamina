// Tests de l'index et de la recherche dans la bibliothèque (node --test tests/)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const X = require('../js/library-index.js');
const K = require('./library-cases.js');
const lib = JSON.parse(readFileSync(new URL('../data/igsdb-library.json', import.meta.url), 'utf8'));
const overrides = JSON.parse(readFileSync(new URL('../data/library-overrides.json', import.meta.url), 'utf8'));
const before = JSON.stringify(lib.products);
const I = X.build(lib.products, { overrides });

test('normalisation : type, fabricant et famille de 20 produits réels', () => {
  for (const [id, name, type, maker, family] of K.NORM) {
    const x = I.find((e) => e.src === 'igdb' && e.rec.id === id);
    assert.ok(x, `${id} absent`); assert.equal(x.name, name);
    assert.equal(x.type, type, `${name} : type`); assert.equal(x.maker, maker, `${name} : fabricant`); assert.equal(x.family, family, `${name} : famille`);
  }
});
test('recherche : bons produits en tête, faute de frappe tolérée', () => {
  for (const [q, re] of K.SEARCH) { const r = X.search(I, q); assert.ok(r.length && re.test(r[0].name), `« ${q} » → ${r[0] && r[0].name}`); }
});
test('filtres : type + fabricant + plage de τv, comptes vérifiés par comptage direct', () => {
  for (const [f, n] of K.FILTERS) {
    const F = {}; for (const k of ['type', 'maker']) if (f[k]) F[k] = new Set(f[k]); if (f.tauV) F.tauV = f.tauV;
    const got = X.filter(I, F).length;
    const direct = I.filter((x) => (!f.type || f.type.includes(x.type)) && (!f.maker || f.maker.includes(x.maker)) && (!f.tauV || (x.tauV != null && x.tauV >= f.tauV[0] && x.tauV <= f.tauV[1]))).length;
    assert.equal(got, direct); if (n != null) assert.equal(got, n);
    const fc = X.facets(I, F); assert.equal(Array.from(fc.type.entries()).filter(([t]) => !f.type || f.type.includes(t)).reduce((s, [, c]) => s + c, 0), got);
  }
});
test('intégrité : valeurs mesurées identiques avant et après indexation', () => {
  assert.equal(JSON.stringify(lib.products), before);
  for (const x of I.filter((e) => e.src === 'igdb')) {
    const s = x.rec.integrated_spectral_averages_summary;
    assert.equal(x.tauV, s.tf_vis); assert.equal(x.tauE, s.tf_sol); assert.equal(x.rhoE, s.rf_sol); assert.equal(x.rhoEprime, s.rb_sol);
    assert.equal(x.epsFront, x.rec.emissivity_front); assert.equal(x.epsBack, x.rec.emissivity_back);
  }
});
