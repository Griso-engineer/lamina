/* ==========================================================================
   Lamina — modèle de composition d'un vitrage (Build-Up), sans DOM.
   Composition = couches de l'extérieur vers l'intérieur, alternant composants et lames :
     · verre      { t: 'glass', plies: [6] }
     · feuilleté  { t: 'lam', plies: [4, 4], inter: { mat: 'PVB', films: 2, e: 0.76 } }   (e : par interface, mm)
     · lame       { t: 'cav', s: 16, gas: { g: 'ar', f: 0.9 }, sp: { hb: 10, type: '' } }
   Champs communs des composants : coat ['ext'|'int'] (face portant la couche), opt { tau, rho, rhop, eExt, eInt }
   (valeurs intégrées NF EN 410 et ε_n, dans le sens de pose), prod { id, nom, src } (produit d'origine), off (désactivé).
   Faces numérotées 1, 2, … de l'extérieur vers l'intérieur ; un composant (verre ou feuilleté) compte deux faces.
   Saisie rapide : « 6-16Ar-4 », « 44.2-16Ar-6 », « 55.2SG-16Ar90-5-16Ar90-6 », « 10#2-16Ar-44.2 ».
   Utilisable dans le navigateur (window.LaminaComp) et sous Node (module.exports).
   ========================================================================== */
(function (root) {
  'use strict';
  // Intercalaires de feuilleté : code de saisie et épaisseur d'un film [mm]. « .2 » = 2 films.
  const INTER = {
    PVB: { code: '', label: 'PVB', film: 0.38 },
    PVBA: { code: 'A', label: 'PVB acoustique', film: 0.38 },
    SG: { code: 'SG', label: 'SentryGlas', film: 0.89 },
    EVA: { code: 'EVA', label: 'EVA', film: 0.38 },
    SGX: { code: 'SGX', label: 'SentryGlas Xtra', film: 0.89 }
  };
  const GASES = { air: { code: 'air', label: 'air' }, ar: { code: 'Ar', label: 'argon' }, kr: { code: 'Kr', label: 'krypton' }, xe: { code: 'Xe', label: 'xénon' } };
  const DEF_FILL = 0.9, DEF_HB = 10;
  const r2 = (x) => Math.round(x * 1000) / 1000;
  const num = (x) => String(r2(x));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const isComp = (L) => L && (L.t === 'glass' || L.t === 'lam');
  const enabled = (comp) => ((comp && comp.layers) || []).filter((L) => !L.off);

  /* Épaisseur d'un composant [mm] : plis + intercalaires. */
  function thick(L) {
    if (L.t === 'cav') return +L.s || 0;
    const g = L.plies.reduce((t, x) => t + x, 0);
    return L.t === 'lam' ? g + (L.plies.length - 1) * (+L.inter.e || 0) : g;
  }

  /* Désignation d'un composant : « 6 », « 44.2 », « 55.2SG », « 1010.4 », « 8+10.2 », suivie des faces « #2 ». */
  function designation(L, faceBase) {
    let s;
    if (L.t === 'glass') s = num(L.plies[0]);
    else {
      const p = L.plies, ints = p.every((x) => Number.isInteger(x));
      const one = ints && p.every((x) => x >= 1 && x <= 9), two = ints && p.every((x) => x >= 10 && x <= 19);
      s = (one || two ? p.join('') : p.map(num).join('+')) + '.' + L.inter.films + (INTER[L.inter.mat] || INTER.PVB).code;
    }
    if (faceBase != null) (L.coat || []).forEach((sd) => { s += '#' + (faceBase + (sd === 'ext' ? 1 : 2)); });
    return s;
  }
  function cavLabel(L) {
    const g = L.gas || { g: 'air', f: 1 };
    return num(L.s) + (g.g === 'air' ? '' : GASES[g.g].code + Math.round(g.f * 100));
  }

  /* Analyse d'un jeton de composant (sans les faces « #n »). */
  function parsePly(s) {
    const m = s.match(/^([\d.+]+)([a-z]*)$/i);
    if (!m) throw new Error(`« ${s} » : composant non reconnu`);
    const body = m[1], code = m[2].toUpperCase();
    const mat = code === '' ? 'PVB' : code === 'A' || code === 'PVBA' ? 'PVBA' : code === 'SG' ? 'SG' : code === 'EVA' ? 'EVA' : null;
    if (!mat) throw new Error(`« ${s} » : intercalaire « ${m[2]} » inconnu (SG, A, EVA)`);
    const lam = (plies, films) => {
      if (plies.length < 2 || plies.some((x) => !(x > 0))) throw new Error(`« ${s} » : feuilleté non reconnu`);
      if (!(films >= 1 && films <= 9)) throw new Error(`« ${s} » : nombre de films non reconnu`);
      return { t: 'lam', plies, inter: { mat, films, e: r2(films * INTER[mat].film) } };
    };
    if (body.includes('+')) {
      const parts = body.split('+');
      let films = 2;
      const last = parts[parts.length - 1].match(/^(\d+)\.(\d)$/);
      if (last) { parts[parts.length - 1] = last[1]; films = +last[2]; }
      return lam(parts.map(Number), films);
    }
    const d = body.match(/^(\d+)(?:\.(\d+))?$/);
    if (!d) throw new Error(`« ${s} » : épaisseur non reconnue`);
    const digits = d[1];
    const split = () => (digits.length % 2 === 0 && digits.length >= 4 && /^1\d$/.test(digits.slice(0, 2)) ? digits.match(/\d\d/g) : digits.split('')).map(Number);
    if (d[2] != null && digits.length >= 2 && d[2].length === 1 && split().every((x) => x > 0)) return lam(split(), +d[2]);
    if (d[2] == null && Number(digits) > 25) return lam(split(), 2);       // « 444 » : trois plis, 2 films
    if (code) throw new Error(`« ${s} » : intercalaire indiqué sur un verre monolithique`);
    const e = Number(body);
    if (!(e > 0)) throw new Error(`« ${s} » : épaisseur non reconnue`);
    return { t: 'glass', plies: [e] };
  }
  function parseCav(s) {
    const m = s.match(/^(\d+(?:\.\d+)?)(air|ar|kr|xe)?(\d{1,3})?$/i);
    if (!m) throw new Error(`« ${s} » : lame non reconnue (ex. 16, 16Ar, 16Ar90, 14Kr)`);
    const g = (m[2] || 'air').toLowerCase();
    if (g === 'air' && m[3]) throw new Error(`« ${s} » : pourcentage sans gaz`);
    const f = g === 'air' ? 1 : m[3] ? +m[3] / 100 : DEF_FILL;
    if (!(f > 0 && f <= 1)) throw new Error(`« ${s} » : pourcentage de gaz hors de 1-100 %`);
    return { t: 'cav', s: +m[1], gas: { g, f }, sp: { hb: DEF_HB, type: '' } };
  }

  /* Texte → composition. `prev` (composition précédente) : les composants et lames de même rang conservent
     produit, propriétés optiques et intercalaire de bord. Lève une erreur explicite si la saisie est invalide. */
  function parse(text, prev) {
    const src = String(text || '').trim().replace(/\s+/g, '').replace(/,/g, '.');
    if (!src) throw new Error('Composition vide');
    const toks = src.split(/[-\/]/);
    if (toks.some((t) => !t)) throw new Error('Séparateur en trop');
    if (toks.length % 2 === 0) throw new Error('La composition doit commencer et finir par un verre (ex. 6-16Ar-4)');
    const layers = [], faceReq = [];
    toks.forEach((tok, i) => {
      if (i % 2) { layers.push(parseCav(tok)); return; }
      const faces = []; const body = tok.replace(/#(\d+)/g, (_, f) => { faces.push(+f); return ''; });
      const L = parsePly(body); L.coat = []; layers.push(L); faceReq.push([layers.length - 1, faces, tok]);
    });
    faceReq.forEach(([li, faces, tok], ci) => faces.forEach((f) => {
      const sd = f === 2 * ci + 1 ? 'ext' : f === 2 * ci + 2 ? 'int' : null;
      if (!sd) throw new Error(`« ${tok} » : la face #${f} n'appartient pas à ce composant (faces ${2 * ci + 1} et ${2 * ci + 2})`);
      if (!layers[li].coat.includes(sd)) layers[li].coat.push(sd);
    }));
    const comp = { layers };
    if (prev && prev.layers) {
      const pc = enabled(prev).filter(isComp), pv = enabled(prev).filter((L) => L.t === 'cav');
      let ci = 0, vi = 0;
      layers.forEach((L) => {
        if (L.t === 'cav') { const o = pv[vi++]; if (o && o.sp) L.sp = clone(o.sp); return; }
        const o = pc[ci++]; if (!o) return;
        // propriétés conservées seulement pour le même composant (mêmes plis, même nombre de couches)
        if (o.t !== L.t || o.plies.join('+') !== L.plies.join('+') || (o.coat || []).length !== L.coat.length) return;
        if (o.opt) L.opt = clone(o.opt);
        if (o.prod) L.prod = clone(o.prod);
        if (L.t === 'lam' && o.t === 'lam' && o.inter.mat === L.inter.mat && o.inter.films === L.inter.films) L.inter.e = o.inter.e;
        // couche déplacée d'une face à l'autre : le composant est retourné
        if (L.opt && o.coat && o.coat.length === 1 && L.coat.length === 1 && o.coat[0] !== L.coat[0]) swapOpt(L.opt);
      });
    }
    return comp;
  }
  /* Composition → texte normalisé (couches actives). */
  function serialize(comp) {
    let ci = 0;
    return enabled(comp).map((L) => (L.t === 'cav' ? cavLabel(L) : designation(L, 2 * ci++))).join('-');
  }

  /* Structure : composants et lames actifs, alternance vérifiée. */
  function structure(comp) {
    const E = enabled(comp), comps = [], cavs = [];
    let ok = E.length > 0, msg = '';
    E.forEach((L, i) => {
      const want = i % 2 === 0;
      if (isComp(L) !== want) ok = false;
      (isComp(L) ? comps : cavs).push(L);
    });
    if (E.length && !isComp(E[E.length - 1])) ok = false;
    if (!E.length) msg = 'Aucune couche active';
    else if (!ok) msg = 'Les couches actives doivent alterner verre et lame, en commençant et finissant par un verre';
    return { ok, msg, comps, cavs, layers: E };
  }

  /* Numéros de faces de chaque couche active (composants) et repères V1, L1… */
  function labels(comp) {
    let ci = 0, vi = 0;
    return (comp.layers || []).map((L) => {
      if (L.off) return { tag: L.t === 'cav' ? 'L–' : 'V–' };
      if (L.t === 'cav') return { tag: 'L' + ++vi };
      ci++; return { tag: 'V' + ci, fExt: 2 * ci - 1, fInt: 2 * ci };
    });
  }

  function totals(comp) {
    const S = structure(comp);
    let glass = 0, inter = 0, gap = 0;
    S.layers.forEach((L) => {
      if (L.t === 'cav') gap += +L.s || 0;
      else { glass += L.plies.reduce((t, x) => t + x, 0); if (L.t === 'lam') inter += (L.plies.length - 1) * (+L.inter.e || 0); }
    });
    return { glass: r2(glass), inter: r2(inter), gap: r2(gap), total: r2(glass + inter + gap), n: S.comps.length };
  }

  /* Propriétés optiques : retournement d'un composant (face extérieure ↔ intérieure). */
  function swapOpt(o) { [o.rho, o.rhop] = [o.rhop, o.rho]; [o.eExt, o.eInt] = [o.eInt, o.eExt]; }
  function flip(L) {
    if (L.opt) swapOpt(L.opt);
    L.coat = (L.coat || []).map((s) => (s === 'ext' ? 'int' : 'ext'));
    L.flip = !L.flip;
  }
  /* Face de la couche : la changer de côté retourne le composant (ses propriétés optiques suivent). */
  function setCoat(L, side) {
    const cur = (L.coat || [])[0] || '';
    if (side === cur) return;
    if (cur && side && L.opt) { flip(L); return; }
    L.coat = side ? [side] : [];
  }
  const optComplete = (o) => !!o && ['tau', 'rho', 'rhop', 'eExt', 'eInt'].every((k) => Number.isFinite(+o[k]) && o[k] !== '' && o[k] != null);

  /* Affecte un produit de bibliothèque (schéma data/glazing-library.json) : propriétés copiées dans le composant,
     orientées pour que la couche du produit tombe sur la face indiquée par la composition. */
  function applyProduct(L, p) {
    L.opt = { tau: +p.tau_e, rho: +p.rho_e, rhop: +p.rho_e_prime, eExt: +p.eps_face_ext, eInt: +p.eps_face_int };
    L.prod = { id: p.id, nom: p.nom, src: p.source && p.source.fiche ? p.source.fiche : '' };
    L.flip = false;
    const ps = p.face_couche === 'ext' || p.face_couche === 'int' ? p.face_couche : '';
    const cur = (L.coat || [])[0] || '';
    if (ps && cur && ps !== cur) { swapOpt(L.opt); L.flip = true; }
    else if (ps && !cur) L.coat = [ps];
  }

  /* Avertissements non bloquants (§ 1.5 du cahier des charges). */
  function warnings(comp) {
    const S = structure(comp), W = [];
    if (!S.ok) { W.push(S.msg); return W; }
    const n = S.comps.length, last = 2 * n;
    if (n > 3) W.push(`${n} composants : hors domaine de la NF P 78-470 (doubles et triples vitrages).`);
    S.cavs.forEach((L, i) => { if (L.s < 6 || L.s > 24) W.push(`Lame ${i + 1} de ${num(L.s)} mm : hors de la plage usuelle 6 à 24 mm.`); });
    S.comps.forEach((L, i) => {
      if (!optComplete(L.opt)) W.push(`V${i + 1} : propriétés optiques non renseignées (τ_e, ρ_e, ρ′_e, ε_n).`);
      if (L.t === 'lam' && !(L.inter.e > 0)) W.push(`V${i + 1} : épaisseur d'intercalaire nulle.`);
    });
    const lowE = (L, side) => (L.opt && Number.isFinite(+L.opt[side === 'ext' ? 'eExt' : 'eInt']) ? +L.opt[side === 'ext' ? 'eExt' : 'eInt'] < 0.5 : (L.coat || []).includes(side));
    if (lowE(S.comps[0], 'ext')) W.push('Couche en face 1 : face exposée à l’extérieur (couche basse émissivité à vérifier).');
    if (lowE(S.comps[n - 1], 'int')) W.push(`Couche en face ${last} : face intérieure exposée (couche basse émissivité à vérifier).`);
    return W;
  }

  function newLayer(t) {
    if (t === 'cav') return { t: 'cav', s: 16, gas: { g: 'ar', f: DEF_FILL }, sp: { hb: DEF_HB, type: '' } };
    if (t === 'lam') return { t: 'lam', plies: [4, 4], inter: { mat: 'PVB', films: 2, e: 0.76 }, coat: [] };
    return { t: 'glass', plies: [4], coat: [] };
  }

  const api = { INTER, GASES, DEF_FILL, DEF_HB, parse, serialize, structure, labels, totals, thick, designation, cavLabel, parsePly, parseCav, flip, setCoat, swapOpt, applyProduct, optComplete, warnings, newLayer, enabled, isComp, clone };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaComp = api;
})(typeof window !== 'undefined' ? window : null);
