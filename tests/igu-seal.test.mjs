// Tests du joint de scellement sous Node : node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../js/igu-seal-calc.js');
const K = require('./igu-seal-cases.js');

test('épaisseurs équivalentes des feuilletés (ω = 0)', () => {
  for (const [t, e] of [['33.1', 3.78], ['44.2', 5.04], ['55.2', 6.30], ['66.2', 7.56], ['444', 5.77], ['10.5', 10.5], ['4+4', 5.04]]) assert.ok(Math.abs(S.parseGlass(t).eq - e) < 0.01, t);
});
test('coefficient δ (carré ≈ 0,43 ; B/A = 2 ≈ 0,509)', () => {
  assert.ok(Math.abs(S.coeffs(1, 1, 0).delta - 0.43) < 0.005);
  assert.ok(Math.abs(S.coeffs(1, 2, 0).delta - 0.509) < 0.002);
});
for (const c of K.CASES) {
  test(c.name, () => {
    const R = S.compute(K.state(c));
    assert.ok(R.valid, R.warnings.join(' '));
    c.R.forEach((r, i) => assert.ok(Math.abs(R.reactions[i].R - r) <= K.TOL, `${R.reactions[i].label} : ${R.reactions[i].R.toFixed(3)} au lieu de ${r}`));
  });
}
test('abaque CEKAL Pvi 013js09 (44.2-16-4, 44 °C, 100 → 400 m, seuil 1,12)', () => {
  for (const s1 of K.range(150, 750)) for (const s2 of K.range(150, 750)) {
    const R = S.compute(K.abaqueState(s1, s2)), ko = R.reactions[0].R > 1.12, exp = (K.ABAQUE_KO[s1] || []).includes(s2);
    assert.equal(ko, exp, `${s1} × ${s2} : R = ${R.reactions[0].R.toFixed(3)}`);
  }
});
