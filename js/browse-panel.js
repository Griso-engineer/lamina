/* ==========================================================================
   Lamina — panneau « Parcourir » de la bibliothèque de verres et de couches (Build-Up).
   Recherche (js/library-index.js), facettes avec comptes, curseurs de performance avec histogramme,
   résultats regroupés par famille (triables, dépliables), fiche détail avec courbe spectrale si disponible,
   comparaison de 2 à 4 produits. Données : LBNL IGDB, CC BY-ND 4.0 — valeurs mesurées non modifiées.
   ========================================================================== */
(function (root) {
  'use strict';
  const IX = () => root.LaminaLibIndex;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f2 = (x, d = 3) => (x == null || x === '' || !Number.isFinite(+x) ? '—' : (+x).toLocaleString('fr-FR', { maximumFractionDigits: d }));
  const rng = (r, d = 2) => (!r ? '—' : Math.abs(r[0] - r[1]) < 5e-4 ? f2(r[0], d) : `${f2(r[0], d)} – ${f2(r[1], d)}`);
  const FACET_TITLES = { type: 'Type', maker: 'Fabricant', e: 'Épaisseur [mm]', side: 'Face revêtue', src: 'Origine' };
  const SLIDERS = [['tauV', 'τ<sub>v</sub>', 'tauV'], ['tauE', 'τ<sub>e</sub>', 'tauE'], ['eps', 'ε face revêtue', 'epsCoated']];
  const COLORS = ['#3b6fb6', '#d73027', '#1a9850', '#984ea3'];
  const spectra = new Map();   // id IGSDB → données spectrales (data/spectra/<id>.json) ou null
  let specIndex = null;        // ids disponibles (data/spectra/index.json), chargé une fois
  const specList = () => specIndex || (specIndex = fetch('data/spectra/index.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : { ids: [] })).then((j) => new Set((j.ids || []).map(Number))).catch(() => new Set()));

  let P = null;   // état du panneau ouvert
  const perf = (root.LAMINA_PERF = root.LAMINA_PERF || {});

  function open(o) {
    const t0 = performance.now();
    close();
    P = {
      index: o.index, meta: o.meta || {}, onUse: o.onUse || null, useLabel: o.useLabel || '', canUse: o.canUse || (() => true),
      q: o.q || '', f: { type: new Set(o.types || []), maker: new Set(), e: new Set(), side: new Set(), src: new Set(o.src || []) },
      r: { tauV: null, tauE: null, eps: null }, sort: { k: 'rel', dir: 1 }, open: new Set(), sel: null, cmp: new Set(), page: 60, showFilters: window.innerWidth > 900
    };
    const el = document.createElement('div');
    el.className = 'bp-bg'; el.id = 'bpBg';
    el.innerHTML = `<div class="bp" role="dialog" aria-modal="true" aria-labelledby="bpTitle">
      <div class="bp-head"><h3 id="bpTitle">Bibliothèque de verres et de couches</h3>
        <input type="search" id="bpQ" role="searchbox" aria-label="Rechercher dans la bibliothèque" placeholder="Rechercher : nom, famille, fabricant, référence (ex. planitherm one, skn 176, extra clair)" value="${esc(P.q)}">
        <span id="bpCount" class="bp-count"></span><button type="button" class="btn sm" data-bp="filters" aria-expanded="${P.showFilters}">Filtres</button><button type="button" class="btn sm ghost" data-bp="close" aria-label="Fermer">✕</button></div>
      <div class="bp-chips" id="bpChips"></div>
      <div class="bp-body"><aside class="bp-filters" id="bpFilters"></aside><section class="bp-res" id="bpRes"></section><aside class="bp-detail" id="bpDetail"></aside></div>
      <div class="bp-foot">${esc('Données : LBNL IGDB')}${P.meta.igdb_version ? ' v' + esc(String(P.meta.igdb_version).replace(/\.0+$/, '')) : ''}, <a href="https://windows.lbl.gov/igdb-license" target="_blank" rel="noopener">CC BY-ND 4.0</a> — valeurs mesurées non modifiées. Valeurs intégrées calculées par l’IGSDB (méthode NFRC) ; g non calculé.</div></div>`;
    document.body.appendChild(el);
    document.body.style.overflow = 'hidden';
    el.addEventListener('click', onClick); el.addEventListener('input', onInput); el.addEventListener('change', onInput);
    document.addEventListener('keydown', onKey);
    P.el = el; P.prevFocus = document.activeElement;
    update();
    el.querySelector('#bpQ').focus();
    perf.browseOpen = performance.now() - t0;
  }
  function close() {
    if (!P) return;
    P.el.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', onKey);
    if (P.prevFocus && P.prevFocus.focus) try { P.prevFocus.focus(); } catch (e) { /* ignore */ }
    P = null;
  }
  const onKey = (e) => { if (e.key === 'Escape' && P) { e.preventDefault(); close(); } };

  // ---------- calcul des résultats ----------
  function filters() { return Object.assign({}, P.f, { tauV: P.r.tauV, tauE: P.r.tauE, eps: P.r.eps }); }
  function compute() {
    const t0 = performance.now(), X = IX();
    const base = X.search(P.index, P.q), f = filters();
    const res = X.filter(base, f), fac = X.facets(base, f);
    let fams = X.families(res);
    if (P.sort.k !== 'rel') {
      const key = { family: (g) => g.family.toLowerCase(), maker: (g) => g.maker.toLowerCase(), e: (g) => +g.thick[0] || 0, tauV: (g) => (g.tauV ? g.tauV[0] : -1), tauE: (g) => (g.tauE ? g.tauE[0] : -1), rhoE: (g) => (g.rhoE ? g.rhoE[0] : -1), eps: (g) => (g.epsCoated ? g.epsCoated[0] : 9), igdb: (g) => +g.items[0].igdb || 0 }[P.sort.k];
      fams = fams.slice().sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * P.sort.dir);
    }
    perf.browseFilter = performance.now() - t0;
    return { base, res, fac, fams };
  }
  /* Histogramme et bornes d'un curseur sur les résultats sans ce curseur. */
  function hist(base, key, rk) {
    const f = filters(); f[rk] = null;
    const vals = IX().filter(base, f).map((x) => x[key]).filter((v) => v != null && v !== '' && Number.isFinite(+v)).map(Number);
    const B = 20, h = new Array(B).fill(0);
    vals.forEach((v) => { h[Math.min(B - 1, Math.max(0, Math.floor(v * B)))]++; });
    return { h, n: vals.length };
  }

  // ---------- rendu ----------
  function update() {
    if (!P) return;
    const R = compute(); P.R = R;
    P.el.querySelector('#bpCount').textContent = `${R.res.length} produit${R.res.length > 1 ? 's' : ''} · ${R.fams.length} famille${R.fams.length > 1 ? 's' : ''}`;
    renderChips(); renderFilters(R); renderRes(R); renderDetail();
  }
  function renderChips() {
    const X = IX(), chips = [];
    for (const k of Object.keys(P.f)) for (const v of P.f[k]) chips.push(`<button type="button" class="bp-chip" data-bpchip="${k}" data-v="${esc(v)}" aria-label="Retirer le filtre ${esc(FACET_TITLES[k])} : ${esc(k === 'type' ? X.TYPES[v] : v)}">${esc(FACET_TITLES[k])} : ${esc(k === 'type' ? X.TYPES[v] : v)} ✕</button>`);
    for (const [k, l] of SLIDERS) if (P.r[k]) chips.push(`<button type="button" class="bp-chip" data-bpchip="r:${k}">${l} ${f2(P.r[k][0], 2)} – ${f2(P.r[k][1], 2)} ✕</button>`);
    if (P.q) chips.unshift(`<button type="button" class="bp-chip" data-bpchip="q">« ${esc(P.q)} » ✕</button>`);
    P.el.querySelector('#bpChips').innerHTML = chips.length ? chips.join('') + '<button type="button" class="btn sm ghost" data-bp="reset">Réinitialiser les filtres</button>' : '<span class="muted">Aucun filtre actif.</span>';
  }
  function renderFilters(R) {
    const X = IX(), el = P.el.querySelector('#bpFilters');
    el.hidden = !P.showFilters;
    if (!P.showFilters) return;
    let h = '';
    for (const k of Object.keys(FACET_TITLES)) {
      const m = R.fac[k];
      let opts = Array.from(m.entries());
      for (const v of P.f[k]) if (!m.has(v)) opts.push([v, 0]);
      opts.sort((a, b) => (k === 'e' ? +a[0] - +b[0] : b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))));
      h += `<fieldset class="bp-fs"><legend>${FACET_TITLES[k]}</legend>${opts.map(([v, n]) => `<label class="check bp-opt"><input type="checkbox" data-bpf="${k}" value="${esc(v)}"${P.f[k].has(v) ? ' checked' : ''}> <span>${esc(k === 'type' ? X.TYPES[v] || v : v)}</span><small>${n}</small></label>`).join('')}</fieldset>`;
    }
    for (const [k, l, key] of SLIDERS) {
      const H = hist(R.base, key, k), mx = Math.max(1, ...H.h), r = P.r[k] || [0, 1];
      const bars = H.h.map((c, i) => `<rect x="${i * 10}" y="${30 - (c / mx) * 30}" width="9" height="${(c / mx) * 30}" fill="${i / 20 >= r[0] - 1e-9 && (i + 1) / 20 <= r[1] + 1e-9 ? '#6b8fc2' : '#d5d9df'}"/>`).join('');
      h += `<fieldset class="bp-fs"><legend>${l} <small>${f2(r[0], 2)} – ${f2(r[1], 2)}</small></legend><svg viewBox="0 0 200 30" width="100%" height="30" aria-hidden="true">${bars}</svg>
        <div class="bp-range"><input type="range" min="0" max="1" step="0.01" value="${r[0]}" data-bpr="${k}" data-end="0" aria-label="${esc(l.replace(/<[^>]+>/g, ''))} minimum"><input type="range" min="0" max="1" step="0.01" value="${r[1]}" data-bpr="${k}" data-end="1" aria-label="${esc(l.replace(/<[^>]+>/g, ''))} maximum"></div></fieldset>`;
    }
    el.innerHTML = h;
  }
  function renderRes(R) {
    const th = (k, l, cls) => `<th class="${cls || ''}"><button type="button" class="bp-sort" data-bpsort="${k}">${l}${P.sort.k === k ? (P.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
    const rows = R.fams.slice(0, P.page).map((g) => {
      const op = P.open.has(g.key) || g.items.length === 1;
      const fam = `<tr class="bp-fam${op ? ' open' : ''}" data-bpfam="${esc(g.key)}"><td>${g.items.length > 1 ? (op ? '▾' : '▸') : ''}</td><td><b>${esc(g.family)}</b>${g.items.length > 1 ? ` <small class="muted">${g.items.length} variantes</small>` : ''}<br><small class="muted">${esc(IX().TYPES[g.type] || '')}</small></td><td>${esc(g.maker)}</td><td>${esc(g.thick.join(', '))}</td><td class="num">${rng(g.tauV)}</td><td class="num">${rng(g.tauE)}</td><td class="num">${rng(g.rhoE)}</td><td class="num">${rng(g.epsCoated)}</td><td></td></tr>`;
      const vars = op ? g.items.map((x) => `<tr class="bp-var${P.sel === x.id ? ' sel' : ''}" data-bpsel="${esc(x.id)}"><td><input type="checkbox" data-bpcmp="${esc(x.id)}"${P.cmp.has(x.id) ? ' checked' : ''}${!P.cmp.has(x.id) && P.cmp.size >= 4 ? ' disabled' : ''} aria-label="Comparer ${esc(x.name)}"></td><td>${esc(x.name)}${x.src === 'mine' ? ' <span class="pf-badge">mes produits</span>' : ''}</td><td><small>${esc(x.makerRaw || x.maker)}</small></td><td>${x.e != null ? f2(x.e, 2) : '—'}</td><td class="num">${f2(x.tauV)}</td><td class="num">${f2(x.tauE)}</td><td class="num">${f2(x.rhoE)}</td><td class="num">${f2(x.epsCoated)}</td><td class="num"><small>${x.igdb || ''}</small></td></tr>`).join('') : '';
      return fam + vars;
    }).join('');
    const more = R.fams.length > P.page ? `<p style="text-align:center;margin:8px 0"><button type="button" class="btn sm" data-bp="more">Afficher plus (${R.fams.length - P.page} familles)</button></p>` : '';
    const cmp = P.cmp.size ? `<div class="bp-cmpbar">${P.cmp.size} produit${P.cmp.size > 1 ? 's' : ''} à comparer <button type="button" class="btn sm primary" data-bp="compare"${P.cmp.size < 2 ? ' disabled' : ''}>Comparer</button> <button type="button" class="btn sm ghost" data-bp="cmpclear">Vider</button></div>` : '';
    P.el.querySelector('#bpRes').innerHTML = `${cmp}<div class="tbl-wrap"><table class="tbl compact bp-tbl"><thead><tr><th></th>${th('family', 'Famille')}${th('maker', 'Fabricant')}${th('e', 'Épaisseurs')}${th('tauV', 'τ<sub>v</sub>', 'num')}${th('tauE', 'τ<sub>e</sub>', 'num')}${th('rhoE', 'ρ<sub>e</sub>', 'num')}${th('eps', 'ε', 'num')}${th('igdb', 'IGDB', 'num')}</tr></thead><tbody>${rows || '<tr><td colspan="9" class="muted">Aucun produit ne correspond.</td></tr>'}</tbody></table></div>${more}`;
  }
  const byId = (id) => P.index.find((x) => x.id === id);
  function renderDetail() {
    const el = P.el.querySelector('#bpDetail');
    const cmpMode = P.view === 'compare' && P.cmp.size >= 2;
    P.el.querySelector('.bp-body').classList.toggle('cmp', cmpMode);
    if (cmpMode) { el.innerHTML = compareHtml(); loadSpectra(Array.from(P.cmp)); return; }
    const x = P.sel && byId(P.sel);
    if (!x) { el.innerHTML = '<p class="muted" style="margin-top:12px">Cliquer un produit pour voir sa fiche. Cocher 2 à 4 produits pour les comparer.</p>'; return; }
    const X = IX(), use = P.onUse && P.canUse(x);
    const row = (a, b) => `<tr><td>${a}</td><td class="num">${b}</td></tr>`;
    const r = x.rec ? x.rec.integrated_spectral_averages_summary : {};
    el.innerHTML = `<div class="bp-card"><h4>${esc(x.name)}</h4><p class="muted" style="margin:2px 0 8px">${esc(x.family)} · ${esc(x.makerRaw || x.maker)} · ${esc(X.TYPES[x.type] || '')}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${use ? `<button type="button" class="btn sm primary" data-bpuse="${esc(x.id)}">Utiliser${P.useLabel ? ' — ' + esc(P.useLabel) : ''}</button>` : ''}${x.src !== 'lamina' ? `<button type="button" class="btn sm" data-bpfav="${esc(x.id)}">${root.LaminaProductField && root.LaminaProductField.isFav(x.id) ? '★ Favori' : '☆ Ajouter aux favoris'}</button>` : ''}</div>
      <table class="tbl compact"><tbody>${row('Épaisseur', x.e != null ? f2(x.e, 3) + ' mm' : '—')}${row('Face revêtue', esc(X.sideLabel(x)))}${row('τ<sub>v</sub> / ρ<sub>v</sub> avant / arrière', `${f2(x.tauV)} / ${f2(r && r.rf_vis)} / ${f2(r && r.rb_vis)}`)}${row('τ<sub>e</sub>', f2(x.tauE))}${row('ρ<sub>e</sub> avant / arrière', `${f2(x.rhoE)} / ${f2(x.rhoEprime)}`)}${row('ε avant / arrière (hémisphérique)', `${f2(x.epsFront)} / ${f2(x.epsBack)}`)}${row('g', '<span class="muted" title="Calcul NF EN 410 non implémenté">non calculé</span>')}</tbody></table>
      <p class="cap" style="margin:8px 0 4px">${x.src === 'igdb' ? `Source : LBNL IGDB v${esc(String(x.ver || '').replace(/\.0+$/, ''))} — IGDB ${esc(x.igdb)}${x.nfrc ? ', NFRC ' + esc(x.nfrc) : ''} ; valeurs intégrées ${esc(x.std || 'NFRC')} ; licence <a href="https://windows.lbl.gov/igdb-license" target="_blank" rel="noopener">CC BY-ND 4.0</a>, valeurs non modifiées.` : x.src === 'mine' ? 'Produit personnel importé dans ce navigateur.' : 'Élément générique de Lamina (sans données fabricant).'}</p>
      <div id="bpSpec">${x.src === 'igdb' ? '<p class="cap"><span class="bu-spin"></span> Spectre…</p>' : ''}</div></div>`;
    if (x.src === 'igdb') loadSpectra([x.id]);
  }
  function compareHtml() {
    const L = Array.from(P.cmp).map(byId).filter(Boolean), X = IX();
    const row = (l, fn) => `<tr><td>${l}</td>${L.map((x) => `<td class="num">${fn(x)}</td>`).join('')}</tr>`;
    return `<div class="bp-card"><h4>Comparaison</h4><p style="margin:4px 0 8px"><button type="button" class="btn sm ghost" data-bp="cmpback">← Fiche</button></p>
      <div class="tbl-wrap"><table class="tbl compact"><thead><tr><th></th>${L.map((x, i) => `<th style="color:${COLORS[i]}">${esc(x.name)}</th>`).join('')}</tr></thead><tbody>
      ${row('Fabricant', (x) => esc(x.maker))}${row('Type', (x) => esc(X.TYPES[x.type] || ''))}${row('e [mm]', (x) => f2(x.e, 2))}${row('Face revêtue', (x) => esc(X.sideLabel(x)))}${row('τ<sub>v</sub>', (x) => f2(x.tauV))}${row('τ<sub>e</sub>', (x) => f2(x.tauE))}${row('ρ<sub>e</sub> av. / arr.', (x) => `${f2(x.rhoE)} / ${f2(x.rhoEprime)}`)}${row('ε face revêtue', (x) => f2(x.epsCoated))}${row('IGDB', (x) => esc(x.igdb || '—'))}</tbody></table></div>
      <div id="bpSpec"></div></div>`;
  }

  // ---------- spectres (data/spectra/<id IGSDB>.json, s'ils sont publiés) ----------
  function loadSpectra(ids) {
    const want = ids.map(byId).filter((x) => x && x.src === 'igdb');
    const todo = want.filter((x) => !spectra.has(x.rec.id));
    specList().then((avail) => Promise.all(todo.map((x) => (avail.has(+x.rec.id) ? fetch(`data/spectra/${x.rec.id}.json`, { cache: "force-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)).then((d) => spectra.set(x.rec.id, d)))))
      .then(() => { const el = P && P.el.querySelector('#bpSpec'); if (el) el.innerHTML = specSvg(want); });
  }
  function specSvg(list) {
    const S = list.map((x) => ({ x, d: spectra.get(x.rec.id) })).filter((s) => s.d && Array.isArray(s.d.wavelength_data));
    if (!S.length) return `<p class="cap">Courbe spectrale non disponible : les spectres (≈ 75 ko par produit) ne sont pas publiés dans Lamina pour l’instant ; ils peuvent être extraits avec <code>tools/igsdb-extract.ps1 -Spectra</code>.</p>`;
    const W = 300, H = 150, x0 = 30, y0 = 10, w = W - 40, h = H - 34, X = (l) => x0 + (l - 0.3) / 2.2 * w, Y = (v) => y0 + (1 - v) * h;
    let s = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="#fff" stroke="#ccc"/>`;
    [0.5, 1, 1.5, 2, 2.5].forEach((l) => { s += `<line x1="${X(l)}" y1="${y0 + h}" x2="${X(l)}" y2="${y0 + h + 3}" stroke="#888"/><text x="${X(l)}" y="${y0 + h + 13}" font-size="8" text-anchor="middle" fill="#666">${l * 1000}</text>`; });
    [0, 0.5, 1].forEach((v) => { s += `<text x="${x0 - 4}" y="${Y(v) + 3}" font-size="8" text-anchor="end" fill="#666">${String(v).replace('.', ',')}</text>`; });
    s += `<text x="${x0 + w / 2}" y="${H - 2}" font-size="8" text-anchor="middle" fill="#666">longueur d’onde [nm]</text>`;
    S.forEach(({ d }, i) => {
      const pts = d.wavelength_data.map((p) => ({ l: +p.w, v: p.specular || {} })).filter((p) => p.l >= 0.3 && p.l <= 2.5);
      const path = (k) => pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.l).toFixed(1)} ${Y(+p.v[k]).toFixed(1)}`).join('');
      const c = S.length > 1 ? COLORS[i] : null;
      s += `<path d="${path('tf')}" fill="none" stroke="${c || '#3b6fb6'}" stroke-width="1.3"/>`;
      s += `<path d="${path('rf')}" fill="none" stroke="${c || '#d73027'}" stroke-width="1" stroke-dasharray="${S.length > 1 ? '4 2' : '0'}"/>`;
      if (S.length === 1) s += `<path d="${path('rb')}" fill="none" stroke="#999" stroke-width="1" stroke-dasharray="3 2"/>`;
    });
    const leg = S.length === 1 ? '<span style="color:#3b6fb6">— T</span> <span style="color:#d73027">— R avant</span> <span style="color:#999">- - R arrière</span>' : 'trait plein : T ; tirets : R avant';
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Courbe spectrale">${s}</svg><p class="cap" style="margin:2px 0">${leg} (300-2 500 nm, données IGDB non modifiées)</p>`;
  }

  // ---------- événements ----------
  function onInput(e) {
    const t = e.target;
    if (t.id === 'bpQ') { if (e.type === 'input') { P.q = t.value; P.page = 60; update(); } return; }
    if (t.dataset.bpf && e.type === 'change') { const s = P.f[t.dataset.bpf]; if (t.checked) s.add(t.value); else s.delete(t.value); P.page = 60; update(); return; }
    if (t.dataset.bpr) {
      const k = t.dataset.bpr, r = (P.r[k] || [0, 1]).slice(); r[+t.dataset.end] = +t.value;
      if (r[0] > r[1]) r.reverse();
      P.r[k] = r[0] <= 0 && r[1] >= 1 ? null : r;
      if (e.type === 'change' || e.type === 'input') { const R = compute(); P.R = R; P.el.querySelector('#bpCount').textContent = `${R.res.length} produit${R.res.length > 1 ? 's' : ''} · ${R.fams.length} familles`; renderRes(R); renderChips(); if (e.type === 'change') renderFilters(R); }
      return;
    }
    if (t.dataset.bpcmp && e.type === 'change') { if (t.checked) P.cmp.add(t.dataset.bpcmp); else P.cmp.delete(t.dataset.bpcmp); renderRes(P.R); if (P.view === 'compare') renderDetail(); }
  }
  function onClick(e) {
    const t = e.target;
    if (t === P.el) { close(); return; }
    const b = t.closest('[data-bp]');
    if (b) {
      const a = b.dataset.bp;
      if (a === 'close') close();
      else if (a === 'filters') { P.showFilters = !P.showFilters; update(); }
      else if (a === 'reset') { Object.values(P.f).forEach((s) => s.clear()); P.r = { tauV: null, tauE: null, eps: null }; P.q = ''; P.el.querySelector('#bpQ').value = ''; update(); }
      else if (a === 'more') { P.page += 60; renderRes(P.R); }
      else if (a === 'compare') { P.view = 'compare'; renderDetail(); }
      else if (a === 'cmpback') { P.view = ''; renderDetail(); }
      else if (a === 'cmpclear') { P.cmp.clear(); P.view = ''; renderRes(P.R); renderDetail(); }
      return;
    }
    const ch = t.closest('[data-bpchip]');
    if (ch) {
      const k = ch.dataset.bpchip;
      if (k === 'q') { P.q = ''; P.el.querySelector('#bpQ').value = ''; } else if (k.startsWith('r:')) P.r[k.slice(2)] = null; else P.f[k].delete(ch.dataset.v);
      update(); return;
    }
    const so = t.closest('[data-bpsort]');
    if (so) { const k = so.dataset.bpsort; P.sort = P.sort.k === k ? { k, dir: -P.sort.dir } : { k, dir: 1 }; renderRes(compute()); return; }
    if (t.closest('[data-bpcmp]')) return;
    const u = t.closest('[data-bpuse]');
    if (u) { const x = byId(u.dataset.bpuse), cb = P.onUse; close(); if (x && cb) cb(x); return; }
    const fv = t.closest('[data-bpfav]');
    if (fv) { if (root.LaminaProductField) root.LaminaProductField.toggleFav(fv.dataset.bpfav); renderDetail(); return; }
    const fam = t.closest('[data-bpfam]');
    if (fam) { const k = fam.dataset.bpfam; if (P.open.has(k)) P.open.delete(k); else P.open.add(k); const g = P.R.fams.find((y) => y.key === k); if (g && g.items.length === 1) { P.sel = g.items[0].id; P.view = ''; renderDetail(); } renderRes(P.R); return; }
    const v = t.closest('[data-bpsel]');
    if (v) { P.sel = v.dataset.bpsel; P.view = ''; renderRes(P.R); renderDetail(); }
  }

  root.LaminaBrowse = { open, close, get state() { return P; } };
})(window);
