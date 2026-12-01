/* ==========================================================================
   Lamina — onglet « Build-Up » : composition du vitrage élément par élément (feuilles de verre, intercalaires,
   couches, lames) et températures sous rayonnement solaire.
   Briques pures : glazing-optics.js (propriétés des composants à partir des éléments), glazing-model.js
   (composition du moteur), thermal-calc.js (NF P 78-470 § 6-9), glazing-svg.js (coupe).
   ========================================================================== */
(function () {
  'use strict';
  const M = window.LaminaComp, O = window.LaminaOptics, TH = window.LaminaThermal, SV = window.LaminaSection;
  const A = () => window.LaminaApp;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const fmtG = (x, d = 3) => (Number.isFinite(+x) ? (+x).toLocaleString('fr-FR', { maximumFractionDigits: d }) : '—');
  const sub = (s) => esc(s).replace(/_([A-Za-z0-9,.;′]+)/g, '<sub>$1</sub>');
  const blockHead = (n, t, p) => `<div class="block-head sc-head"><span class="num">${n}</span><h2>${t}</h2><p>${p || ''}</p></div>`;
  let st = null, dirty = false, db = null;

  const KINDS = [['g', 'Verre'], ['i', 'Intercalaire'], ['k', 'Couche'], ['c', 'Lame']];
  const NAMES = { g: 'Feuille', i: 'Intercalaire', k: 'Couche', c: 'Lame' };
  const newRow = (t) => (t === 'g' ? { t: 'g', glass: 'clear', e: 4 } : t === 'i' ? { t: 'i', mat: 'PVB', e: O.INTER.PVB.e }
    : t === 'k' ? { t: 'k', kind: 'lowe', coat: { src: 'saisie', tau: '', rho: '', rhop: '', eps: '' } } : { t: 'c', gas: 'ar', e: 16 });
  function defaultRows() { return [{ t: 'g', glass: 'clear', e: 6 }, { t: 'c', gas: 'ar', e: 16 }, { t: 'g', glass: 'clear', e: 4 }]; }
  function defaultState() { return { v: 2, kind: 'buildup', name: 'Build-up 1', rows: defaultRows(), view: 'temp', cond: Object.assign({}, TH.DEF_COND) }; }
  /* États de la première version (composition « comp » du modèle) → lignes ; les couches sont à ressaisir. */
  function fromComp(comp) {
    const rows = [];
    ((comp && comp.layers) || []).filter((L) => !L.off).forEach((L) => {
      if (L.t === 'cav') { rows.push({ t: 'c', gas: L.gas && O.GASES[L.gas.g] ? L.gas.g : 'ar', e: +L.s || 16 }); return; }
      L.plies.forEach((p, j) => { if (j) rows.push({ t: 'i', mat: O.INTER[L.inter.mat] ? L.inter.mat : 'PVB', e: +L.inter.e || 0.76 }); rows.push({ t: 'g', glass: 'clear', e: p }); });
    });
    return rows.length ? rows : defaultRows();
  }
  function upgrade(s) {
    if (!Array.isArray(s.rows)) { s.rows = fromComp(s.comp); delete s.comp; }
    const d = defaultState();
    Object.keys(d).forEach((k) => { if (s[k] === undefined) s[k] = d[k]; });
    s.cond = Object.assign({}, TH.DEF_COND, s.cond || {});
    return s;
  }

  /* Repères : numéro de face des couches (#n), ou « dans le feuilleté ». */
  function faceOf(rows, i) {
    let ci = 0;
    for (let j = 0; j < i; j++) if (rows[j].t === 'c') ci++;
    const prev = rows[i - 1], next = rows[i + 1];
    if (prev && prev.t === 'g' && (!next || next.t === 'c')) return 2 * ci + 2;
    if (next && next.t === 'g' && (!prev || prev.t === 'c')) return 2 * ci + 1;
    return null;
  }
  const coatKind = (x) => O.COAT_KINDS[x.kind] || 'Couche';
  /* Libellé d'un verre (groupe d'éléments entre deux lames) et de la composition. */
  const shortName = (s) => String(s || '').replace(/\s*\d+([.,]\d+)?\s*mm\s*$/i, '').replace(/^SGG\s+/, '').trim();
  function elsLabel(els) {
    return els.map((x) => {
      if (x.t === 'g') return fmtG(x.e, 2) + (x.glass === 'prod' && x.prod ? ' ' + shortName(x.prod.nom) : x.glass === 'xclear' ? ' extra-clair' : '');
      if (x.t === 'i') return `${O.INTER[x.mat].label} ${fmtG(x.e, 2)}`;
      if (x.coat && x.coat.src === 'lib' && x.coat.nom) return shortName(x.coat.nom.replace(/\s+on\s+.*$/i, ''));
      return x.kind === 'solar' ? 'couche solaire' : 'low-E';
    }).join(' + ');
  }
  function compLabel(rows) {
    const B = O.toComp(rows); if (!B.ok) return '—';
    return B.comp.layers.map((L) => (L.t === 'cav' ? `${fmtG(L.s, 2)} ${O.GASES[L.gas.g].label}` : elsLabel(L.els))).join(' / ');
  }
  function calc(s) {
    const B = O.toComp(s.rows);
    if (!B.ok) return { B, R: { valid: false, warnings: ['Composition : ' + B.msg], info: [], cond: TH.resolve(s.cond) } };
    const R = TH.compute(B.comp, s.cond);
    R.warnings = (B.warnings || []).concat(R.warnings);
    return { B, R };
  }
  function summary(s) {
    try {
      const { R } = calc(s), mx = R.valid ? Math.max(...R.faces.flat()) : null;
      return { type: 'Build-Up', sec: compLabel(s.rows), gov: R.valid ? `T max verre ${fmt(mx, 1)} °C (${R.cond.ref})` : 'calcul thermique incomplet', max: null };
    } catch (e) { return null; }
  }
  function init(database) { db = database; st = db.draft_buildup ? upgrade(db.draft_buildup) : defaultState(); dirty = !!db.draftDirty_buildup; mineLoad(); }
  function flush(dbx) { dbx.draft_buildup = st; dbx.draftDirty_buildup = dirty; }
  let saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => { flush(db); A().saveDb(); }, 250); }

  // ======================================================================
  //  PAGE
  // ======================================================================
  const field = (label, control, unit, hint, tip) => `<label class="field"${tip ? ` title="${esc(tip)}"` : ''}><span>${label}${unit ? ` <span class="u">[${unit}]</span>` : ''}${tip ? ' <span class="tip">?</span>' : ''}</span>${control}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const inp = (k, o = {}) => `<input type="number" step="any" data-bu="cond.${k}" value="${esc(st.cond[k])}"${o.dis ? ' disabled' : ''}>`;
  const opts = (list, cur) => list.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('');
  function condHtml() {
    const c = st.cond, R = TH.resolve(c), p = R.preset;
    const ro = (l, v) => `<div><span class="muted" style="font-size:12px">${l}</span><br><b>${v}</b></div>`;
    let f;
    if (p === 'conv') f = `<div class="bu-ro">${ro('T ext. / T int.', '35 / 25 °C')}${ro('Ensoleillement φ', '800 W/m²')}${ro('Position', 'verticale')}${ro('h<sub>ce</sub> / h<sub>ci</sub>', '8 / 3,6 W/(m²·K)')}</div><p class="cap">Fabrication à 15 °C et 100 m, pose ou transit jusqu’à 400 m (NF P 78-470 § 6.2.2).</p>`;
    else {
      f = `<div class="fields">${field('T extérieure', inp('Te'), '°C')}${field('T intérieure', inp('Ti'), '°C')}${field('Ensoleillement φ', inp('phi'), 'W/m²')}${field('Inclinaison β', inp('tilt'), '°', '90° = vertical, 0° = horizontal', 'Inclinaison du vitrage sur l’horizontale ; A et n interpolés (NF P 78-470 § 8.1)')}
        ${field('h<sub>ce</sub>', inp('hce', { dis: p !== 'perso' }), 'W/(m²·K)', p === 'perso' ? '' : 'auto : 8, ou 9 si β < 60°')}${field('h<sub>ci</sub>', inp('hci', { dis: p !== 'perso' }), 'W/(m²·K)', p === 'perso' ? '' : 'auto : 3,6, ou 2,5 si β < 60°')}</div>`;
      if (p === 'reel') f += '<p class="cap">Conditions réelles précisées par le donneur d’ordres ; le Cahier CSTB 3242 donne les valeurs adaptées à la France métropolitaine (NF P 78-470 § 6.2.1, note 1).</p>';
    }
    return `<div class="fields wide">${field('Conditions', `<select data-bu="cond.preset" data-rr="1">${Object.entries(TH.PRESETS).map(([k, v]) => `<option value="${k}"${k === p ? ' selected' : ''}>${esc(v.label)}</option>`).join('')}</select>`)}</div>
      <div style="margin-top:12px">${f}</div>
      <div style="margin-top:10px"><label class="check" title="Hors NF P 78-470 (§ 9 : verre isotherme). Résistance e/λ par composant, λ = 1,0 W/(m·K), comme WinSLT ou l’ISO 15099."><input type="checkbox" data-bu="cond.conduction" data-rr="1"${c.conduction ? ' checked' : ''}> Conduction dans le verre (option hors norme)</label></div>
      <p class="note">Les conditions dites « de confort » (RT 2012 Th-S) servent au confort d’été et aux charges de refroidissement : elles ne conviennent pas aux vérifications de durabilité des composants (NF P 78-470 § 6.2.1, note 2).</p>`;
  }

  // ---------- bibliothèque : LBNL IGDB publiée dans data/ (chargée à la demande), « mes produits » (navigateur), index de recherche ----------
  const IXM = window.LaminaLibIndex, PF = window.LaminaProductField, BP = window.LaminaBrowse;
  const MINEKEY = 'lamina.lib.mine', OLDKEY = 'lamina.lib.v2', PUB_URL = 'data/igsdb-library.json', META_URL = 'data/igsdb-library.meta.json', OVR_URL = 'data/library-overrides.json';
  const pub = { state: 'idle', records: [], overrides: {}, meta: null, err: '', metaAsked: false, promise: null };   // state : idle | loading | ok | error
  const perf = (window.LAMINA_PERF = window.LAMINA_PERF || {});
  let MINE = [], INDEX = [], PFC = null;
  /* Enregistrement IGSDB importé comme produit personnel (format Lamina). */
  function fromIgsdb(p) {
    const s = p.integrated_spectral_averages_summary || {}, coated = p.subtype === 'COATED' && ['FRONT', 'BACK', 'BOTH'].includes(p.coated_side), back = coated && p.coated_side === 'BACK';
    return { id: 'mine-' + p.id, kind: coated ? 'coated' : 'glass', maker: p.manufacturer_name, name: p.name, coating: p.coating_name, e: +p.thickness,
      sub: /diamant|optiwhite|clearvision|starphire|ultra ?clear|low[- ]?iron|eurowhite|ultrawhite|optiblanc/i.test(p.name + ' ' + (p.appearance || '')) ? 'xclear' : 'clear',
      tau: +s.tf_sol, rho: +(back ? s.rb_sol : s.rf_sol), rhop: +(back ? s.rf_sol : s.rb_sol), eps: +(back ? p.emissivity_back : p.emissivity_front), epsGlass: +(back ? p.emissivity_front : p.emissivity_back), tauv: +s.tf_vis, std: s.calculation_standard_name || '' };
  }
  const okProd = (p) => !!p && !!p.id && (p.kind === 'coated' || p.kind === 'glass') && [p.tau, p.rho, p.rhop, p.eps, p.e].every((v) => Number.isFinite(+v));
  function mineLoad() {
    try {
      const old = JSON.parse(localStorage.getItem(OLDKEY) || 'null');   // bibliothèque importée avec une version précédente
      if (old && Array.isArray(old.products)) {
        if (!/^IGSDB/i.test(old.source || '')) localStorage.setItem(MINEKEY, JSON.stringify(old.products.filter(okProd)));
        localStorage.removeItem(OLDKEY);
      }
      const m = JSON.parse(localStorage.getItem(MINEKEY) || '[]');
      MINE = Array.isArray(m) ? m.filter(okProd) : [];
    } catch (e) { MINE = []; }
    rebuild();
  }
  function mineSave() { try { localStorage.setItem(MINEKEY, JSON.stringify(MINE)); return true; } catch (e) { return false; } }
  /* Index : génériques + mes produits + bibliothèque publiée (si chargée). Les valeurs mesurées restent celles du fichier. */
  function rebuild() {
    const t0 = performance.now();
    INDEX = IXM.build(pub.state === 'ok' ? pub.records : [], { overrides: pub.overrides, mine: MINE });
    INDEX.forEach((x) => { x.typeLabel = IXM.TYPES[x.type]; });
    perf.indexBuild = performance.now() - t0;
  }
  const refreshLib = () => { const el = $('#buLib'); if (el) el.outerHTML = libLine(); if (PFC) PFC.refresh(); };
  function metaLoad() {
    if (pub.meta || pub.metaAsked) return;
    pub.metaAsked = true;
    fetch(META_URL, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((m) => { if (m) { pub.meta = m; refreshLib(); } }).catch(() => {});
  }
  function pubLoad() {
    if (pub.state === 'ok') return Promise.resolve();
    if (pub.state === 'loading') return pub.promise;
    pub.state = 'loading'; pub.err = '';
    const t0 = performance.now(), v = pub.meta && pub.meta.extracted ? '?v=' + encodeURIComponent(pub.meta.extracted) : '';
    pub.promise = Promise.all([
      fetch(PUB_URL + v, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }),
      fetch(OVR_URL + v, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))
    ]).then(([j, ov]) => {
      pub.records = j.products || []; pub.overrides = ov || {};
      if (!pub.meta) { pub.meta = {}; ['igdb_version', 'extracted', 'count', 'license'].forEach((k) => { pub.meta[k] = j[k]; }); }
      pub.state = pub.records.length ? 'ok' : 'error'; if (!pub.records.length) pub.err = 'fichier vide';
      perf.libLoad = performance.now() - t0;
      rebuild();
    }).catch((e) => { pub.state = 'error'; pub.err = (e && e.message) || 'erreur réseau'; }).then(refreshLib);
    return pub.promise;
  }
  const igdbVer = () => (pub.meta && pub.meta.igdb_version ? ' v' + String(pub.meta.igdb_version).replace(/\.0+$/, '') : '');
  const attribution = () => `Données : LBNL IGDB${igdbVer()}, <a href="https://windows.lbl.gov/igdb-license" target="_blank" rel="noopener">CC BY-ND 4.0</a> — valeurs mesurées non modifiées`;
  function libLine() {
    const imp = '<label class="btn sm" style="cursor:pointer">Importer mes produits .json<input type="file" accept=".json,application/json" data-buimp hidden></label>';
    const n = pub.state === 'ok' ? pub.records.length : pub.meta && pub.meta.count;
    const head = pub.state === 'error' ? `Bibliothèque LBNL IGDB non chargée (${esc(pub.err)}) <button type="button" class="btn sm" data-buact="libretry">Réessayer</button>`
      : n ? `Bibliothèque LBNL IGDB${igdbVer()} : <b>${n} produits</b>${pub.state === 'ok' ? ' chargés' : pub.state === 'loading' ? ' <span class="bu-spin"></span> chargement…' : ' (chargés à la première recherche)'}` : 'Bibliothèque LBNL IGDB : chargée à la première recherche';
    return `<div id="buLib" class="cap" style="margin:6px 0 0">${head} · <button type="button" class="btn sm" data-buact="browse">Parcourir la bibliothèque…</button> · mes produits : <b>${MINE.length}</b> ${imp}${MINE.length ? ' <button type="button" class="btn sm ghost" data-buact="libclear">Retirer mes produits</button>' : ''}<br><span class="muted">${attribution()}</span></div>`;
  }

  // ---------- champ « Type / produit » : sources par nature de ligne, libellés, application d'un choix ----------
  const TYPES_OF = { g: ['verre-clair', 'verre-extra-clair', 'verre-teinte', 'feuillete', 'couche-basse-emissivite', 'couche-controle-solaire'], k: ['couche-basse-emissivite', 'couche-controle-solaire', 'autre'], i: ['intercalaire'] };
  const SAISIE = { special: true, id: 'saisie', name: 'Saisie manuelle (fiche fabricant)', maker: '' };
  const capz = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const accepts = (x, e) => !!x && !!e && (x.t === 'k' ? TYPES_OF.k.includes(e.type) && !!e.side : x.t === 'g' ? TYPES_OF.g.includes(e.type) : x.t === 'i' ? e.type === 'intercalaire' : false);
  function rowLabel(x) {
    if (x.t === 'g') return x.glass === 'prod' && x.prod ? x.prod.nom : (O.GLASS[x.glass] || O.GLASS.clear).label;
    if (x.t === 'i') return (O.INTER[x.mat] || O.INTER.PVB).label;
    if (x.t === 'c') return capz((O.GASES[x.gas] || O.GASES.air).label);
    return x.coat.src === 'lib' && x.coat.nom ? x.coat.nom : x.coat.src === 'saisie' ? SAISIE.name : '';
  }
  function pfList(i, q) {
    const x = st.rows[i]; if (!x) return { groups: [] };
    if (x.t === 'c') {
      const G = Object.entries(O.GASES).map(([k, v]) => ({ special: true, id: 'gas-' + k, gas: k, name: capz(v.label), maker: '' })).filter((g) => !q || IXM.norm(g.name).includes(IXM.norm(q)));
      return { groups: [{ title: 'Gaz', items: G }], total: G.length };
    }
    const ok = (e) => accepts(x, e), st0 = { loading: pub.state === 'idle' || pub.state === 'loading', error: pub.state === 'error' ? pub.err : '' };
    const byId = (id) => INDEX.find((e) => e.id === id);
    if (!String(q || '').trim()) {
      const fav = PF.favs().map(byId).filter(ok).slice(0, 6), fs = new Set(fav.map((e) => e.id));
      const rec = PF.recents().map(byId).filter((e) => ok(e) && !fs.has(e.id)).slice(0, 6);
      const gen = INDEX.filter((e) => e.src === 'lamina' && ok(e)).slice(0, x.t === 'g' ? 4 : 8);
      const groups = [{ title: 'Favoris', items: fav }, { title: 'Récents', items: rec }, { title: 'Génériques', items: gen }];
      if (x.t === 'k') groups.push({ title: 'Saisie', items: [SAISIE] });
      return Object.assign({ groups, total: INDEX.filter(ok).length }, st0);
    }
    const res = IXM.search(INDEX, q, { types: TYPES_OF[x.t] }).filter(ok);
    const groups = [{ title: 'Résultats', items: res.slice(0, 30) }];
    if (x.t === 'k') groups.push({ title: 'Saisie', items: [SAISIE] });
    return Object.assign({ groups, total: res.length }, st0);
  }
  /* Applique un choix (générique, produit de bibliothèque ou saisie) à la ligne i. */
  function applyEntry(i, e) {
    const L = st.rows, x = L[i]; if (!x || !e) return;
    const r2 = (v) => Math.round(+v * 2) / 2;
    if (e.special) {
      if (e.gas) x.gas = e.gas;
      else if (e.id === 'saisie') x.coat = { src: 'saisie', tau: '', rho: '', rhop: '', eps: '' };
      return;
    }
    if (e.src === 'lamina') {
      const g = e.gen;
      if (g.t === 'g') { x.glass = g.glass; delete x.prod; }
      else if (g.t === 'i') { x.mat = g.mat; x.e = O.INTER[g.mat].e; }
      else if (g.t === 'kit') { const gl = x.t === 'g' && x.glass !== 'prod' ? x.glass : 'clear'; L.splice(i, 1, { t: 'g', glass: gl, e: g.plies[0] }, { t: 'i', mat: g.mat, e: g.ie }, { t: 'g', glass: gl, e: g.plies[1] }); }
      return;
    }
    const o = IXM.oriented(e);
    if (e.type.indexOf('verre-') === 0) { x.glass = 'prod'; x.prod = { id: e.id, nom: e.name, maker: e.makerRaw || e.maker, k: O.kFromPane(o.tau, +e.e) }; x.e = r2(e.e); return; }
    const kind = e.type === 'couche-basse-emissivite' ? 'lowe' : 'solar';
    const coat = { src: 'lib', id: e.id, nom: e.name, maker: e.makerRaw || e.maker, tau: o.tau, rho: o.rho, rhop: o.rhop, eps: O.epsNormal(o.eps), subGlass: e.sub === 'xclear' ? 'xclear' : 'clear', subE: +e.e };
    if (x.t === 'k') { x.coat = coat; x.kind = kind; return; }
    // verre revêtu choisi sur une ligne « Verre » : substrat + couche proposée du côté de la lame
    x.glass = coat.subGlass; delete x.prod; x.e = r2(e.e);
    const kr = { t: 'k', kind, coat };
    if (L[i + 1] && L[i + 1].t === 'k') L[i + 1] = kr;
    else if (L[i - 1] && L[i - 1].t === 'k') L[i - 1] = kr;
    else L.splice(L[i + 1] && L[i + 1].t === 'c' ? i + 1 : L[i - 1] && L[i - 1].t === 'c' ? i : i + 1, 0, kr);
  }
  function openBrowse(i, q) {
    pubLoad().then(() => {
      const x = i != null ? st.rows[i] : null, lab = x ? `${NAMES[x.t]} ${st.rows.slice(0, i + 1).filter((y) => y.t === x.t).length}` : '';
      const types = x && TYPES_OF[x.t] ? TYPES_OF[x.t].filter((t) => t !== 'feuillete' && t !== 'autre') : [];
      BP.open({ index: INDEX, meta: pub.meta, q: q || '', types, useLabel: lab,
        onUse: x ? (e) => { if (e.src !== 'lamina') PF.pushRecent(e.id); applyEntry(i, e); dirty = true; persist(); const y = window.scrollY; render($('#app')); window.scrollTo(0, y); } : null,
        canUse: (e) => accepts(x, e) });
    });
  }

  function rowsHtml() {
    const rows = st.rows, cnt = { g: 0, i: 0, k: 0, c: 0 }, n = rows.length;
    const plus = (i, title) => `<button type="button" class="btn-plus" data-buact="ins" data-i="${i}" title="${title}" aria-label="${title}">+</button>`;
    const PH = { g: 'clair, extra-clair, planitherm, 44.2…', i: 'PVB, SentryGlas…', k: 'planitherm one, skn 176, climaguard…', c: 'air, argon, krypton' };
    const body = rows.map((x, i) => {
      const b = (a, t, title, dis) => `<button type="button" class="btn sm ghost" data-buact="${a}" data-i="${i}" title="${title}"${dis ? ' disabled' : ''}>${t}</button>`;
      const kind = `<select data-br="${i}:t">${opts(KINDS, x.t)}</select>`;
      let ep = `<input type="number" step="any" min="0" data-br="${i}:e" value="${esc(x.e)}" style="width:76px">`, extra = '';
      const pf = PF.html(i, rowLabel(x), PH[x.t]) + `<button type="button" class="btn sm ghost pf-browse" data-buact="browserow" data-i="${i}" title="Parcourir la bibliothèque pour cette ligne" aria-label="Parcourir la bibliothèque">⋯</button>`;
      if (x.t === 'k') {
        ep = '<span class="muted">—</span>';
        if (x.coat.src === 'lib' && x.coat.id) extra = `<tr class="bu-sub"><td></td><td colspan="4"><p class="cap" style="margin:2px 0 4px">${esc(O.COAT_KINDS[x.kind] || '')} · ${esc(x.coat.maker)} · e = ${fmtG(x.coat.subE, 2)} mm${x.coat.subGlass === 'xclear' ? ' extra-clair' : ''} · τ<sub>e</sub> ${fmtG(x.coat.tau, 3)} · ρ<sub>e</sub> ${fmtG(x.coat.rho, 3)} (couche) · ρ′<sub>e</sub> ${fmtG(x.coat.rhop, 3)} (verre) · ε<sub>n</sub> ${fmtG(x.coat.eps, 3)}</p></td></tr>`;
        else if (x.coat.src === 'saisie') {
          const ci = (k, l, t) => `<label class="field" title="${esc(t)}"><span>${l}</span><input type="number" step="0.01" min="0" max="1" data-br="${i}:c.${k}" value="${esc(x.coat[k])}"></label>`;
          extra = `<tr class="bu-sub"><td></td><td colspan="4"><div class="fields bu-opt"><label class="field"><span>Type de couche</span><select data-br="${i}:kind">${opts(Object.entries(O.COAT_KINDS), x.kind)}</select></label>${ci('tau', 'τ<sub>e</sub>', 'Transmission énergétique directe du verre à couche (NF EN 410)')}${ci('rho', 'ρ<sub>e</sub> côté couche', 'Réflexion énergétique côté couche')}${ci('rhop', 'ρ′<sub>e</sub> côté verre', 'Réflexion énergétique côté verre')}${ci('eps', 'ε<sub>n</sub> couche', 'Émissivité normale de la couche (NF EN 12898)')}</div>
            <p class="cap" style="margin:6px 0 2px">Valeurs du verre à couche données par le fabricant, pour la feuille qui porte la couche.</p></td></tr>`;
        } else extra = '<tr class="bu-sub"><td></td><td colspan="4"><p class="cap" style="margin:2px 0 4px">Taper le nom d’une couche, ou choisir « Saisie manuelle ».</p></td></tr>';
      }
      const f = x.t === 'k' ? faceOf(rows, i) : null;
      const tag = `${NAMES[x.t]} ${++cnt[x.t]}${x.t === 'k' ? (f ? ` <small>(#${f})</small>` : ' <small>(feuilleté)</small>') : i === 0 ? ' <small>(ext.)</small>' : i === n - 1 ? ' <small>(int.)</small>' : ''}`;
      return `<tr><td class="rowh">${tag}</td><td>${kind}</td><td class="pf-cell">${pf}</td><td>${ep}</td>
        <td style="white-space:nowrap">${plus(i, 'Insérer un élément en dessous')}${b('up', '↑', 'Monter', i === 0)}${b('down', '↓', 'Descendre', i === n - 1)}${b('del', '✕', 'Supprimer', n <= 1)}</td></tr>${extra}`;
    }).join('');
    return `<div class="tbl-wrap"><table class="grid sc-comp bu-comp"><thead><tr><th class="rowh">Élément</th><th>Nature</th><th>Type / produit</th><th>Épaisseur [mm]</th><th></th></tr></thead><tbody>${body}</tbody></table></div>
      <div style="display:flex;align-items:center;gap:8px;margin:8px 0 4px">${plus(n - 1, 'Ajouter un élément')}<span class="muted" style="font-size:12.5px">Ajouter un élément</span></div>
      <div id="buCompSum" class="sc-compsum"></div>
      ${libLine()}`;
  }

  function render(app) {
    const { p } = A().crumbK('buildup');
    app.innerHTML = `<div class="page" data-mod="buildup">
      <div class="actionbar">
        <div class="grow"><span class="crumb">${p ? `Projet <b>${esc(p.name)}</b> ›` : 'Hors projet ›'} <b id="buCrumb">${esc(st.name || 'Sans nom')}</b></span><span class="dirty" id="buDirty">${dirty ? 'modifié · non enregistré' : ''}</span></div>
        <div class="btn-group"><button class="btn" data-buact="new">Nouveau</button><button class="btn" data-buact="save">Enregistrer</button><button class="btn" data-buact="saveas">Enregistrer sous…</button></div>
        <button class="btn primary" data-buact="report">Fiche NDC ↗</button>
      </div>
      <div class="sc-layout bu-layout"><div class="sc-in">
        ${blockHead('01', 'Composition', 'Une ligne par élément, de l’extérieur vers l’intérieur : feuille de verre, intercalaire, couche ou lame de gaz.')}
        <div class="fields" style="margin-bottom:12px">${field('Repère', `<input type="text" data-bu="name" value="${esc(st.name)}" style="text-align:left">`)}</div>
        ${rowsHtml()}
        ${blockHead('02', 'Conditions', 'NF P 78-470 § 6.2 : conditions conventionnelles, réelles ou personnalisées.')}
        ${condHtml()}
      </div>
      <div class="sc-out" id="buOut"></div></div>
    </div>`;
    refresh();
    metaLoad();                                   // nombre de produits et version de la base (petit fichier) ; la bibliothèque est chargée par le champ ou le panneau
  }

  function refresh() {
    const out = $('#buOut'); if (!out) return;
    const cn = $('#buCrumb'); if (cn) cn.textContent = st.name || 'Sans nom';
    const dd = $('#buDirty'); if (dd) dd.textContent = dirty ? 'modifié · non enregistré' : '';
    const { B, R } = calc(st), mode = st.view === 'temp' && R.valid ? 'temp' : 'comp';
    const cs = $('#buCompSum');
    if (cs) cs.innerHTML = B.ok ? `<b>${esc(compLabel(st.rows))}</b> · épaisseur ${fmtG(M.totals(B.comp).total, 2)} mm` : `<span style="color:var(--c-red)">${sub(B.msg)}</span>`;
    out.innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><div class="chips">${[['comp', 'Composition'], ['temp', 'Températures']].map(([k, l]) => `<button type="button" class="chip${st.view === k ? ' on' : ''}" data-buact="view" data-v="${k}"${k === 'temp' && !R.valid ? ' disabled title="Calcul thermique incomplet"' : ''}>${l}</button>`).join('')}</div><span class="grow"></span>
        <button type="button" class="btn sm" data-buact="svg"${B.ok ? '' : ' disabled'}>SVG</button><button type="button" class="btn sm" data-buact="png"${B.ok ? '' : ' disabled'}>PNG</button></div>
      <div class="bu-svg" id="buSvg">${B.ok ? SV.svg(B.comp, { mode, th: R }) : '<p class="empty" style="padding:24px">Composition incomplète.</p>'}</div>
      ${results(B, R)}`;
  }

  function results(B, R) {
    const hyp = `<details class="fold"><summary>Hypothèses et limites</summary><div style="font-size:13px;color:var(--ink-2);padding-bottom:12px;line-height:1.6">
        ${esc(O.FILL_NOTE)}<br>
        Propriétés des composants calculées à partir des éléments (valeurs intégrées, incidence normale) : réflexion de 4,4 % par interface air / verre, absorption exponentielle dans le verre et l’intercalaire, aucune réflexion entre verre et intercalaire, réflexions multiples entre éléments. Verre clair et extra-clair calés sur ${esc(O.SOURCES.euroglas)} ; intercalaire calé sur ${esc(O.SOURCES.guardian)} (SentryGlas et EVA : même absorption faute de données) ; ε<sub>n</sub> = 0,89 sans couche.<br>
        Couche : film déduit des valeurs du verre à couche (τ<sub>e</sub>, ρ<sub>e</sub>, ρ′<sub>e</sub>) sur la feuille qui la porte (ou sur le substrat du produit de bibliothèque), puis recombiné avec le verre réel ; une couche au contact de l’intercalaire garde ses propriétés de surface (approximation).<br>
        Bibliothèque : ${attribution()} (${esc(pub.meta && pub.meta.count ? pub.meta.count + ' produits' : 'verriers européens et produits génériques')}, extraits de l’IGSDB) ; produits personnels ajoutés dans ce navigateur. Valeurs intégrées calculées par l’IGSDB selon la méthode NFRC (spectre solaire différent de la NF EN 410, écart usuel de l’ordre de 0,01 à 0,02 sur τ<sub>e</sub>) ; émissivités hémisphériques converties en ε<sub>n</sub> (inversion de l’éq. 9) ; verre de bibliothèque : absorption déduite de son τ<sub>e</sub>, appliquée à l’épaisseur saisie.<br>
        Recherche : taper dans la cellule « Type / produit » (suggestions filtrées selon la nature de la ligne, favoris ★ et produits récents en tête), ou « Parcourir… » pour les filtres (type, fabricant, épaisseur, face revêtue, origine), les curseurs τ<sub>v</sub>, τ<sub>e</sub>, ε et la comparaison. Type, fabricant et famille sont des métadonnées ajoutées par Lamina (règles de js/library-index.js, corrections dans data/library-overrides.json) ; g n’est pas calculé (NF EN 410 non implémentée).<br>
        NF P 78-470 (2015) § 7 à 9 : régime permanent, verre isotherme dans son épaisseur, température de lame = moyenne des deux verres qui la bordent. Gaz : annexe A (identique à la NF EN 673:2024), mélange gaz / air par fractions volumiques (NF EN 673 éq. 10). Éq. (5) : dénominateur (1 − ρ′₁ρ₂)(1 − ρ′₂ρ₃) − τ₂²ρ′₁ρ₃ (coquille dans la forme imprimée).<br>
        Domaine : doubles et triples vitrages (un composant seul : α<sub>e</sub> = α) ; pas de store ni de protection solaire (NF P 78-477-1). Précision annoncée par la norme : ± 1 °C ; les valeurs intégrées peuvent s’écarter du calcul spectral de plusieurs degrés.</div></details>`;
    if (!R.valid) return `${R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}${hyp}`;
    const comps = B.comp.layers.filter((L) => L.t !== 'cav'), cavs = B.comp.layers.filter((L) => L.t === 'cav'), C = R.cond;
    const mx = Math.max(...R.faces.flat()), im = R.T.indexOf(Math.max(...R.T));
    const kp = R.T.map((t, i) => `<div class="kpi${i === im ? ' hero' : ''}"><b>V${i + 1} · ${esc(elsLabel(comps[i].els))}</b><span>${fmt(C.conduction ? Math.max(...R.faces[i]) : t, 1)} <small style="font-size:14px">°C</small></span><small>α<sub>e</sub> = ${fmt(R.ae[i], 4)}${C.conduction ? ` · faces ${fmt(R.faces[i][0], 1)} / ${fmt(R.faces[i][1], 1)}` : ''}</small></div>`).join('')
      + R.Tm.map((t, k) => `<div class="kpi"><b>L${k + 1} · ${fmtG(cavs[k].s, 2)} ${esc(O.GASES[cavs[k].gas.g].label)}</b><span>${fmt(t, 1)} <small style="font-size:14px">°C</small></span><small>T<sub>m</sub> de lame</small></div>`).join('');
    const rows = [];
    const T = (a, f, v, r) => rows.push(`<tr><td>${a}</td><td class="f">${f}</td><td class="num"><b>${v}</b></td><td class="f">${r}</td></tr>`);
    comps.forEach((L, i) => {
      const o = L.opt;
      T(`V${i + 1} — ${esc(elsLabel(L.els))}`, `τ ${fmt(o.tau, 3)} · ρ ${fmt(o.rho, 3)} · ρ′ ${fmt(o.rhop, 3)} · ε<sub>n</sub> ${fmt(+o.eExt, 2)} / ${fmt(+o.eInt, 2)} (modèle optique)`, `α<sub>e</sub> = ${fmt(R.ae[i], 4)}`, R.n === 1 ? 'α = 1 − τ − ρ' : `NF P 78-470 éq. ${R.n === 2 ? (i ? 4 : 3) : 6 + i}`);
    });
    cavs.forEach((L, k) => {
      const g = R.gasProps[k];
      T(`L${k + 1} — ${fmtG(L.s, 2)} mm ${esc(O.GASES[L.gas.g].label)}`, `λ ${fmt(g.lam * 1000, 2)}·10⁻³ · Nu ${fmt(R.Nu[k], 2)} · h<sub>g</sub> ${fmt(R.hg[k], 2)} · h<sub>r</sub> ${fmt(R.hr[k], 2)}`, `h<sub>s</sub> = ${fmt(R.hs[k], 2)} W/(m²·K)`, 'éq. 10-15, annexe A');
    });
    T('Échanges superficiels', `h<sub>e</sub> = h<sub>ce</sub> + ε·4σT<sub>me</sub>³ ; h<sub>i</sub> = h<sub>ci</sub> + ε·4σT<sub>mi</sub>³ (h<sub>ce</sub> ${fmt(C.hce, 1)}, h<sub>ci</sub> ${fmt(C.hci, 1)})`, `${fmt(R.he, 2)} / ${fmt(R.hi, 2)} W/(m²·K)`, 'éq. 18-21');
    T('Convection dans les lames', `Nu = max(1 ; A·(Gr·Pr)<sup>n</sup>), A = ${fmt(R.An.A, 3)}, n = ${fmt(R.An.n, 2)}`, `${R.it} itérations`, '§ 8.1, convergence 0,01 K');
    return `<div class="kpis bu-kpis" style="grid-template-columns:repeat(${R.T.length + R.Tm.length},minmax(0,1fr));margin-top:14px">${kp}</div>
      ${R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}${R.info.map((x) => `<p class="note">${sub(x)}</p>`).join('')}
      <div class="sub-title">Détail du calcul — T max verre ${fmt(mx, 1)} °C</div>
      <div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Couche</th><th>Données</th><th class="num">Résultat</th><th>Référence</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      ${hyp}`;
  }

  // ======================================================================
  //  FICHE NDC
  // ======================================================================
  function page(state, project, idx, total, opt) {
    const s = upgrade(JSON.parse(JSON.stringify(state)));
    const { B, R } = calc(s);
    const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    let n = 0; const H2 = (t) => `<h2><span class="n">${++n}</span>${t}</h2>`;
    const kv = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    const C = R.cond, lbl = compLabel(s.rows);
    const body = R.valid ? results(B, R).replace(/<details[\s\S]*<\/details>/, '') : R.warnings.map((x) => `<p>${sub(x)}</p>`).join('');
    const fig = B.ok ? SV.svg(B.comp, { mode: R.valid ? 'temp' : 'comp', th: R }) : '';
    return `<section class="rp-page"><header class="rp-head"><div class="l"><b>${esc(project || 'Note de calcul')}</b>Vitrage — composition et températures (NF P 78-470 § 6 à 9)${opt && opt.ref ? ' · ' + esc(opt.ref) : ''}</div><div class="r">${!opt || opt.logo ? '<div class="logo-s">tracés</div>' : ''}${esc(s.name)} · ${date}</div></header>
      <div class="rp-title"><h1>${esc(s.name)}${total > 1 ? ` (${idx + 1}/${total})` : ''}</h1><p>${esc(lbl)}${B.ok ? ` · épaisseur totale ${fmt(M.totals(B.comp).total, 2)} mm` : ''} · ${esc(C.label)}</p></div>
      ${H2('Hypothèses')}
      <div class="rp-kv">${kv('Composition', esc(lbl))}${kv('Conditions', `T<sub>ext</sub> ${fmt(C.Te, 1)} °C, T<sub>int</sub> ${fmt(C.Ti, 1)} °C, φ ${fmt(C.phi, 0)} W/m², β ${fmt(C.tilt, 0)}°`)}${kv('Échanges', `h<sub>ce</sub> ${fmt(C.hce, 1)}, h<sub>ci</sub> ${fmt(C.hci, 1)} W/(m²·K)`)}${kv('Modèle', C.conduction ? 'conduction dans le verre (hors norme)' : 'verre isotherme (§ 9)')}${kv('Lames', 'argon ou krypton à 90 % (valeur usuelle)')}</div>
      <div style="margin:8pt 0">${fig}</div>
      ${H2('Résultats')}${body}
      <p style="font-size:7.4pt;color:#555;margin-top:5pt">NF P 78-470 (2015) § 6 à 9 et annexe A ; NF EN 673:2024 § 6.2 (mélanges de gaz). Propriétés optiques intégrées des composants calculées à partir des éléments (verre, intercalaire, couche : valeurs fabricant) ; régime permanent ; précision ± 1 °C (annexe C).</p></section>`;
  }

  // ======================================================================
  //  ÉVÉNEMENTS
  // ======================================================================
  function download(name, data, type) {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportPng(svg, name) {
    const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), w = m ? +m[1] : 720, h = m ? +m[2] : 400;
    const img = new Image(), url = URL.createObjectURL(new Blob([svg.replace(/width="100%"/, `width="${w}" height="${h}"`)], { type: 'image/svg+xml' }));
    img.onload = () => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob((b) => download(name + '.png', b, 'image/png'), 'image/png'); };
    img.src = url;
  }
  function bind(app) {
    const mine = (t) => t.closest && t.closest('[data-mod="buildup"]');
    const rerender = () => { dirty = true; persist(); const y = window.scrollY; render(app); window.scrollTo(0, y); };
    const onEv = (e) => {
      const t = e.target; if (!mine(t)) return;
      if (t.dataset && t.dataset.br) {
        const [si, key] = t.dataset.br.split(':'), x = st.rows[+si]; if (!x) return;
        const num = t.value === '' ? '' : Number(String(t.value).replace(',', '.'));
        if (key === 'e') { x.e = num; dirty = true; persist(); refresh(); return; }
        if (key.startsWith('c.')) { x.coat[key.slice(2)] = num; dirty = true; persist(); refresh(); return; }
        if (e.type !== 'change') return;
        if (key === 't') st.rows[+si] = newRow(t.value);
        else if (key === 'mat') { x.mat = t.value; x.e = O.INTER[t.value].e; }
        else if (key === 'kind') x.kind = t.value;
        else x[key] = t.value;     // gas
        rerender(); return;
      }
      if (t.matches && t.matches('[data-buimp]')) {
        if (e.type !== 'change' || !t.files || !t.files[0]) return;
        const fr = new FileReader();
        fr.onload = () => {
          try {
            // produits au format Lamina (kind, tau, rho…) ou enregistrements IGSDB : ajoutés à « mes produits », sans toucher à la bibliothèque publiée
            const j = JSON.parse(fr.result), arr = Array.isArray(j) ? j : (j.products || []);
            const ps = arr.map((p) => (p && p.integrated_spectral_averages_summary ? fromIgsdb(p)
              : Object.assign({}, p, { mine: true, id: String((p && p.id) || '').startsWith('mine-') ? p.id : 'mine-' + ((p && p.id) || Math.random().toString(36).slice(2, 9)) }))).filter(okProd);
            if (!ps.length) throw new Error('vide');
            const ids = new Set(ps.map((p) => p.id));
            MINE = MINE.filter((p) => !ids.has(p.id)).concat(ps); rebuild();
            A().toast(mineSave() ? `${ps.length} produit${ps.length > 1 ? 's' : ''} ajouté${ps.length > 1 ? 's' : ''} à « mes produits » (${MINE.length} au total)` : 'Stockage du navigateur plein : produits non enregistrés');
          } catch (err) { A().toast('Fichier non reconnu (produits Lamina ou IGSDB attendus)'); }
          const y = window.scrollY; render(app); window.scrollTo(0, y);
        };
        fr.readAsText(t.files[0]);
        return;
      }
      const k = t.dataset && t.dataset.bu; if (!k) return;
      if (e.type === 'input' && (t.tagName === 'SELECT' || t.type === 'checkbox')) return;
      const v = t.type === 'checkbox' ? t.checked : t.value;
      if (k === 'name') st.name = v;
      else { const kk = k.split('.')[1]; st.cond[kk] = t.type === 'checkbox' || kk === 'preset' ? v : (v === '' ? '' : Number(String(v).replace(',', '.'))); }
      dirty = true; persist();
      if (t.dataset.rr && e.type === 'change') { const y = window.scrollY; render(app); window.scrollTo(0, y); return; }
      refresh();
    };
    app.addEventListener('input', onEv);
    app.addEventListener('change', onEv);
    // champ « Type / produit » avec suggestions (js/product-field.js)
    PFC = PF.attach(app, {
      ensure: pubLoad, ready: () => pub.state === 'ok' || pub.state === 'error', list: pfList,
      labelOf: (i) => (st.rows[i] ? rowLabel(st.rows[i]) : ''),
      onPick: (i, e) => { const t0 = performance.now(); applyEntry(i, e); rerender(); perf.pickApply = performance.now() - t0; },
      onBrowse: (i, q) => openBrowse(i, q)
    });
    app.addEventListener('click', async (e) => {
      const t = e.target; if (!mine(t)) return;
      const b = t.closest('[data-buact]'); if (!b) return;
      const a = b.dataset.buact, y = window.scrollY, i = +b.dataset.i, L = st.rows;
      if (a === 'ins') {
        // élément proposé : une lame après une feuille ou après une couche portée par la feuille précédente, sinon une feuille
        const cur = L[i], t2 = !cur ? 'g' : cur.t === 'g' || (cur.t === 'k' && L[i - 1] && L[i - 1].t === 'g') ? 'c' : 'g';
        L.splice(i + 1, 0, newRow(t2)); rerender();
      } else if (a === 'up' && i > 0) { [L[i - 1], L[i]] = [L[i], L[i - 1]]; rerender(); }
      else if (a === 'down' && i < L.length - 1) { [L[i + 1], L[i]] = [L[i], L[i + 1]]; rerender(); }
      else if (a === 'del' && L.length > 1) { L.splice(i, 1); rerender(); }
      else if (a === 'libretry') { pub.state = 'idle'; pubLoad(); refreshLib(); }
      else if (a === 'browse') openBrowse(null, '');
      else if (a === 'browserow') openBrowse(i, '');
      else if (a === 'libclear') { if (!(await A().confirmBox('Retirer mes produits', `Retirer les ${MINE.length} produits personnels de ce navigateur ? La bibliothèque LBNL IGDB reste disponible, et les produits déjà choisis dans les compositions restent en place.`))) return; MINE = []; mineSave(); rebuild(); const y2 = window.scrollY; render(app); window.scrollTo(0, y2); }
      else if (a === 'view') { st.view = b.dataset.v; persist(); refresh(); }
      else if (a === 'svg' || a === 'png') {
        const { B, R } = calc(st); if (!B.ok) return;
        const sv = SV.svg(B.comp, { mode: st.view === 'temp' && R.valid ? 'temp' : 'comp', th: R });
        const nm = 'lamina-' + String(st.name || 'build-up').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
        if (a === 'svg') download(nm + '.svg', sv, 'image/svg+xml'); else exportPng(sv, nm);
      } else if (a === 'save' || a === 'saveas') { const ok = await A().saveItem('buildup', st, a === 'saveas'); if (ok) { dirty = false; persist(); render(app); window.scrollTo(0, y); } }
      else if (a === 'new') {
        if (dirty && !(await A().confirmBox('Nouveau build-up', 'Les modifications non enregistrées seront perdues. Continuer ?'))) return;
        st = defaultState(); A().newItem('buildup'); dirty = false; persist(); render(app);
      } else if (a === 'report') window.LaminaReport.open([{ state: st, project: A().crumbK('buildup').p ? A().crumbK('buildup').p.name : '' }]);
    });
  }
  function load(state) { st = upgrade(state); dirty = false; persist(); }

  const api = { init, render, bind, page, load, flush, get state() { return st; }, get dirty() { return dirty; }, summary };
  window.LaminaModules = window.LaminaModules || {};
  window.LaminaModules.buildup = { kind: 'buildup', route: 'buildup', title: 'Build-Up', short: 'composition et températures', ref: 'NF P 78-470 § 6-9', api, upgrade };
})();
