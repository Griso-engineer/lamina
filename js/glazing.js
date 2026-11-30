/* ==========================================================================
   Lamina — onglet « Build-Up » : composition du vitrage et températures sous rayonnement solaire.
   Briques : glazing-model.js (modèle, saisie texte), glazing-library.js (produits), thermal-calc.js
   (NF P 78-470 § 6-9), glazing-svg.js (coupe), glazing-editor.js (éditeur partagé).
   ========================================================================== */
(function () {
  'use strict';
  const M = window.LaminaComp, TH = window.LaminaThermal, SV = window.LaminaSection, ED = window.LaminaEditor, LIB = window.LaminaLib;
  const A = () => window.LaminaApp;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const sub = (s) => esc(s).replace(/_([A-Za-z0-9,.;′]+)/g, '<sub>$1</sub>');
  const blockHead = (n, t, p) => `<div class="block-head sc-head"><span class="num">${n}</span><h2>${t}</h2><p>${p || ''}</p></div>`;
  let st = null, dirty = false, db = null;
  const ui = { sel: 0, libOpen: false, q: '', mine: false, err: '', text: '' };

  /* Exemple de départ : NF P 78-470 C.2.1 (6 / 16 argon 90 % / 4, couche #3), produits « exemples » de l'annexe C. */
  function defaultComp() {
    const c = M.parse('6-16Ar90-4#3'), S = M.structure(c);
    S.comps[0].opt = { tau: 0.81, rho: 0.07, rhop: 0.07, eExt: 0.89, eInt: 0.89 };
    S.comps[0].prod = { id: 'nfp78470-clair-6', nom: 'Exemple NF P 78-470 – clair 6 mm', src: 'NF P 78-470 annexe C, tableaux C.1, C.4, C.22' };
    S.comps[1].opt = { tau: 0.59, rho: 0.29, rhop: 0.25, eExt: 0.03, eInt: 0.89 };
    S.comps[1].prod = { id: 'nfp78470-c1-couche-4', nom: 'Exemple NF P 78-470 – à couche 4 mm (C.1)', src: 'NF P 78-470 annexe C, tableau C.1 (couche #3)' };
    return c;
  }
  function defaultState() { return { v: 1, kind: 'buildup', name: 'Build-up 1', comp: defaultComp(), view: 'temp', cond: Object.assign({}, TH.DEF_COND) }; }
  function upgrade(s) {
    const d = defaultState();
    Object.keys(d).forEach((k) => { if (s[k] === undefined) s[k] = d[k]; });
    s.cond = Object.assign({}, TH.DEF_COND, s.cond || {});
    return s;
  }
  function summary(s) {
    try {
      const R = TH.compute(s.comp, s.cond), mx = R.valid ? Math.max(...R.faces.flat()) : null;
      return { type: 'Build-Up', sec: M.serialize(s.comp), gov: R.valid ? `T max verre ${fmt(mx, 1)} °C (${R.cond.ref})` : 'calcul thermique incomplet', max: null };
    } catch (e) { return null; }
  }
  function init(database) { db = database; st = db.draft_buildup ? upgrade(db.draft_buildup) : defaultState(); dirty = !!db.draftDirty_buildup; LIB.onReady(() => { if (location.hash.replace(/^#\/?/, '').split('/')[0] === 'buildup') { const y = window.scrollY; render($('#app')); window.scrollTo(0, y); } }); LIB.load(); }
  function flush(dbx) { dbx.draft_buildup = st; dbx.draftDirty_buildup = dirty; }
  let saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => { flush(db); A().saveDb(); }, 250); }

  // ======================================================================
  //  PAGE
  // ======================================================================
  const field = (label, control, unit, hint, tip) => `<label class="field"${tip ? ` title="${esc(tip)}"` : ''}><span>${label}${unit ? ` <span class="u">[${unit}]</span>` : ''}${tip ? ' <span class="tip">?</span>' : ''}</span>${control}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const inp = (k, o = {}) => `<input type="number" step="any" data-bu="cond.${k}" value="${esc(st.cond[k])}"${o.dis ? ' disabled' : ''}>`;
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

  function render(app) {
    const { p } = A().crumbK('buildup');
    if (ui.sel == null || ui.sel >= st.comp.layers.length) ui.sel = 0;
    app.innerHTML = `<div class="page" data-mod="buildup">
      <div class="actionbar">
        <div class="grow"><span class="crumb">${p ? `Projet <b>${esc(p.name)}</b> ›` : 'Hors projet ›'} <b id="buCrumb">${esc(st.name || 'Sans nom')}</b></span><span class="dirty" id="buDirty">${dirty ? 'modifié · non enregistré' : ''}</span></div>
        <div class="btn-group"><button class="btn" data-buact="new">Nouveau</button><button class="btn" data-buact="save">Enregistrer</button><button class="btn" data-buact="saveas">Enregistrer sous…</button></div>
        <button class="btn primary" data-buact="report">Fiche NDC ↗</button>
      </div>
      <div class="sc-layout bu-layout"><div class="sc-in">
        ${blockHead('01', 'Composition', 'Couches de l’extérieur vers l’intérieur. Cliquer une couche de la coupe la sélectionne dans le tableau.')}
        <div class="fields" style="margin-bottom:12px">${field('Repère', `<input type="text" data-bu="name" value="${esc(st.name)}" style="text-align:left">`)}</div>
        ${ED.html(st.comp, ui)}
        ${blockHead('02', 'Conditions', 'NF P 78-470 § 6.2 : conditions conventionnelles, réelles ou personnalisées.')}
        ${condHtml()}
      </div>
      <div class="sc-out" id="buOut"></div></div>
    </div>`;
    refresh();
  }

  function svgOf(R, mode) { return SV.svg(st.comp, { sel: ui.sel, mode, th: R }); }
  function refresh() {
    const out = $('#buOut'); if (!out) return;
    const cn = $('#buCrumb'); if (cn) cn.textContent = st.name || 'Sans nom';
    const dd = $('#buDirty'); if (dd) dd.textContent = dirty ? 'modifié · non enregistré' : '';
    const R = TH.compute(st.comp, st.cond), mode = st.view === 'temp' && R.valid ? 'temp' : 'comp';
    out.innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><div class="chips">${[['comp', 'Composition'], ['temp', 'Températures']].map(([k, l]) => `<button type="button" class="chip${st.view === k ? ' on' : ''}" data-buact="view" data-v="${k}"${k === 'temp' && !R.valid ? ' disabled title="Calcul thermique incomplet"' : ''}>${l}</button>`).join('')}</div><span class="grow"></span>
        <button type="button" class="btn sm" data-buact="svg">SVG</button><button type="button" class="btn sm" data-buact="png">PNG</button></div>
      <div class="bu-svg" id="buSvg">${svgOf(R, mode)}</div>
      ${results(R)}`;
  }

  function results(R) {
    if (!R.valid) return `${R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}<p class="note">Le calcul des températures demande, pour chaque composant, τ<sub>e</sub>, ρ<sub>e</sub>, ρ′<sub>e</sub> et les émissivités des deux faces (bibliothèque ou saisie).</p>`;
    const S = M.structure(st.comp), C = R.cond;
    const mx = Math.max(...R.faces.flat()), im = R.T.indexOf(Math.max(...R.T));
    const kp = R.T.map((t, i) => `<div class="kpi${i === im ? ' hero' : ''}"><b>V${i + 1} · ${esc(M.designation(S.comps[i]))}</b><span>${fmt(C.conduction ? Math.max(...R.faces[i]) : t, 1)} <small style="font-size:14px">°C</small></span><small>α<sub>e</sub> = ${fmt(R.ae[i], 4)}${C.conduction ? ` · faces ${fmt(R.faces[i][0], 1)} / ${fmt(R.faces[i][1], 1)}` : ''}</small></div>`).join('')
      + R.Tm.map((t, k) => `<div class="kpi"><b>L${k + 1} · ${esc(M.cavLabel(S.cavs[k]))}</b><span>${fmt(t, 1)} <small style="font-size:14px">°C</small></span><small>T<sub>m</sub> de lame</small></div>`).join('');
    const rows = [];
    const T = (a, f, v, r) => rows.push(`<tr><td>${a}</td><td class="f">${f}</td><td class="num"><b>${v}</b></td><td class="f">${r}</td></tr>`);
    S.comps.forEach((L, i) => {
      const o = L.opt;
      T(`V${i + 1} — ${esc(M.designation(L))}${L.prod ? `<br><small class="muted">${esc(L.prod.nom)}${L.prod.mod ? ' (modifié)' : ''}</small>` : ''}`, `τ ${fmt(+o.tau, 2)} · ρ ${fmt(+o.rho, 2)} · ρ′ ${fmt(+o.rhop, 2)} · ε<sub>n</sub> ${fmt(+o.eExt, 2)} / ${fmt(+o.eInt, 2)}`, `α<sub>e</sub> = ${fmt(R.ae[i], 4)}`, R.n === 1 ? 'α = 1 − τ − ρ' : `NF P 78-470 éq. ${R.n === 2 ? (i ? 4 : 3) : 6 + i}`);
    });
    S.cavs.forEach((L, k) => {
      const g = R.gasProps[k];
      T(`L${k + 1} — ${esc(M.cavLabel(L))}`, `λ ${fmt(g.lam * 1000, 2)}·10⁻³ · Nu ${fmt(R.Nu[k], 2)} · h<sub>g</sub> ${fmt(R.hg[k], 2)} · h<sub>r</sub> ${fmt(R.hr[k], 2)}`, `h<sub>s</sub> = ${fmt(R.hs[k], 2)} W/(m²·K)`, 'éq. 10-15, annexe A');
    });
    T('Échanges superficiels', `h<sub>e</sub> = h<sub>ce</sub> + ε·4σT<sub>me</sub>³ ; h<sub>i</sub> = h<sub>ci</sub> + ε·4σT<sub>mi</sub>³ (h<sub>ce</sub> ${fmt(C.hce, 1)}, h<sub>ci</sub> ${fmt(C.hci, 1)})`, `${fmt(R.he, 2)} / ${fmt(R.hi, 2)} W/(m²·K)`, 'éq. 18-21');
    T('Convection dans les lames', `Nu = max(1 ; A·(Gr·Pr)<sup>n</sup>), A = ${fmt(R.An.A, 3)}, n = ${fmt(R.An.n, 2)}`, `${R.it} itérations`, '§ 8.1, convergence 0,01 K');
    return `<div class="kpis bu-kpis" style="grid-template-columns:repeat(${R.T.length + R.Tm.length},minmax(0,1fr));margin-top:14px">${kp}</div>
      ${R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}${R.info.map((x) => `<p class="note">${sub(x)}</p>`).join('')}
      <div class="sub-title">Détail du calcul — T max verre ${fmt(mx, 1)} °C</div>
      <div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Couche</th><th>Données</th><th class="num">Résultat</th><th>Référence</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <details class="fold"><summary>Hypothèses et limites</summary><div style="font-size:13px;color:var(--ink-2);padding-bottom:12px;line-height:1.6">
        NF P 78-470 (2015) § 7 à 9 : régime permanent, valeurs optiques intégrées (NF EN 410), verre isotherme dans son épaisseur, température de lame = moyenne des deux verres qui la bordent.<br>
        Gaz : NF P 78-470 annexe A (identique à la NF EN 673:2024), mélange gaz / air pondéré par les fractions volumiques (NF EN 673 éq. 10).<br>
        Éq. (5) : dénominateur (1 − ρ′₁ρ₂)(1 − ρ′₂ρ₃) − τ₂²ρ′₁ρ₃ ; la forme imprimée dans la norme est une coquille.<br>
        Domaine : doubles et triples vitrages (un composant seul : α<sub>e</sub> = α) ; pas de store ni de paroi inclinée avec protection (NF P 78-477-1).<br>
        Précision annoncée par la norme : ± 1 °C sur les cas de l’annexe C ; les valeurs intégrées peuvent s’écarter du calcul spectral de plusieurs degrés.</div></details>`;
  }

  // ======================================================================
  //  FICHE NDC
  // ======================================================================
  function page(state, project, idx, total, opts) {
    const s = upgrade(JSON.parse(JSON.stringify(state)));
    const R = TH.compute(s.comp, s.cond);
    const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    let n = 0; const H2 = (t) => `<h2><span class="n">${++n}</span>${t}</h2>`;
    const kv = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    const C = R.cond, prev = st; st = s;
    const body = R.valid ? results(R).replace(/<details[\s\S]*<\/details>/, '') : R.warnings.map((x) => `<p>${sub(x)}</p>`).join('');
    const fig = SV.svg(s.comp, { mode: R.valid ? 'temp' : 'comp', th: R });
    st = prev;
    const T = M.totals(s.comp);
    return `<section class="rp-page"><header class="rp-head"><div class="l"><b>${esc(project || 'Note de calcul')}</b>Vitrage — composition et températures (NF P 78-470 § 6 à 9)${opts && opts.ref ? ' · ' + esc(opts.ref) : ''}</div><div class="r">${!opts || opts.logo ? '<div class="logo-s">tracés</div>' : ''}${esc(s.name)} · ${date}</div></header>
      <div class="rp-title"><h1>${esc(s.name)} — ${esc(M.serialize(s.comp))}${total > 1 ? ` (${idx + 1}/${total})` : ''}</h1><p>Épaisseur totale ${fmt(T.total, 2)} mm · ${esc(C.label)}</p></div>
      ${H2('Hypothèses')}
      <div class="rp-kv">${kv('Composition', esc(M.serialize(s.comp)))}${kv('Conditions', `T<sub>ext</sub> ${fmt(C.Te, 1)} °C, T<sub>int</sub> ${fmt(C.Ti, 1)} °C, φ ${fmt(C.phi, 0)} W/m², β ${fmt(C.tilt, 0)}°`)}${kv('Échanges', `h<sub>ce</sub> ${fmt(C.hce, 1)}, h<sub>ci</sub> ${fmt(C.hci, 1)} W/(m²·K)`)}${kv('Modèle', C.conduction ? 'conduction dans le verre (hors norme)' : 'verre isotherme (§ 9)')}</div>
      <div style="margin:8pt 0">${fig}</div>
      ${H2('Résultats')}${body}
      <p style="font-size:7.4pt;color:#555;margin-top:5pt">NF P 78-470 (2015) § 6 à 9 et annexe A ; NF EN 673:2024 § 6.2 (mélanges de gaz). Valeurs optiques intégrées (NF EN 410) et émissivités normales (NF EN 12898) des composants posés ; régime permanent ; précision ± 1 °C (annexe C).</p></section>`;
  }

  // ======================================================================
  //  ÉVÉNEMENTS
  // ======================================================================
  function bind(app) {
    const ctx = { comp: () => st.comp, setComp: (c) => { st.comp = c; }, ui, render: () => { dirty = true; persist(); const y = window.scrollY; render(app); window.scrollTo(0, y); }, refresh: () => { dirty = true; persist(); refresh(); }, toast: (m) => A().toast(m) };
    const mine = (t) => t.closest && t.closest('[data-mod="buildup"]');
    const onEv = (e) => {
      const t = e.target; if (!mine(t)) return;
      if (ED.handle(e, ctx)) return;
      if (e.type === 'click') return;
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
    app.addEventListener('click', async (e) => {
      const t = e.target; if (!mine(t)) return;
      if (ED.handle(e, ctx)) return;
      const b = t.closest('[data-buact]'); if (!b) return;
      const a = b.dataset.buact, y = window.scrollY;
      if (a === 'view') { st.view = b.dataset.v; persist(); refresh(); }
      else if (a === 'svg' || a === 'png') {
        const R = TH.compute(st.comp, st.cond), sv = SV.svg(st.comp, { mode: st.view === 'temp' && R.valid ? 'temp' : 'comp', th: R });
        const nm = 'lamina-' + String(st.name || 'build-up').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
        if (a === 'svg') ED.exportSvg(sv, nm); else ED.exportPng(sv, nm);
      } else if (a === 'save' || a === 'saveas') { const ok = await A().saveItem('buildup', st, a === 'saveas'); if (ok) { dirty = false; persist(); render(app); window.scrollTo(0, y); } }
      else if (a === 'new') {
        if (dirty && !(await A().confirmBox('Nouveau build-up', 'Les modifications non enregistrées seront perdues. Continuer ?'))) return;
        st = defaultState(); ui.sel = 0; ui.err = ''; A().newItem('buildup'); dirty = false; persist(); render(app);
      } else if (a === 'report') window.LaminaReport.open([{ state: st, project: A().crumbK('buildup').p ? A().crumbK('buildup').p.name : '' }]);
    });
  }
  function load(state) { st = upgrade(state); ui.sel = 0; ui.err = ''; dirty = false; persist(); }

  const api = { init, render, bind, page, load, flush, get state() { return st; }, get dirty() { return dirty; }, summary };
  window.LaminaModules = window.LaminaModules || {};
  window.LaminaModules.buildup = { kind: 'buildup', route: 'buildup', title: 'Build-Up', short: 'composition et températures', ref: 'NF P 78-470 § 6-9', api, upgrade };
})();
