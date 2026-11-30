/* ==========================================================================
   Lamina — coupe à l'échelle d'une composition (Build-Up) : fonction pure qui renvoie une chaîne SVG.
   Modes : 'comp' (couches, faces, couches minces, gaz) et 'temp' (échelle de couleurs continue,
   profil de température, T_m des lames, légende et bandeau des conditions).
   Chaque couche porte data-idx (rang dans comp.layers) pour la sélection croisée avec le tableau.
   ========================================================================== */
(function (root) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./glazing-model.js') : root.LaminaComp;
  const INK = '#111110', MUTED = '#6e6d69', GLASS = '#dbe6f3', GLASS_S = '#5b7fae', INTER = '#3d4650', GAP = '#fbf1c7';
  const SEAL = '#7d7c78', SPACER = '#b8b7b2', COAT = '#d9822b', ACC = '#6b8fc2';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fr = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '—');
  const fmm = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  // Échelle bleu (froid) → rouge (chaud), RdYlBu inversée
  const STOPS = ['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#ffffbf', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026'];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  function color(u) {
    const x = Math.min(1, Math.max(0, u)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
    const a = hex(STOPS[i]), b = hex(STOPS[i + 1]);
    return '#' + a.map((v, k) => Math.round(v + f * (b[k] - v)).toString(16).padStart(2, '0')).join('');
  }

  /* o : { sel, mode: 'comp' | 'temp', th (résultat LaminaThermal.compute), W } */
  function svg(comp, o = {}) {
    const W = o.W || 720, mode = o.mode === 'temp' && o.th && o.th.valid ? 'temp' : 'comp', th = o.th;
    const items = (comp.layers || []).map((L, idx) => ({ L, idx })).filter((x) => !x.L.off);
    if (!items.length) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 80" width="100%"><text x="${W / 2}" y="44" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" fill="${MUTED}">Aucune couche active</text></svg>`;
    // segments réels [mm] et largeurs minimales lisibles [px]
    const segs = [];
    items.forEach(({ L, idx }) => {
      if (L.t === 'cav') segs.push({ idx, k: 'cav', e: +L.s || 0, min: 8, L });
      else L.plies.forEach((p, j) => { if (j) segs.push({ idx, k: 'int', e: +L.inter.e || 0, min: 3, L }); segs.push({ idx, k: 'ply', e: p, min: 3, L }); });
    });
    const tot = segs.reduce((t, s) => t + s.e, 0) || 1, mL = 96, mR = 96, Wa = W - mL - mR;
    const k0 = Wa / tot, extra = segs.reduce((t, s) => t + Math.max(0, s.min - s.e * k0), 0);
    const k = Math.min(14, Math.max(0.2, (Wa - extra) / tot));
    segs.forEach((s) => { s.w = Math.max(s.min, s.e * k); });
    const Wd = segs.reduce((t, s) => t + s.w, 0);
    let x = (W - Wd) / 2;
    segs.forEach((s) => { s.x = x; x += s.w; });
    const x0 = segs[0].x, x1 = x;
    const top = 70, sectH = mode === 'temp' ? 230 : 200, bot = top + sectH;
    // étendue de chaque couche
    const span = {};
    segs.forEach((s) => { const sp = span[s.idx] || (span[s.idx] = { a: s.x, b: s.x + s.w, L: s.L }); sp.a = Math.min(sp.a, s.x); sp.b = Math.max(sp.b, s.x + s.w); });
    const lab = M.labels(comp);
    // températures
    let lo = 0, hi = 1, yT = null, colT = null, ci = -1;
    const compIdx = {}; items.filter(({ L }) => L.t !== 'cav').forEach(({ idx }, i) => { compIdx[idx] = i; });
    const cavIdx = {}; items.filter(({ L }) => L.t === 'cav').forEach(({ idx }, i) => { cavIdx[idx] = i; });
    if (mode === 'temp') {
      const all = [th.cond.Te, th.cond.Ti].concat(...th.faces);
      lo = Math.floor(Math.min(...all) - 1); hi = Math.ceil(Math.max(...all) + 1);
      yT = (t) => bot - 24 - (t - lo) / (hi - lo) * (sectH - 78);
      colT = (t) => color((t - lo) / (hi - lo));
    }
    let defs = '', body = '', over = '';
    // couches
    segs.forEach((s) => {
      if (s.k === 'ply') {
        let fill = GLASS;
        if (mode === 'temp') {
          const f = th.faces[compIdx[s.idx]];
          if (Math.abs(f[0] - f[1]) > 0.05) {
            const id = 'gg' + s.idx;
            if (!defs.includes(`id="${id}"`)) { const sp = span[s.idx]; defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${sp.a}" x2="${sp.b}" y1="0" y2="0"><stop offset="0" stop-color="${colT(f[0])}"/><stop offset="1" stop-color="${colT(f[1])}"/></linearGradient>`; }
            fill = `url(#${id})`;
          } else fill = colT((f[0] + f[1]) / 2);
        }
        body += `<rect x="${s.x}" y="${top}" width="${s.w}" height="${sectH}" fill="${fill}" stroke="${mode === 'temp' ? INK : GLASS_S}" stroke-width="0.9"/>`;
      } else if (s.k === 'int') {
        body += `<rect x="${s.x}" y="${top}" width="${s.w}" height="${sectH}" fill="${INTER}"/>`;
      } else {
        let fill = GAP;
        const vi = cavIdx[s.idx];
        if (mode === 'temp') {
          const a = th.faces[vi][1], b = th.faces[vi + 1][0], id = 'gc' + s.idx;
          defs += `<linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="${colT(a)}"/><stop offset="1" stop-color="${colT(b)}"/></linearGradient>`;
          fill = `url(#${id})`;
        }
        body += `<rect x="${s.x}" y="${top}" width="${s.w}" height="${sectH}" fill="${fill}"${mode === 'temp' ? ' opacity=".75"' : ''}/>`;
        // scellement et intercalaire de bord, en haut et en bas
        body += `<rect x="${s.x}" y="${top}" width="${s.w}" height="8" fill="${SEAL}"/><rect x="${s.x}" y="${top + 8}" width="${s.w}" height="9" fill="${SPACER}"/>`;
        body += `<rect x="${s.x}" y="${bot - 8}" width="${s.w}" height="8" fill="${SEAL}"/><rect x="${s.x}" y="${bot - 17}" width="${s.w}" height="9" fill="${SPACER}"/>`;
        const g = s.L.gas || { g: 'air', f: 1 }, gl = g.g === 'air' ? 'air' : `${M.GASES[g.g].label} ${Math.round(g.f * 100)} %`;
        const cx = s.x + s.w / 2, cy = top + sectH / 2;
        if (s.w >= 46) {
          body += `<text x="${cx}" y="${cy - 6}" font-size="11" text-anchor="middle" fill="${INK}">${esc(gl)}</text>`;
          if (mode === 'temp') body += `<text x="${cx}" y="${cy + 26}" font-size="10.5" text-anchor="middle" fill="${INK}">T<tspan font-size="8" dy="2">m</tspan><tspan dy="-2"> lame</tspan></text><text x="${cx}" y="${cy + 40}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${INK}">${fr(th.Tm[vi])} °C</text>`;
        } else body += `<text x="${cx}" y="${cy}" font-size="10" text-anchor="middle" fill="${INK}" transform="rotate(-90 ${cx} ${cy})">${esc(gl)}${mode === 'temp' ? ` · T_m ${fr(th.Tm[vi])} °C` : ''}</text>`;
      }
    });
    // couches minces, numéros de couches et de faces, cotes
    items.forEach(({ L, idx }) => {
      const sp = span[idx], lb = lab[idx];
      body += `<rect x="${sp.a}" y="${top}" width="${sp.b - sp.a}" height="${sectH}" fill="transparent" data-idx="${idx}" style="cursor:pointer"><title>${esc(lb.tag)}</title></rect>`;
      if (o.sel === idx) over += `<rect x="${sp.a - 2.5}" y="${top - 3}" width="${sp.b - sp.a + 5}" height="${sectH + 6}" fill="none" stroke="${ACC}" stroke-width="2.5" pointer-events="none"/>`;
      const cx = (sp.a + sp.b) / 2;
      body += `<text x="${cx}" y="${top - 36}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${INK}">${esc(lb.tag)}</text>`;
      body += `<text x="${cx}" y="${bot + 16}" font-size="10.5" text-anchor="middle" fill="${MUTED}">${L.t === 'cav' ? fmm(L.s) : esc(M.designation(L))}</text>`;
      if (L.t !== 'cav') {
        [['ext', sp.a, lb.fExt], ['int', sp.b, lb.fInt]].forEach(([sd, fx, fn]) => {
          const c = (L.coat || []).includes(sd);
          body += `<text x="${fx + (sd === 'ext' ? -3 : 3)}" y="${top - 16}" font-size="${c ? 11 : 9.5}" font-weight="${c ? 800 : 400}" text-anchor="${sd === 'ext' ? 'end' : 'start'}" fill="${c ? COAT : MUTED}">${c ? '#' : ''}${fn}</text>`;
          if (c) over += `<line x1="${fx}" y1="${top}" x2="${fx}" y2="${bot}" stroke="${COAT}" stroke-width="3" pointer-events="none"/>`;
        });
        if (L.t === 'lam') body += `<text x="${cx}" y="${bot + 29}" font-size="9" text-anchor="middle" fill="${MUTED}">${esc((M.INTER[L.inter.mat] || M.INTER.PVB).label)} ${fmm(L.inter.e)}</text>`;
      }
    });
    const T = M.totals(comp);
    let foot = '', yb = bot + 50;
    foot += `<line x1="${x0}" y1="${yb}" x2="${x1}" y2="${yb}" stroke="${INK}" stroke-width="1"/><path d="M${x1} ${yb} l-8 -4 v8 z" fill="${INK}"/>`;
    foot += `<text x="${x0 - 8}" y="${yb + 4}" font-size="11" text-anchor="end" fill="${MUTED}">extérieur</text><text x="${x1 + 8}" y="${yb + 4}" font-size="11" fill="${MUTED}">intérieur</text>`;
    foot += `<text x="${(x0 + x1) / 2}" y="${yb + 18}" font-size="11.5" font-weight="600" text-anchor="middle" fill="${INK}">épaisseur totale ${fmm(T.total)} mm</text>`;
    let H = yb + 30;
    if (mode === 'temp') {
      // profil de température : T_ext → faces → T_int
      const C = th.cond, pts = [[x0 - 62, yT(C.Te)]];
      items.filter(({ L }) => L.t !== 'cav').forEach(({ idx }, i) => { const sp = span[idx], f = th.faces[i]; pts.push([sp.a, yT(f[0])], [sp.b, yT(f[1])]); });
      pts.push([x1 + 62, yT(C.Ti)]);
      over += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-dasharray="5 4" pointer-events="none"/>`;
      over += pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3" fill="${INK}" pointer-events="none"/>`).join('');
      const tag = (xx, yy, t, anchor = 'middle') => `<text x="${xx}" y="${yy}" font-size="11.5" font-weight="700" text-anchor="${anchor}" fill="${INK}" stroke="#fff" stroke-width="3" paint-order="stroke" pointer-events="none">${fr(t)} °C</text>`;
      over += tag(x0 - 62, yT(C.Te) - 9, C.Te) + `<text x="${x0 - 62}" y="${yT(C.Te) + 18}" font-size="10" text-anchor="middle" fill="${MUTED}">T ext.</text>`;
      over += tag(x1 + 62, yT(C.Ti) - 9, C.Ti) + `<text x="${x1 + 62}" y="${yT(C.Ti) + 18}" font-size="10" text-anchor="middle" fill="${MUTED}">T int.</text>`;
      items.filter(({ L }) => L.t !== 'cav').forEach(({ idx }, i) => {
        const sp = span[idx], f = th.faces[i];
        if (C.conduction) { over += tag(sp.a - 2, Math.min(yT(f[0]), yT(f[1])) - 22, f[0], 'end') + tag(sp.b + 2, Math.min(yT(f[0]), yT(f[1])) - 9, f[1], 'start'); }
        else over += tag((sp.a + sp.b) / 2, yT(th.T[i]) - 10, th.T[i]);
      });
      // légende graduée
      const lx = W / 2 - 150, ly = H + 4;
      defs += `<linearGradient id="leg" x1="0" x2="1" y1="0" y2="0">${STOPS.map((c, i) => `<stop offset="${i / (STOPS.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
      foot += `<rect x="${lx}" y="${ly}" width="300" height="10" fill="url(#leg)" stroke="${INK}" stroke-width="0.6"/>`;
      const step = hi - lo > 40 ? 10 : 5;
      for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) { const xx = lx + (t - lo) / (hi - lo) * 300; foot += `<line x1="${xx}" y1="${ly + 10}" x2="${xx}" y2="${ly + 14}" stroke="${INK}" stroke-width="0.8"/><text x="${xx}" y="${ly + 25}" font-size="9.5" text-anchor="middle" fill="${INK}">${t}</text>`; }
      foot += `<text x="${lx + 308}" y="${ly + 9}" font-size="10" fill="${MUTED}">°C</text>`;
      // bandeau des conditions
      const tilt = C.tilt >= 90 ? 'vertical' : `incliné ${fr(C.tilt, 0)}°`;
      foot += `<text x="${W / 2}" y="${ly + 46}" font-size="11" text-anchor="middle" fill="${INK}">T ext. ${fr(C.Te)} °C · T int. ${fr(C.Ti)} °C · φ ${fr(C.phi, 0)} W/m² · ${tilt} · h<tspan font-size="8" dy="2">ce</tspan><tspan dy="-2"> ${fr(C.hce)} · h</tspan><tspan font-size="8" dy="2">ci</tspan><tspan dy="-2"> ${fr(C.hci)} W/(m²·K)</tspan> — ${esc(C.ref)}${C.conduction ? ' · conduction dans le verre (hors norme)' : ''}</text>`;
      H = ly + 58;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:0 auto" font-family="Inter, Helvetica, Arial, sans-serif"><defs>${defs}</defs><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${body}${over}${foot}</svg>`;
  }

  const api = { svg, color, STOPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaSection = api;
})(typeof window !== 'undefined' ? window : null);
