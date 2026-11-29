/* ==========================================================================
   Lamina — module « Joint de scellement » des vitrages isolants : interface, schémas, fiche NDC.
   Calcul : js/igu-seal-calc.js (NF P 78-470, FD P 78-468, NF EN 16612 annexe C, CEKAL).
   ========================================================================== */
(function () {
  'use strict';
  const S = window.LaminaSeal;
  const A = () => window.LaminaApp;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const fmtG = (x, d = 3) => (Number.isFinite(x) ? x.toLocaleString('fr-FR', { maximumFractionDigits: d }) : '—');
  const pct = (r) => (Number.isFinite(r) ? Math.round(r * 100) + ' %' : '∞');
  const sub = (s) => esc(s).replace(/_([A-Za-z0-9,.;′σ]+)/g, '<sub>$1</sub>');
  const bar = (r) => `<div class="bar"><i class="${!(r <= 1) ? 'ko' : r > 0.9 ? 'hi' : ''}" style="width:${Math.min(100, (Number.isFinite(r) ? r : 1) * 100)}%"></i></div>`;
  const INK = '#111110', ACC = '#6b8fc2', GLASS = '#e3eaf4', MUTED = '#6e6d69', RED = '#d73027', BLUE = '#4575b4';
  let st = null, dirty = false, db = null;
  const get = (p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), st);
  function set(p, v) { const ks = p.split('.'); let a = st; ks.slice(0, -1).forEach((k) => { if (a[k] == null) a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }
  const inp = (p, o = {}) => `<input type="${o.type || 'number'}" data-sc="${p}" value="${esc(get(p))}"${(o.type || 'number') === 'number' ? ' step="any"' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.style ? ` style="${o.style}"` : ''}>`;
  const sel = (p, opts, o = {}) => { const v = String(get(p)); return `<select data-sc="${p}"${o.rr ? ' data-rr="1"' : ''}>${opts.map((x) => `<option value="${esc(x[0])}"${String(x[0]) === v ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select>`; };
  const chk = (p, label, rr, tip) => `<label class="check"${tip ? ` title="${esc(tip)}"` : ''}><input type="checkbox" data-sc="${p}"${get(p) ? ' checked' : ''}${rr ? ' data-rr="1"' : ''}> ${label}</label>`;
  const field = (label, control, unit, hint, tip) => `<label class="field"${tip ? ` title="${esc(tip)}"` : ''}><span>${label}${unit ? ` <span class="u">[${unit}]</span>` : ''}${tip ? ' <span class="tip">?</span>' : ''}</span>${control}${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
  const blockHead = (n, t, p) => `<div class="block-head sc-head"><span class="num">${n}</span><h2>${t}</h2><p>${p || ''}</p></div>`;

  function defaultState() {
    return {
      v: 1, kind: 'scellement', name: 'VI 1', n: 2, glass: ['6', '44.2', '4'], lames: [16, 16], a: 800, b: 1500, hb: 10,
      tMode: 'forfait', family: 'DV1', Tg: [43, 39, 35], Tl: [44, 48], altFab: 100, altPose: 400, Tfab: 15, dpMeteo: 0,
      pose: 'A', limCustom: 1, E: 70, nu: 0.2, bombe: false, incline: false, nonRect: false,
      vec: { on: true, Wdp: 1.5, sig: 0.14, hsc: 8, Th: 15, collage: false }
    };
  }
  function upgrade(s) {
    const d = defaultState();
    (function merge(dst, src) { Object.keys(src).forEach((k) => { if (dst[k] === undefined) dst[k] = src[k]; else if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && dst[k] && typeof dst[k] === 'object') merge(dst[k], src[k]); }); })(s, d);
    return s;
  }
  const compLabel = (s) => { const n = s.n === 3 ? 3 : 2, g = s.glass.slice(0, n), l = s.lames.slice(0, n - 1); return g.map((x, i) => x + (i < l.length ? ' / ' + l[i] : '')).join(' / '); };
  function summary(stt) {
    try {
      const R = S.compute(stt);
      return { type: 'Joint de scellement', sec: `${stt.a} × ${stt.b} mm · ${compLabel(stt)}`, gov: R.valid ? `${R.gov.label} : R = ${fmt(R.gov.R, 2)} ≤ ${fmt(R.lim, 2)} N/mm` : 'Données invalides', max: R.valid ? R.max : null };
    } catch (e) { return null; }
  }

  function init(database) { db = database; st = db.draft_scellement ? upgrade(db.draft_scellement) : defaultState(); dirty = !!db.draftDirty_scellement; }
  function flush(dbx) { dbx.draft_scellement = st; dbx.draftDirty_scellement = dirty; }
  let saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => { flush(db); A().saveDb(); }, 250); }

  // ======================================================================
  //  SCHÉMAS
  // ======================================================================
  /* Coupe du vitrage isolant : verres, lames, joints ; flèches de pression et état du joint (tendu / comprimé). */
  function section(R, W = 420, H = 250) {
    const n = R.n, gl = R.e.map((e) => e * 1000), lm = R.lames.map((x) => x * 1000);
    const tot = gl.reduce((t, x) => t + x, 0) + lm.reduce((t, x) => t + x, 0), k = Math.min(9, (W - 160) / tot), x0 = (W - tot * k) / 2, top = 46, bot = H - 52;
    let s = '', x = x0, gx = [];
    for (let i = 0; i < n; i++) {
      const w = Math.max(5, gl[i] * k);
      s += `<rect x="${x}" y="${top}" width="${w}" height="${bot - top}" fill="${GLASS}" stroke="${INK}" stroke-width="1.2"/>`;
      s += `<text x="${x + w / 2}" y="${top - 8}" font-size="10.5" text-anchor="middle" fill="${MUTED}">verre ${i + 1}</text>`;
      gx.push([x, x + w]); x += w;
      if (i < n - 1) {
        const lw = lm[i] * k, cav = R.cavities[i], over = cav.dp > 0, r = R.reactions[n === 2 ? 0 : i];
        // joints de scellement haut et bas
        const col = r.R > 0 ? RED : BLUE;
        s += `<rect x="${x}" y="${top}" width="${lw}" height="12" fill="${col}" opacity=".85"/><rect x="${x}" y="${bot - 12}" width="${lw}" height="12" fill="${col}" opacity=".85"/>`;
        s += `<rect x="${x}" y="${top + 12}" width="${lw}" height="7" fill="#999"/><rect x="${x}" y="${bot - 19}" width="${lw}" height="7" fill="#999"/>`;
        // flèches de pression dans la lame
        const cy = (top + bot) / 2, cx = x + lw / 2, len = Math.min(lw / 2 - 3, 18), dir = over ? 1 : -1;
        [-1, 1].forEach((sd) => { const xa = cx + sd * (over ? 2 : len + 2), xb = cx + sd * (over ? len + 2 : 2); s += `<line x1="${xa}" y1="${cy}" x2="${xb}" y2="${cy}" stroke="${INK}" stroke-width="1.6"/><path d="M${xb} ${cy} l${-sd * 6} -4 v8 z" fill="${INK}"/>`; });
        s += `<text x="${cx}" y="${cy + 26}" font-size="10.5" text-anchor="middle" fill="${INK}">Δp = ${fmt(cav.dp / 1000, 2)} kPa</text>`;
        s += `<text x="${cx}" y="${bot + 18}" font-size="10.5" font-weight="700" text-anchor="middle" fill="${col}">${r.R > 0 ? 'joint tendu' : 'joint comprimé'}</text>`;
        void dir;
        x += lw;
      }
    }
    s += `<text x="${x0 - 8}" y="${(top + bot) / 2}" font-size="11" text-anchor="end" fill="${MUTED}">ext.</text><text x="${x + 8}" y="${(top + bot) / 2}" font-size="11" fill="${MUTED}">int.</text>`;
    s += `<text x="${W / 2}" y="${H - 8}" font-size="10" text-anchor="middle" fill="${MUTED}">coupe dilatée — rouge : joint tendu, bleu : comprimé ; gris : intercalaire</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto" font-family="Inter, sans-serif">${s}</svg>`;
  }
  /* Plan : dimensions de calcul A × B et point de réaction maximale (milieu du grand côté). */
  function plan(R, W = 300, H = 230) {
    const a = R.a * 1000, b = R.b * 1000, k = Math.min((W - 90) / Math.max(a, b), (H - 70) / Math.min(a, b));
    const L = Math.max(a, b) * k, l = Math.min(a, b) * k, x0 = (W - L) / 2, y0 = 22;
    const hb = R.hb * 1000 * k;
    let s = `<rect x="${x0}" y="${y0}" width="${L}" height="${l}" fill="${GLASS}" stroke="${INK}" stroke-width="1.4"/>`;
    s += `<rect x="${x0 + hb}" y="${y0 + hb}" width="${L - 2 * hb}" height="${l - 2 * hb}" fill="none" stroke="${MUTED}" stroke-dasharray="4 3"/>`;
    const mx = x0 + L / 2, my = y0;
    s += `<circle cx="${mx}" cy="${my}" r="6" fill="${R.gov.R > 0 ? RED : BLUE}" stroke="#fff" stroke-width="2"/><text x="${mx}" y="${my + 22}" font-size="11" font-weight="700" text-anchor="middle" fill="${INK}">R max</text>`;
    s += `<circle cx="${mx}" cy="${y0 + l}" r="4" fill="${R.gov.R > 0 ? RED : BLUE}" opacity=".6"/>`;
    s += `<text x="${x0 + L / 2}" y="${y0 + l + 20}" font-size="11" text-anchor="middle" fill="${INK}">${fmtG(Math.max(a, b), 0)} mm</text>`;
    s += `<text x="${x0 - 10}" y="${y0 + l / 2}" font-size="11" text-anchor="middle" fill="${INK}" transform="rotate(-90 ${x0 - 10} ${y0 + l / 2})">${fmtG(Math.min(a, b), 0)} mm</text>`;
    s += `<text x="${W / 2}" y="${H - 8}" font-size="10" text-anchor="middle" fill="${MUTED}">tireté : dimensions de calcul A × B (h_b = ${fmtG(R.hb * 1000, 0)} mm)</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto" font-family="Inter, sans-serif">${s}</svg>`;
  }

  // ======================================================================
  //  PAGE
  // ======================================================================
  function render(app) {
    const { p } = A().crumbK('scellement');
    const n = st.n === 3 ? 3 : 2, fams = Object.entries(S.FAMILIES).filter(([, f]) => f.n === n);
    if (!S.FAMILIES[st.family] || S.FAMILIES[st.family].n !== n) st.family = fams[0][0];
    const comp = [];
    for (let i = 0; i < n; i++) {
      comp.push(`<tr><td class="rowh">Verre ${i + 1}${i === 0 ? ' <small>(ext.)</small>' : i === n - 1 ? ' <small>(int.)</small>' : ''}</td><td><input type="text" data-sc="glass.${i}" value="${esc(st.glass[i])}" style="text-align:left;min-width:90px" title="Monolithique : 6 ; feuilleté : 44.2, 66.2, 444, 10+10"></td><td class="ro" id="scEq${i}"></td></tr>`);
      if (i < n - 1) comp.push(`<tr><td class="rowh">Lame ${i + 1}</td><td><input type="number" step="any" data-sc="lames.${i}" value="${esc(st.lames[i])}"></td><td class="ro"><small class="muted">mm</small></td></tr>`);
    }
    const tm = st.tMode;
    const tFields = tm === 'forfait'
      ? `${field('Famille (FD P 78-468)', sel('family', fams.map(([k, f]) => [k, f.label]), { rr: true }), '', `lame : ${S.FAMILIES[st.family].T.map((t) => t + ' °C').join(' / ')} · ΔH ≤ ± ${S.FAMILIES[st.family].dH} m`, 'Températures forfaitaires d’été, FD P 78-468 tableaux 12 et 13')}`
      : tm === 'verres'
        ? Array.from({ length: n }, (_, i) => field(`T verre ${i + 1}`, inp(`Tg.${i}`), '°C', '', 'Température du verre, par exemple issue de Vitrage Décision ; T de lame = moyenne des verres qui la bordent')).join('')
        : Array.from({ length: n - 1 }, (_, i) => field(`T lame ${i + 1}`, inp(`Tl.${i}`), '°C', '', 'Température moyenne du gaz de la lame')).join('');
    const vecShown = st.pose === 'C';
    app.innerHTML = `<div class="page">
      <div class="actionbar">
        <div class="grow"><span class="crumb">${p ? `Projet <b>${esc(p.name)}</b> ›` : 'Hors projet ›'} <b id="scCrumb">${esc(st.name || 'Sans nom')}</b></span><span class="dirty" id="scDirty">${dirty ? 'modifié · non enregistré' : ''}</span></div>
        <span id="scVerdict"></span>
        <div class="btn-group"><button class="btn" data-scact="new">Nouveau</button><button class="btn" data-scact="save">Enregistrer</button><button class="btn" data-scact="saveas">Enregistrer sous…</button></div>
        <button class="btn primary" data-scact="report">Fiche NDC ↗</button>
      </div>
      <div class="sc-layout"><div class="sc-in">
        ${blockHead('01', 'Composition', 'Verres de l’extérieur vers l’intérieur ; feuilleté pris avec ω = 0 (e<sub>eq</sub> = (Σe<sub>i</sub>³)<sup>1/3</sup>).')}
        <div class="fields">${field('Repère', inp('name', { type: 'text', ph: 'ex. VI façade sud' }))}</div>
        <div style="margin:12px 0">${['2', '3'].map((v) => `<button type="button" class="chip${String(n) === v ? ' on' : ''}" data-scact="n" data-v="${v}">${v === '2' ? 'Double vitrage' : 'Triple vitrage'}</button>`).join('')}</div>
        <div class="tbl-wrap"><table class="grid"><thead><tr><th class="rowh">Composant</th><th>Saisie</th><th>e<sub>eq</sub> [mm]</th></tr></thead><tbody>${comp.join('')}</tbody></table></div>
        <div class="fields" style="margin-top:12px">${field('Côté a', inp('a'), 'mm', '', 'Dimension hors tout du vitrage')}${field('Côté b', inp('b'), 'mm', '', 'Dimension hors tout du vitrage')}${field('h<sub>b</sub>', inp('hb'), 'mm', 'A = a − 2h<sub>b</sub>', 'Hauteur du joint retranchée de chaque côté : 10 mm par défaut (NF P 78-470)')}</div>
        ${blockHead('02', 'Conditions', 'Températures, altitudes de fabrication et de pose, type de pose (seuil de réaction).')}
        <div class="fields wide">${field('Températures', sel('tMode', [['forfait', '1 · Forfaitaires FD P 78-468 (été)'], ['verres', '2 · Températures des verres saisies'], ['lame', '3 · Température de lame saisie']], { rr: true }), '', '', 'Mode 1 : tableaux 12-13 du FD P 78-468 ; modes 2-3 : températures issues d’un calcul thermique (NF P 78-470 / 78-477-1)')}</div>
        <div class="fields" style="margin-top:12px">${tFields}</div>
        <div class="fields" style="margin-top:12px">${field('Altitude de fabrication', inp('altFab'), 'm', '', 'Défaut 100 m')}${field('Altitude de pose', inp('altPose'), 'm', '', 'Défaut 400 m ; ou altitude de transit si plus défavorable')}${field('T de fabrication', inp('Tfab'), '°C', '', 'Défaut 15 °C (fabrication en hiver, vérification en été)')}</div>
        <div class="fields wide" style="margin-top:12px">${field('Type de pose', sel('pose', Object.entries(S.POSES).map(([k, x]) => [k, x.lim ? `${x.label} — ${fmt(x.lim, 2)} N/mm` : x.label]), { rr: true }), '', '', 'Seuil de réaction : 1,12 N/mm (FD P 78-468 B.3.2) ; 0,95 N/mm pour les VI de type B et C (CEKAL)')}${st.pose === 'custom' ? field('Seuil', inp('limCustom'), 'N/mm') : ''}</div>
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px">${chk('bombe', 'Vitrage bombé', false, 'Hors NF P 78-470')}${chk('incline', 'Paroi inclinée ou store', false, 'Thermique selon NF P 78-477-1')}${chk('nonRect', 'Forme non rectangulaire', false, 'Rectangle équivalent, NF P 78-470 § 5.4')}</div>
        <details class="fold" style="margin-top:12px"><summary>Paramètres avancés</summary><div class="fields" style="padding-bottom:12px">${field('Module E', inp('E'), 'GPa', '', '70 GPa (NF P 78-470, CEKAL)')}${field('Coefficient ν', inp('nu'), '', '', '0,20 (NF P 78-470, CEKAL) ; les autres onglets de Lamina utilisent 0,23 (FD P 78-468)')}${field('Δp météo', inp('dpMeteo'), 'kPa', '', 'Variation de pression barométrique au lieu de pose ; 0 par défaut')}</div></details>
        ${vecShown ? `${blockHead('03', 'VEC — hauteur de mastic', 'Double vitrage en VEC : FD P 78-468 annexe C, partage des charges NF EN 16612 tableau C.1, combinaison BV8 (vent en dépression).')}
        <div style="margin-bottom:10px">${chk('vec.on', 'Vérifier la hauteur de mastic de scellement', true)}</div>
        ${st.vec.on ? `<div class="fields">${field('W<sub>dp</sub> (dépression ELS)', inp('vec.Wdp'), 'kPa', '', 'Pression de vent en dépression sur la paroi (valeur de service, pondérée par 1,5 dans BV8)')}${field('σ<sub>des</sub>', inp('vec.sig'), 'MPa', '', 'Contrainte admissible en traction du mastic : 0,14 MPa par défaut')}${field('h<sub>sc</sub> prévu', inp('vec.hsc'), 'mm', '', 'Hauteur de mastic prévue')}${field('T lame hiver', inp('vec.Th'), '°C', '', '15 °C par défaut (note 2 du FD P 78-468 B.3.2)')}</div>
          <div style="margin-top:10px">${chk('vec.collage', 'Collage structurel sur le verre extérieur', false, 'NF EN 13022-1 : seul le minimum de 6 mm s’applique')}</div>` : ''}` : ''}
      </div>
      <div class="sc-out" id="scOut"></div></div>
    </div>`;
    refresh();
  }

  function refresh() {
    const R = S.compute(st);
    const cn = $('#scCrumb'); if (cn) cn.textContent = st.name || 'Sans nom';
    const dd = $('#scDirty'); if (dd) dd.textContent = dirty ? 'modifié · non enregistré' : '';
    for (let i = 0; i < 3; i++) { const e = $('#scEq' + i); if (e) { const g = S.parseGlass(st.glass[i]); e.innerHTML = g ? `${fmt(g.eq, 2)}${g.lam ? ` <small class="muted">(${g.plies.join(' + ')})</small>` : ''}` : '<span style="color:var(--c-red)">?</span>'; } }
    const v = $('#scVerdict'), out = $('#scOut');
    if (!R.valid) { if (v) v.innerHTML = '<span class="verdict ko">— <small>données invalides</small></span>'; if (out) out.innerHTML = R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join(''); return; }
    if (v) v.innerHTML = `<span class="verdict ${R.max <= 1 ? 'ok' : 'ko'}">${pct(R.max)} <small>${R.max <= 1 ? 'conforme' : 'non conforme'}</small></span>`;
    if (out) out.innerHTML = results(R);
  }

  function results(R) {
    const kpis = R.reactions.map((x) => `<div class="kpi ${x.ratio > 1 ? 'bad' : x === R.gov ? 'hero' : ''}"><b>${esc(x.label)}</b><span>${fmt(x.R, 2)} <small style="font-size:14px">N/mm</small></span><small>${x.compressed ? 'comprimé — non critique' : `seuil ${fmt(R.lim, 2)} N/mm · taux ${pct(x.ratio)}`}</small></div>`).join('');
    const badge = `<span class="pill ${R.max <= 1 ? 'ok' : 'ko'}" style="font-size:13px;padding:3px 10px">${R.max <= 1 ? 'OK' : 'NON'}</span>`;
    const rows = [];
    const T = (step, f, val, ref) => rows.push(`<tr><td>${step}</td><td class="f">${f}</td><td class="num"><b>${val}</b></td><td class="f">${ref}</td></tr>`);
    T('Pression atmosphérique de fabrication P<sub>fab</sub>', '101 325·(1 − 0,0065·H/288,15)<sup>5,255</sup>', fmt(R.Pfab / 1000, 2) + ' kPa', 'NF P 78-470 éq. 1-2');
    T('Pression au lieu de pose P<sub>pose</sub>', `même formule, H = ${fmtG(R.altPose, 0)} m`, fmt(R.Ppose / 1000, 2) + ' kPa', 'NF P 78-470 éq. 1-2');
    T('Dimensions de calcul A × B', 'a − 2h<sub>b</sub>, b − 2h<sub>b</sub> ; A ≤ B', `${fmtG(R.k.A * 1000, 0)} × ${fmtG(R.k.B * 1000, 0)} mm`, 'NF P 78-470');
    T('Épaisseurs équivalentes e<sub>i</sub>', '(Σe³)<sup>1/3</sup> (ω = 0)', R.e.map((x) => fmt(x * 1000, 2)).join(' / ') + ' mm', 'NF P 78-470 ann. B ; FD P 78-468 tab. 32');
    T('Rigidités R<sub>i</sub>', 'E·e³/12(1 − ν²)', R.Ri.map((x) => fmtG(x, 1)).join(' / ') + ' N·m', 'NF P 78-470');
    T('Coefficients de plaque α / γ / δ', `séries de Timoshenko, B/A = ${fmt(R.k.B / R.k.A, 2)}`, `${fmt(R.k.alpha, 5)} / ${fmt(R.k.gamma, 5)} / ${fmt(R.k.delta, 3)}`, 'NF P 78-470 éq. 30, 33, 68');
    R.cavities.forEach((c, i) => {
      const L = R.n === 3 ? ` (lame ${i + 1})` : '';
      T(`Température de lame T<sub>a</sub>${L}`, R.mode === 'forfait' ? `forfait ${esc(R.fam.label.split(' —')[0])}` : R.mode === 'verres' ? 'moyenne des verres' : 'saisie', fmt(R.Ta[i], 1) + ' °C', R.mode === 'forfait' ? 'FD P 78-468 tab. 12-13' : 'saisie');
      T(`Pression isochore p<sub>0</sub>${L}`, 'P<sub>fab</sub>·T<sub>a</sub>/T<sub>fab</sub> − P<sub>pose</sub>', fmt(c.p0 / 1000, 2) + ' kPa', 'NF EN 16612 ann. C');
      T(`Surpression résiduelle Δp${L}`, R.n === 3 ? 'P<sub>lame</sub> − P<sub>pose</sub> (Newton 2 × 2)' : 'P<sub>a</sub> − P<sub>pose</sub>, P<sub>a</sub> racine positive de K<sub>A</sub>P² + K<sub>B</sub>P + K<sub>C</sub>', fmt(c.dp / 1000, 3) + ' kPa', R.n === 3 ? 'NF P 78-470 § 10.2' : 'NF P 78-470 éq. 37-43');
      T(`Rapport φ = Δp/p<sub>0</sub>${L}`, '', fmt(c.phi, 3), '');
    });
    T('Flèches des verres f<sub>i</sub>', 'α·12(1 − ν²)·Δp<sub>i</sub>·A⁴/(E·e<sub>i</sub>³)', R.defl.map((x) => fmt(x * 1000, 2)).join(' / ') + ' mm', 'NF P 78-470');
    R.reactions.forEach((x) => T(`Réaction ${esc(x.label.toLowerCase())}`, 'δ·A·max(Δp)', fmt(x.R, 3) + ' N/mm', 'NF P 78-470 éq. 69-71'));
    const V = R.vec;
    const vec = V ? (V.ok === false ? `<p class="note warn">${V.msgs.map(sub).join(' ')}</p>` : `<div class="sub-title">VEC — hauteur de mastic</div>
      <div class="tbl-wrap"><table class="tbl compact"><tbody>
        <tr><td>Partage φ</td><td class="f">1/(1 + (P<sub>pose</sub>/(A·B·s))·γA⁶(1/R<sub>1</sub> + 1/R<sub>2</sub>))</td><td class="num"><b>${fmt(V.phi, 3)}</b></td></tr>
        <tr><td>δ<sub>1</sub> / δ<sub>2</sub></td><td class="f">e<sub>1</sub>³/(e<sub>1</sub>³ + e<sub>2</sub>³)</td><td class="num"><b>${fmt(V.d1, 3)} / ${fmt(V.d2, 3)}</b></td></tr>
        <tr><td>p<sub>0,hiver</sub></td><td class="f">0,012·ΔH + 0,34·(T<sub>hiver</sub> − T<sub>fab</sub>)</td><td class="num"><b>${fmt(V.p0h / 1000, 2)} kPa</b></td></tr>
        <tr><td>F<sub>d;e</sub> (BV8)</td><td class="f">(δ<sub>1</sub> + φδ<sub>2</sub>)·1,5·|W<sub>dp</sub>|${V.isoUsed > 0 ? ' + φ·p<sub>0,hiver</sub>' : ''}</td><td class="num"><b>${fmt(V.Fd, 0)} Pa</b></td></tr>
        <tr><td>h<sub>sc,requis</sub></td><td class="f">${st.vec.collage ? 'collage sur verre extérieur : minimum' : `max(6 mm ; a·F<sub>d;e</sub>/(2000·σ<sub>des</sub>)) = max(6 ; ${fmt(V.hCalc, 2)})`}</td><td class="num"><b>${fmt(V.hReq, 2)} mm</b></td></tr>
        ${Number.isFinite(V.hsc) ? `<tr class="gov"><td>h<sub>sc</sub> prévu</td><td class="f">${fmt(V.hsc, 1)} mm ≥ ${fmt(V.hReq, 2)} mm</td><td class="num"><span class="pill ${V.pass ? 'ok' : 'ko'}">${V.pass ? 'OK' : 'NON'}</span></td></tr>` : ''}
      </tbody></table></div>
      <p class="cap">Convention : F<sub>d;e</sub> > 0 tire le verre extérieur vers l’extérieur (dépression du vent, surpression de la lame) et tend le mastic. La pression isochore d’hiver n’est cumulée que si elle aggrave cette traction.${V.msgs.length ? ' ' + V.msgs.map(sub).join(' ') : ''}</p>`) : '';
    return `<div class="sc-kpis"><div class="kpis" style="grid-template-columns:repeat(${R.reactions.length + 1},minmax(0,1fr))">${kpis}<div class="kpi"><b>Seuil</b><span>${fmt(R.lim, 2)}</span><small>${esc(R.pose.ref)} ${badge}</small></div></div>
        <div style="margin:8px 0 2px">${bar(R.max)}</div></div>
      ${R.warnings.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}${R.info.map((x) => `<p class="note">${sub(x)}</p>`).join('')}
      <div class="sc-figs"><div>${section(R)}</div><div>${plan(R)}</div></div>
      <div class="sub-title">Étapes de calcul</div>
      <div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Étape</th><th>Formule</th><th class="num">Valeur</th><th>Référence</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      ${vec}
      <details class="fold"><summary>Comprendre</summary><div style="font-size:13px;color:var(--ink-2);padding-bottom:12px;line-height:1.6">
        Le gaz d’un vitrage isolant est enfermé à la pression et à la température de fabrication. Au lieu de pose, sa température (soleil) et la pression extérieure (altitude) ne sont plus les mêmes : la lame se met en surpression ou en dépression (pression isochore p<sub>0</sub>).<br>
        Les verres fléchissent et augmentent ou réduisent le volume de la lame, ce qui libère une partie de p<sub>0</sub> : il reste une pression résiduelle Δp = φ·p<sub>0</sub>, d’autant plus faible que les verres sont souples et le vitrage grand.<br>
        Cette pression résiduelle tire sur le joint de scellement le long des bords ; la réaction est maximale au milieu du grand côté : R = δ·A·Δp.<br>
        Les petits vitrages, raides, sont les plus sollicités : ils ne « respirent » presque pas.<br>
        Le FD P 78-468 renvoie à la NF P 78-470 pour ce calcul et limite R à 1,12 N/mm (annexe B.3.2) ; CEKAL retient 0,95 N/mm pour les VI de type B et C.<br>
        Hypothèses : élasticité linéaire, joint infiniment raide, verres plats ; pas de bilan thermique intégré (températures forfaitaires ou saisies).</div></details>`;
  }

  // ======================================================================
  //  FICHE NDC
  // ======================================================================
  function page(state, project, idx, total, opts) {
    const s = upgrade(JSON.parse(JSON.stringify(state)));
    const R = S.compute(s);
    if (!R.valid) return `<section class="rp-page"><p>${esc(s.name)} : données invalides.</p></section>`;
    const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    let n = 0; const H2 = (t) => `<h2><span class="n">${++n}</span>${t}</h2>`;
    const kv = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
    const html = results(R).replace(/<details[\s\S]*<\/details>/, '');
    return `<section class="rp-page"><header class="rp-head"><div class="l"><b>${esc(project || 'Note de calcul')}</b>Vitrage isolant — effort dans le joint de scellement (NF P 78-470, FD P 78-468)${opts && opts.ref ? ' · ' + esc(opts.ref) : ''}</div><div class="r">${!opts || opts.logo ? '<div class="logo-s">tracés</div>' : ''}${esc(s.name)} · ${date}</div></header>
      <div class="rp-title"><h1>${esc(s.name)} — ${s.a} × ${s.b} mm${total > 1 ? ` (${idx + 1}/${total})` : ''}</h1><p>${R.n === 3 ? 'Triple' : 'Double'} vitrage ${esc(compLabel(s))} · ${esc(R.pose.label)}</p></div>
      ${H2('Hypothèses')}
      <div class="rp-kv">${kv('Composition', esc(compLabel(s)) + ' mm')}${kv('Dimensions', `${s.a} × ${s.b} mm, h<sub>b</sub> = ${s.hb} mm`)}${kv('Températures', R.mode === 'forfait' ? `forfait ${esc(R.fam.label)}` : R.mode === 'verres' ? 'températures des verres saisies' : 'température de lame saisie')}${kv('Altitudes', `fabrication ${R.altFab} m, pose ${R.altPose} m ; T<sub>fab</sub> = ${fmtG(R.Tfab, 1)} °C`)}${kv('Verre', `E = ${fmtG(R.E / 1e9, 1)} GPa, ν = ${fmtG(R.nu, 2)}`)}${kv('Seuil', `${fmt(R.lim, 2)} N/mm (${esc(R.pose.ref)})`)}</div>
      ${H2('Résultats')}${html}
      <div class="rp-concl"><span>Conclusion — joint de scellement</span><b class="${R.max <= 1 ? 'rp-ok' : 'rp-ko'}">${R.max <= 1 ? 'Conforme' : 'Non conforme'} — R max ${fmt(R.gov.R, 2)} N/mm, taux ${pct(R.max)}</b></div>
      <p style="font-size:7.4pt;color:#555;margin-top:5pt">NF P 78-470 (2015) : pression de lame (gaz parfait, plaque appuyée sur 4 côtés), R = δ·A·Δp ; FD P 78-468 (2023) annexes B.3 et C ; NF EN 16612 annexe C ; CEKAL Pvi 013js01/02. Élasticité linéaire, joint infiniment raide, verres plats, températures forfaitaires ou saisies.</p></section>`;
  }

  // ======================================================================
  //  ÉVÉNEMENTS
  // ======================================================================
  function bind(app) {
    const onEdit = (e) => {
      const t = e.target; if (!t.dataset || !t.dataset.sc || t.closest('.modal')) return;
      if (e.type === 'input' && (t.tagName === 'SELECT' || t.type === 'checkbox')) return;
      set(t.dataset.sc, t.type === 'checkbox' ? t.checked : t.value);
      dirty = true; persist();
      if (t.dataset.rr && e.type === 'change') { const y = window.scrollY; render(app); window.scrollTo(0, y); return; }
      refresh();
    };
    app.addEventListener('input', onEdit);
    app.addEventListener('change', onEdit);
    app.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-scact]'); if (!b) return;
      const a = b.dataset.scact, y = window.scrollY;
      if (a === 'n') { st.n = +b.dataset.v; dirty = true; persist(); render(app); window.scrollTo(0, y); }
      else if (a === 'save' || a === 'saveas') { const ok = await A().saveItem('scellement', st, a === 'saveas'); if (ok) { dirty = false; persist(); render(app); window.scrollTo(0, y); } }
      else if (a === 'new') {
        if (dirty && !(await A().confirmBox('Nouveau vitrage isolant', 'Les modifications non enregistrées seront perdues. Continuer ?'))) return;
        st = defaultState(); A().newItem('scellement'); dirty = false; persist(); render(app);
      } else if (a === 'report') window.LaminaReport.open([{ state: st, project: A().crumbK('scellement').p ? A().crumbK('scellement').p.name : '' }]);
    });
  }
  function load(state) { st = upgrade(state); dirty = false; persist(); }

  const api = { init, render, bind, page, load, flush, get state() { return st; }, get dirty() { return dirty; }, summary };
  window.LaminaModules = window.LaminaModules || {};
  window.LaminaModules.scellement = { kind: 'scellement', route: 'scellement', title: 'Joint de scellement', short: 'vitrage isolant', ref: 'NF P 78-470 · FD P 78-468', api, upgrade };
})();
