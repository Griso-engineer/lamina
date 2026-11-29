/* Cas de contrôle du joint de scellement (NF P 78-470 annexe C, essais CEKAL), tolérance ± 0,02 N/mm
   (NF P 78-470 § 11.3), et abaque CEKAL Pvi 013js09. Partagés par tests.html et tests/igu-seal.test.mjs.
   T_fab = 15 °C, h_b = 10 mm. Dimensions en mm. */
(function (root) {
  'use strict';
  const C = [
    { name: 'NF P 78-470 C.2.1', a: 500, b: 1000, glass: ['6', '4'], lames: [16], alt: [100, 400], Tg: [43, 35], R: [0.50] },
    { name: 'NF P 78-470 C.2.2', a: 500, b: 1000, glass: ['6', '44.2'], lames: [14], alt: [100, 400], Tg: [43, 39], R: [0.69] },
    { name: 'NF P 78-470 C.2.3 intégré', a: 500, b: 1000, glass: ['44.2', '44.2'], lames: [16], alt: [100, 400], Tg: [55, 36], R: [0.72] },
    { name: 'NF P 78-470 C.2.3 spectral', a: 500, b: 1000, glass: ['44.2', '44.2'], lames: [16], alt: [100, 400], Tg: [55, 32], R: [0.68] },
    { name: 'NF P 78-470 C.2.4', a: 600, b: 2500, glass: ['10', '44.2'], lames: [16], alt: [100, 400], Tg: [69, 36], R: [0.64] },
    { name: 'CEKAL essai 58 °C', a: 350, b: 500, glass: ['4', '4'], lames: [16], alt: [100, 100], Tl: [58], R: [1.06] },
    { name: 'CEKAL essai 60 °C', a: 350, b: 500, glass: ['4', '4'], lames: [16], alt: [100, 100], Tl: [60], R: [1.11] },
    { name: 'CEKAL 4-12-4, 60 °C', a: 350, b: 500, glass: ['4', '4'], lames: [12], alt: [100, 100], Tl: [60], R: [0.95] },
    { name: 'CEKAL rénovation 6-10-4', a: 350, b: 500, glass: ['6', '4'], lames: [10], alt: [100, 100], Tl: [58], R: [1.04] },
    { name: 'CEKAL VEA 8-15-6', a: 750, b: 750, glass: ['8', '6'], lames: [15], alt: [100, 100], Tl: [58], R: [1.02] },
    { name: 'Triple C.3.1', a: 500, b: 1000, glass: ['4', '4', '4'], lames: [16, 16], alt: [100, 400], Tg: [47, 58, 35], R: [0.81, 0.77] },
    { name: 'Triple C.3.1 spectral', a: 500, b: 1000, glass: ['4', '4', '4'], lames: [16, 16], alt: [100, 400], Tg: [46, 53, 33], R: [0.75, 0.71] },
    { name: 'Triple C.3.2', a: 500, b: 1000, glass: ['6', '4', '8'], lames: [16, 16], alt: [100, 250], Tg: [49, 59, 36], R: [1.86, 1.93] },
    { name: 'Triple C.3.3', a: 500, b: 1000, glass: ['4', '4', '44.2'], lames: [16, 16], alt: [100, 250], Tg: [47, 59, 37], R: [0.84, 0.96] }
  ];
  const state = (c) => ({ n: c.glass.length, a: c.a, b: c.b, glass: c.glass, lames: c.lames, altFab: c.alt[0], altPose: c.alt[1], Tfab: 15, hb: 10, tMode: c.Tg ? 'verres' : 'lame', Tg: c.Tg || [], Tl: c.Tl || [], pose: 'A' });
  // abaque CEKAL Pvi 013js09 : 44.2-16-4, lame 44 °C, 100 → 400 m, seuil 1,12 ; cases en dépassement (côté 1 → côtés 2)
  const range = (x0, x1) => { const r = []; for (let x = x0; x <= x1; x += 50) r.push(x); return r; };
  const ABAQUE_KO = { 250: range(250, 700), 300: range(250, 600), 350: range(250, 500), 400: range(250, 400), 450: range(250, 350), 500: range(250, 350), 550: range(250, 300), 600: range(250, 300), 650: [250], 700: [250] };
  const abaqueState = (s1, s2) => ({ n: 2, a: s1, b: s2, glass: ['44.2', '4'], lames: [16], altFab: 100, altPose: 400, Tfab: 15, hb: 10, tMode: 'lame', Tl: [44], pose: 'A' });
  const api = { CASES: C, state, ABAQUE_KO, abaqueState, range, TOL: 0.02 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaSealCases = api;
})(typeof window !== 'undefined' ? window : null);
