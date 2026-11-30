/* ==========================================================================
   Lamina — propriétés optiques intégrées des composants d'un build-up, à partir de leurs éléments
   (feuilles de verre, intercalaires, couches), sans DOM.
   Modèle « gris » (valeurs intégrées NF EN 410, incidence normale) :
     · interface air / verre : réflexion r = 0,044, sans absorption ;
     · verre et intercalaire : transmission interne T = exp(−k·e), sans réflexion entre verre et intercalaire
       (indices voisins) ;
     · couche : film mince caractérisé par (τ, ρ côté air, ρ côté verre), déduit des valeurs du verre à couche
       données par le fabricant (τ_e, ρ_e côté couche, ρ′_e côté verre) sur la feuille qui la porte ;
     · empilement par la méthode des flux (réflexions multiples entre éléments).
   Coefficients k calés sur des fiches publiées (voir SOURCES) ; à remplacer par des données spectrales
   (IGDB / EN 410) dans une version ultérieure.
   Utilisable dans le navigateur (window.LaminaOptics) et sous Node (module.exports).
   ========================================================================== */
(function (root) {
  'use strict';
  const R_SURF = 0.044, EPS_GLASS = 0.89;
  const SOURCES = {
    euroglas: 'Euroglas, fiches EUROFLOAT et EUROWHITE NG (τ_e et α_e de 3 à 12 mm)',
    guardian: 'Guardian, fiche LamiGlass Acoustic 4 + 0,76 + 4 (τ_e = 76 %)',
    en12898: 'NF EN 673 / NF EN 12898 : ε_n = 0,89 pour le verre sodocalcique sans couche'
  };
  /* Types de verre : coefficient d'absorption solaire k [1/mm], calé sur τ_e des fiches citées
     (clair : 0,86 / 0,84 / 0,82 / 0,80 à 4 / 6 / 8 / 10 mm ; extra-clair : 0,91 / 0,90 / 0,89 / 0,89). */
  const GLASS = {
    clear: { label: 'Clair (float)', k: 0.0150, src: SOURCES.euroglas },
    xclear: { label: 'Extra-clair', k: 0.0022, src: SOURCES.euroglas }
  };
  /* Intercalaires : k calé sur un 44.2 clair (τ_e = 0,76). Faute de données publiées, SentryGlas et EVA
     reprennent la même absorption que le PVB (à affiner avec les fiches fabricants). */
  const INTER = {
    PVB: { label: 'PVB', e: 0.76, film: 0.38, k: 0.095, src: SOURCES.guardian },
    PVBA: { label: 'PVB acoustique', e: 0.76, film: 0.38, k: 0.095, src: SOURCES.guardian },
    SG: { label: 'SentryGlas', e: 0.89, film: 0.89, k: 0.095, src: 'absorption du PVB par défaut' },
    SGX: { label: 'SentryGlas Xtra', e: 0.89, film: 0.89, k: 0.095, src: 'absorption du PVB par défaut' },
    EVA: { label: 'EVA', e: 0.76, film: 0.38, k: 0.095, src: 'absorption du PVB par défaut' }
  };
  const COAT_KINDS = { lowe: 'Basse émissivité (low-E)', solar: 'Contrôle solaire' };
  /* Bibliothèque de couches : vide pour l'instant (valeurs courantes et produits fabricants à ajouter).
     Schéma : { id, kind, nom, fabricant, tau, rho, rhop, eps, subGlass, subE, source }. */
  const COATS = [];
  const GASES = { air: { label: 'air', f: 1 }, ar: { label: 'argon', f: 0.9 }, kr: { label: 'krypton', f: 0.9 } };
  const FILL_NOTE = 'Remplissage conventionnel des lames argon ou krypton : 90 % de gaz, 10 % d’air (valeur usuelle déclarée par les fabricants ; la NF P 78-470 retient 85 % dans ses exemples de triples vitrages).';

  // ---------- algèbre des couches minces : { t, f (ρ côté ext.), b (ρ côté int.) } ----------
  const surf = (r = R_SURF) => ({ t: 1 - r, f: r, b: r });
  const bulk = (k, e) => ({ t: Math.exp(-k * e), f: 0, b: 0 });
  const flipL = (L) => ({ t: L.t, f: L.b, b: L.f });
  function add(A, B) {
    const D = 1 - A.b * B.f;
    return { t: A.t * B.t / D, f: A.f + A.t * A.t * B.f / D, b: B.b + B.t * B.t * A.b / D };
  }
  const stack = (Ls) => Ls.reduce((a, l) => add(a, l), { t: 1, f: 0, b: 0 });
  /* Absorption d'une feuille : type générique, ou produit de bibliothèque (k déduit de son τ_e). */
  const kOf = (x) => (x.glass === 'prod' && x.prod && x.prod.k >= 0 ? x.prod.k : (GLASS[x.glass] || GLASS.clear).k);
  /* k [1/mm] d'un verre sans couche à partir de τ_e à l'épaisseur e (inversion de τ = (1−r)²T/(1−r²T²)). */
  function kFromPane(tau, e, r = R_SURF) {
    const a = r * r * tau, b = (1 - r) * (1 - r), T = (-b + Math.sqrt(b * b + 4 * a * tau)) / (2 * a);
    return Math.max(0, -Math.log(Math.min(1, T)) / e);
  }
  /* ε_n à partir d'une émissivité hémisphérique (corrigée) : inversion de l'éq. 9 de la NF P 78-470.
     Les émissivités de l'IGSDB sont hémisphériques (0,84 pour un verre sans couche, soit ε_n = 0,89). */
  function epsNormal(ec) {
    let x = Math.min(1, Math.max(0, ec));
    for (let i = 0; i < 30; i++) { const fx = 1.2 * x - 0.54 * x * x + 0.28 * x * x * x - ec, d = 1.2 - 1.08 * x + 0.84 * x * x; x -= fx / d; }
    return Math.min(1, Math.max(0, x));
  }
  /* Verre monolithique sans couche. */
  const pane = (type, e) => stack([surf(), bulk((GLASS[type] || GLASS.clear).k, e), surf()]);
  /* Film de couche déduit du verre à couche (couche côté ext.) : τ, ρ côté couche, ρ′ côté verre, sur substrat. */
  function film(c, subType, subE) {
    const r = R_SURF, T = Math.exp(-(GLASS[subType] || GLASS.clear).k * subE);
    const Q = { t: T * (1 - r), f: T * T * r, b: r };            // substrat + face arrière
    const u = (c.rhop - Q.b) / (Q.t * Q.t), D = 1 / (1 + u * Q.f);
    const tf = c.tau * D / Q.t, b = u * D, f = c.rho - tf * tf * Q.f / D;
    return { t: tf, f, b };                                       // f : côté air, b : côté verre
  }
  const coatOk = (c) => !!c && ['tau', 'rho', 'rhop', 'eps'].every((k) => Number.isFinite(+c[k]) && c[k] !== '' && c[k] != null);

  /* Propriétés d'un composant (éléments de l'extérieur vers l'intérieur, entre deux lames ou l'ambiance) :
     g { glass, e }, i { mat, e }, k { coat: {tau, rho, rhop, eps} } ; renvoie { tau, rho, rhop, eExt, eInt }. */
  function component(els) {
    const Ls = [];
    let eExt = EPS_GLASS, eInt = EPS_GLASS;
    els.forEach((x, j) => {
      const prev = els[j - 1], next = els[j + 1];
      if (x.t === 'g') {
        if (!prev) Ls.push(surf());
        Ls.push(bulk(kOf(x), +x.e));
        if (!next) Ls.push(surf());
      } else if (x.t === 'i') Ls.push(bulk((INTER[x.mat] || INTER.PVB).k, +x.e));
      else if (x.t === 'k') {
        const g = prev && prev.t === 'g' ? prev : next;           // feuille qui porte la couche
        const F = film(x.coat, x.coat.subGlass || g.glass, +x.coat.subE || +g.e);   // substrat de mesure (bibliothèque) ou feuille porteuse
        Ls.push(prev && prev.t === 'g' ? flipL(F) : F);           // côté air de la couche tourné vers l'extérieur du verre porteur
        if (!prev) eExt = +x.coat.eps;
        if (!next) eInt = +x.coat.eps;
      }
    });
    const S = stack(Ls);
    return { tau: S.t, rho: S.f, rhop: S.b, eExt, eInt };
  }

  /* Lignes du build-up → composition du moteur thermique (js/glazing-model.js) et contrôles. */
  function toComp(rows) {
    const L = (rows || []).filter((x) => x && 'gikc'.includes(x.t));
    const err = new Set(), warn = [];
    const groups = [[]], gaps = [];
    if (!L.length) return { ok: false, msg: 'Composition vide : ajouter des éléments.' };
    L.forEach((x, j) => {
      const prev = L[j - 1], next = L[j + 1], e = +x.e;
      if (x.t !== 'k' && !(e > 0)) err.add('Épaisseur nulle ou manquante.');
      if (x.t === 'c') {
        if (!prev || !next || prev.t === 'c' || next.t === 'c' || prev.t === 'i' || next.t === 'i') err.add('Une lame doit être placée entre deux verres (ou une couche portée par un verre).');
        gaps.push(x); groups.push([]); return;
      }
      if (x.t === 'g' && prev && prev.t === 'g') err.add('Deux feuilles de verre se suivent : insérer un intercalaire (feuilleté) ou une lame.');
      if (x.t === 'i' && (!prev || !next || prev.t === 'c' || next.t === 'c' || (prev.t !== 'g' && prev.t !== 'k') || (next.t !== 'g' && next.t !== 'k'))) err.add('Un intercalaire doit être placé entre deux feuilles de verre.');
      if (x.t === 'k') {
        const gp = prev && prev.t === 'g', gn = next && next.t === 'g';
        if (gp === gn) err.add('Une couche doit être portée par une seule feuille de verre (entre une feuille et une lame, un intercalaire ou l’ambiance).');
        if (!coatOk(x.coat)) err.add('Couche sans valeurs : choisir des valeurs ou saisir celles de la fiche du verre à couche.');
      }
      groups[groups.length - 1].push(x);
    });
    if (groups.some((g) => !g.some((x) => x.t === 'g'))) err.add('Chaque verre doit comporter au moins une feuille.');
    if (err.size) return { ok: false, msg: [...err].join(' ') };
    const layers = [];
    groups.forEach((g, i) => {
      const plies = g.filter((x) => x.t === 'g').map((x) => +x.e), ints = g.filter((x) => x.t === 'i');
      const coat = []; if (g[0].t === 'k') coat.push('ext'); if (g[g.length - 1].t === 'k') coat.push('int');
      const o = component(g);
      const opt = { tau: o.tau, rho: o.rho, rhop: o.rhop, eExt: o.eExt, eInt: o.eInt };
      const Lm = plies.length > 1
        ? { t: 'lam', plies, inter: { mat: ints[0].mat, films: Math.max(1, Math.round(+ints[0].e / (INTER[ints[0].mat] || INTER.PVB).film)), e: +ints[0].e }, coat, opt }
        : { t: 'glass', plies, coat, opt };
      Lm.els = g;
      if (g.some((x, j) => x.t === 'k' && j > 0 && j < g.length - 1)) warn.push(`V${i + 1} : couche au contact de l’intercalaire, sans effet sur les émissivités ; ses propriétés optiques sont reprises telles quelles (approximation).`);
      layers.push(Lm);
      if (i < gaps.length) { const c = gaps[i], gk = GASES[c.gas] ? c.gas : 'air'; layers.push({ t: 'cav', s: +c.e, gas: { g: gk, f: GASES[gk].f }, sp: { hb: 10, type: '' } }); }
    });
    return { ok: true, comp: { layers }, warnings: warn, n: groups.length };
  }

  const api = { R_SURF, EPS_GLASS, SOURCES, GLASS, INTER, COAT_KINDS, COATS, GASES, FILL_NOTE, surf, bulk, add, stack, pane, film, component, toComp, coatOk, kOf, kFromPane, epsNormal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaOptics = api;
})(typeof window !== 'undefined' ? window : null);
