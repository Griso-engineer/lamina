/* Cas de contrôle du Build-Up : NF P 78-470 annexe C, mode intégré (tableaux C.1 à C.24).
   Tolérances § C.1 : températures ± 1 °C, α_e ± 0,0005 (contrôle de cohérence).
   Vertical, 800 W/m², T_int = 25 °C.
   Partagés par tests.html et tests/thermal.test.mjs. Propriétés : [τ, ρ, ρ′, ε ext, ε int]. */
(function (root) {
  'use strict';
  const cl4 = [.84, .08, .08, .89, .89], cl6 = [.81, .07, .07, .89, .89], fc442 = [.72, .07, .07, .89, .89], fcc442 = [.53, .29, .18, .03, .89];
  const C = [
    { id: 'C.2.1', text: '6-16Ar90-4#3', opt: [cl6, [.59, .29, .25, .03, .89]], Te: 35, ae: [.1488, .0992], T: [43, 35] },
    { id: 'C.2.2', text: '6-14Ar90-44.2#3', opt: [cl6, fcc442], Te: 35, ae: [.1488, .1488], T: [43, 39] },
    { id: 'C.2.3', text: '44.2#2-16Ar90-44.2', opt: [[.39, .23, .41, .89, .01], fc442], Te: 35, ae: [.3856, .0843], T: [55, 36] },
    { id: 'C.2.4', text: '10#2-16Ar90-44.2', opt: [[.27, .23, .40, .89, .02], fc442], Te: 45, ae: [.5064, .0583], T: [69, 36] },
    { id: 'C.3.1', text: '4#2-16Ar85-4-16Ar85-4#5', opt: [[.62, .22, .27, .89, .03], cl4, [.62, .27, .22, .03, .89]], Te: 35, ae: [.1802, .0660, .0632], T: [47, 58, 35] },
    { id: 'C.3.2', text: '6#2-16Ar85-4-16Ar85-8#5', opt: [[.60, .20, .27, .89, .03], cl4, [.58, .27, .18, .03, .89]], Te: 35, ae: [.2231, .0639, .0835], T: [49, 59, 36] },
    { id: 'C.3.3', text: '4#2-16Ar85-4-16Ar85-44.2#5', opt: [[.59, .25, .29, .89, .03], cl4, fcc442], Te: 35, ae: [.1824, .0644, .0997], T: [47, 59, 37] },
    { id: 'C.3.4', text: '8#2-14Ar85-6-14Ar85-44.2#5', opt: [[.27, .24, .40, .89, .02], cl6, fcc442], Te: 35, ae: [.5163, .0449, .0449], T: [63, 59, 34] }
  ];
  /* Composition du cas (modèle Build-Up) avec ses propriétés optiques. */
  function comp(M, c) {
    const k = M.parse(c.text);
    M.structure(k).comps.forEach((L, i) => { const o = c.opt[i]; L.opt = { tau: o[0], rho: o[1], rhop: o[2], eExt: o[3], eInt: o[4] }; });
    return k;
  }
  const cond = (c) => ({ preset: c.Te === 35 ? 'conv' : 'reel', Te: c.Te, Ti: 25, phi: 800, tilt: 90 });
  // Saisie rapide : chaîne → chaîne normalisée, épaisseur totale [mm]
  const TEXTS = [
    ['6-16Ar-4', '6-16Ar90-4', 26],
    ['44.2-16Ar-6', '44.2-16Ar90-6', 30.76],
    ['55.2SG-16Ar90-5-16Ar90-6', '55.2SG-16Ar90-5-16Ar90-6', 54.78],
    ['10#2-16Ar-44.2', '10#2-16Ar90-44.2', 34.76],
    ['4#2/16Ar85/4/16Ar85/4#5', '4#2-16Ar85-4-16Ar85-4#5', 44],
    ['6 - 12 - 4', '6-12-4', 22],
    ['1010.4A-14Kr-8', '1010.4A-14Kr90-8', 43.52],
    ['8+10.2-16-6', '8+10.2-16-6', 40.76],
    ['444', '444.2', 13.52],
    ['44.2', '44.2', 8.76]
  ];
  const BAD = ['', '6-16', '6--4', '6-16X-4', '44.2Q-16-4', '6#3-16-4', '6-16Air50-4'];
  const api = { CASES: C, comp, cond, TEXTS, BAD, TOL_T: 1, TOL_AE: 5e-4 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaThermalCases = api;
})(typeof window !== 'undefined' ? window : null);
