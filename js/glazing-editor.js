/* ==========================================================================
   Lamina — éditeur de composition de l’onglet Build-Up (composant d’interface, sans état propre).
   html(comp, ui) renvoie le balisage ; handle(e, ctx) traite les événements délégués par le module :
   ctx = { comp: () => composition, setComp(c), ui, render() (page complète), refresh() (résultats seuls) }.
   ui = { sel (rang de la couche sélectionnée), err, text, libOpen, q, mine, compact }.
   ========================================================================== */
(function (root) {
  'use strict';
  const M = root.LaminaComp, LIB = () => root.LaminaLib;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sub = (s) => esc(s).replace(/_([A-Za-z0-9,.;′]+)/g, '<sub>$1</sub>');
  const fmm = (x) => String(Math.round(x * 100) / 100).replace('.', ',');
  const f2 = (x) => (Number.isFinite(+x) && x !== '' && x != null ? String(+x) : '');
  const opt = (v, l, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`;
  const OPTF = [['tau', 'τ<sub>e</sub>', 'Transmission énergétique directe (NF EN 410)'], ['rho', 'ρ<sub>e</sub>', 'Réflexion énergétique côté extérieur (face ext. du composant posé)'], ['rhop', 'ρ′<sub>e</sub>', 'Réflexion énergétique côté intérieur'], ['eExt', 'ε<sub>n</sub> ext.', 'Émissivité normale de la face extérieure du composant (NF EN 12898)'], ['eInt', 'ε<sub>n</sub> int.', 'Émissivité normale de la face intérieure du composant']];

  function prodSelect(L, idx) {
    const lib = LIB(), kind = L.t === 'lam' ? 'lam' : 'glass';
    const list = lib && lib.ready ? lib.search('', { kind }) : [];
    const cur = L.prod ? L.prod.id : '';
    let o = opt('', L.opt ? '— saisie manuelle —' : '— choisir un produit —', cur);
    if (L.prod && !list.some((p) => p.id === cur)) o += opt(cur, L.prod.nom + ' (enregistré)', cur);
    o += list.map((p) => opt(p.id, `${p.nom}${p.mine ? ' ★' : ''}`, cur)).join('');
    return `<select data-ed-f="${idx}:prod" title="Produit de la bibliothèque" style="max-width:260px">${o}</select>`;
  }

  function row(L, idx, lb, ui, n) {
    const sel = ui.sel === idx, isC = L.t !== 'cav';
    const type = `<select data-ed-f="${idx}:type">${opt('glass', 'Verre', L.t)}${opt('lam', 'Feuilleté', L.t)}${opt('cav', 'Lame', L.t)}</select>`;
    let prod, ep, coat;
    if (isC) {
      prod = prodSelect(L, idx) + (L.prod && L.prod.mod ? ' <small class="muted" title="Valeurs modifiées après le choix du produit">modifié</small>' : '');
      ep = `<input type="text" data-ed-f="${idx}:des" value="${esc(M.designation(L))}" style="width:86px;text-align:left" title="6 ; 44.2 ; 55.2SG ; 1010.4A ; 8+10.2">`;
      const c = (L.coat || [])[0] || '';
      coat = L.off ? '—' : `<select data-ed-f="${idx}:coat">${opt('', '—', c)}${opt('ext', `#${lb.fExt} (ext.)`, c)}${opt('int', `#${lb.fInt} (int.)`, c)}</select>`;
    } else {
      const g = L.gas || { g: 'air', f: 1 };
      prod = `<span class="inline" style="gap:4px"><select data-ed-f="${idx}:gas">${Object.entries(M.GASES).map(([k, v]) => opt(k, v.label, g.g)).join('')}</select>${g.g === 'air' ? '' : `<input type="number" step="any" data-ed-f="${idx}:gasf" value="${Math.round(g.f * 100)}" style="width:58px" title="Taux de remplissage [%], complément en air"><small class="muted">%</small>`}</span>`;
      ep = `<input type="number" step="any" data-ed-f="${idx}:s" value="${f2(L.s)}" style="width:70px">`;
      coat = '';
    }
    const b = (a, t, title, dis) => `<button type="button" class="btn sm ghost" data-ed-act="${a}" data-i="${idx}" title="${title}"${dis ? ' disabled' : ''}>${t}</button>`;
    return `<tr class="${sel ? 'gov' : ''}${L.off ? ' bu-off' : ''}" data-ed-act="sel" data-i="${idx}"><td class="rowh">${esc(lb.tag)}</td><td>${type}</td><td>${prod}</td><td>${ep}${L.t === 'lam' ? ` <small class="muted" title="épaisseur totale">${fmm(M.thick(L))}</small>` : L.t === 'cav' ? ' <small class="muted">mm</small>' : ''}</td><td>${coat}</td>
      <td style="white-space:nowrap">${b('up', '↑', 'Monter', idx === 0)}${b('down', '↓', 'Descendre', idx === n - 1)}${b('off', L.off ? '◌' : '●', L.off ? 'Réactiver' : 'Désactiver temporairement')}${b('del', '✕', 'Supprimer')}</td></tr>`;
  }

  function detail(comp, ui, labels) {
    const L = comp.layers[ui.sel]; if (!L) return '';
    const lb = labels[ui.sel], idx = ui.sel;
    if (L.t === 'cav') {
      return `<div class="bu-detail"><div class="sub-title" style="margin-top:0">${esc(lb.tag)} — lame de ${fmm(L.s)} mm</div><div class="fields">
        <label class="field"><span>Intercalaire de bord <span class="u">[type]</span></span><input type="text" data-ed-f="${idx}:sptype" value="${esc(L.sp.type || '')}" placeholder="ex. warm edge" style="text-align:left"></label>
        <label class="field" title="Hauteur de la barrière de scellement retranchée des dimensions (NF P 78-470 § 10)"><span>h<sub>b</sub> <span class="u">[mm]</span></span><input type="number" step="any" data-ed-f="${idx}:hb" value="${f2(L.sp.hb)}"></label></div></div>`;
    }
    const o = L.opt || {};
    const fields = OPTF.map(([k, l, t]) => `<label class="field" title="${esc(t)}"><span>${l}</span><input type="number" step="0.01" min="0" max="1" data-ed-f="${idx}:opt.${k}" value="${f2(o[k])}"></label>`).join('');
    const inter = L.t === 'lam' ? `<div class="fields" style="margin-top:12px">
        <label class="field"><span>Intercalaire</span><select data-ed-f="${idx}:mat">${Object.entries(M.INTER).map(([k, v]) => opt(k, v.label, L.inter.mat)).join('')}</select></label>
        <label class="field"><span>Films par interface</span><input type="number" step="1" min="1" max="9" data-ed-f="${idx}:films" value="${L.inter.films}"></label>
        <label class="field" title="Épaisseur totale d'intercalaire entre deux plis"><span>Épaisseur / interface <span class="u">[mm]</span></span><input type="number" step="any" data-ed-f="${idx}:inte" value="${f2(L.inter.e)}"></label></div>` : '';
    return `<div class="bu-detail"><div class="sub-title" style="margin-top:0">${esc(lb.tag)} — ${esc(M.designation(L))}${L.prod ? ` · <span style="text-transform:none;letter-spacing:0;font-weight:600">${esc(L.prod.nom)}</span>` : ''}</div>
      <p class="cap" style="margin:0 0 8px">Valeurs intégrées NF EN 410 du composant posé (feuilleté : composant complet), faces dans le sens extérieur → intérieur.${L.prod && L.prod.src ? ' Source : ' + esc(L.prod.src) + '.' : ''}</p>
      <div class="fields bu-opt">${fields}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;align-items:center"><button type="button" class="btn sm" data-ed-act="flip" data-i="${idx}" title="Échange ρ et ρ′, ε ext. et ε int., et la face de la couche">Retourner le composant</button>
        <span class="inline" style="flex:1;min-width:220px"><input type="text" data-ed-pname placeholder="Nom pour « mes produits »" style="text-align:left"><button type="button" class="btn sm" data-ed-act="lib-save" data-i="${idx}">Enregistrer comme produit</button></span></div>
      ${inter}</div>`;
  }

  function libList(ui, comp) {
    const lib = LIB();
    if (!lib || !lib.ready) return '<p class="empty">Chargement de la bibliothèque…</p>';
    const L = comp.layers[ui.sel], target = L && L.t !== 'cav' && !L.off ? M.labels(comp)[ui.sel].tag : null;
    const list = lib.search(ui.q || '', { mine: ui.mine });
    if (!list.length) return '<p class="empty">Aucun produit.</p>';
    const fx = (x) => (x == null ? '—' : String(x).replace('.', ','));
    return `<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Produit</th><th>Type</th><th>Ép.</th><th class="num">τ / ρ / ρ′</th><th class="num">ε ext. / int.</th><th></th></tr></thead><tbody>${list.map((p) => `<tr><td><b>${esc(p.nom)}</b>${p.mine ? ' ★' : ''}<br><small class="muted">${esc(p.fabricant)}${p.source && p.source.fiche ? ' · ' + esc(p.source.fiche) : ''}${p.remarque ? ' · ' + esc(p.remarque) : ''}</small></td><td>${esc(p.type)}${p.face_couche ? `<br><small class="muted">couche face ${p.face_couche === 'ext' ? 'ext.' : 'int.'}</small>` : ''}</td><td>${esc(p.epaisseur)}</td><td class="num">${fx(p.tau_e)} / ${fx(p.rho_e)} / ${fx(p.rho_e_prime)}</td><td class="num">${fx(p.eps_face_ext)} / ${fx(p.eps_face_int)}</td>
      <td style="white-space:nowrap">${target && (p.type === 'feuilleté') === (L.t === 'lam') ? `<button type="button" class="btn sm" data-ed-act="lib-use" data-id="${esc(p.id)}">→ ${esc(target)}</button>` : ''}${p.mine ? ` <button type="button" class="btn sm ghost" data-ed-act="lib-del" data-id="${esc(p.id)}">Supprimer</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function html(comp, ui) {
    const labels = M.labels(comp), n = comp.layers.length;
    const W = M.warnings(comp), T = M.totals(comp);
    const text = ui.err ? ui.text : M.serialize(comp);
    return `<div class="bu-ed">
      <label class="field" title="Ex. 6-16Ar-4 ; 44.2-16Ar-6 ; 55.2SG-16Ar90-5-16Ar90-6 ; 10#2-16Ar-44.2. Feuilleté : 44.2 = 4 + 4 mm et 2 × 0,38 mm de PVB ; SG = SentryGlas 0,89 mm par film ; A = PVB acoustique. Lame : 16 (air), 16Ar (argon 90 %), 16Ar85, 14Kr. #n : face portant la couche."><span>Composition <span class="u">[saisie rapide, ext. → int.]</span> <span class="tip">?</span></span>
        <input type="text" data-ed-text value="${esc(text)}" style="text-align:left;font-weight:600;font-size:15px" spellcheck="false"></label>
      <div class="bu-label" id="edLabel">${ui.err ? `<span style="color:var(--c-red)">${esc(ui.err)}</span>` : `${esc(M.serialize(comp))} · épaisseur ${fmm(T.total)} mm (verre ${fmm(T.glass)}, intercalaires ${fmm(T.inter)}, lames ${fmm(T.gap)})`}</div>
      <div class="tbl-wrap" style="margin-top:10px"><table class="grid bu-tbl"><thead><tr><th class="rowh">N°</th><th>Type</th><th>Produit / gaz</th><th>Épaisseur</th><th>Couche</th><th></th></tr></thead><tbody>${comp.layers.map((L, i) => row(L, i, labels[i], ui, n)).join('')}</tbody></table></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">${[['glass', '+ verre'], ['lam', '+ feuilleté'], ['cav', '+ lame']].map(([t, l]) => `<button type="button" class="btn sm" data-ed-act="add" data-t="${t}">${l}</button>`).join('')}</div>
      <div id="edWarn">${W.map((x) => `<p class="note warn">${sub(x)}</p>`).join('')}</div>
      ${detail(comp, ui, labels)}
      <details class="fold" data-ed-lib${ui.libOpen ? ' open' : ''}><summary data-ed-act="lib-toggle">Bibliothèque de produits</summary>
        <div style="padding:6px 0 12px">
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><input type="search" data-ed-q value="${esc(ui.q || '')}" placeholder="Rechercher (fabricant, nom, épaisseur)" style="flex:1;min-width:200px;text-align:left">
            <label class="check"><input type="checkbox" data-ed-mine${ui.mine ? ' checked' : ''}> mes produits</label></div>
          <div id="edLib">${libList(ui, comp)}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button type="button" class="btn sm" data-ed-act="lib-export">Exporter la bibliothèque .json</button><button type="button" class="btn sm" data-ed-act="lib-exportmine">Exporter mes produits</button><label class="btn sm" style="cursor:pointer">Importer .json<input type="file" accept=".json,application/json" data-ed-imp hidden></label></div>
          <p class="note">La bibliothèque du dépôt ne contient que les produits « exemples » de la NF P 78-470 (annexe C). Compléter avec les fiches fabricants (valeurs intégrées NF EN 410 et ε<sub>n</sub> NF EN 12898). Une couche mesurée sur un substrat donné ne se transpose pas exactement sur un autre substrat. Les valeurs intégrées approchent le calcul spectral : jusqu’à 5 °C d’écart dans l’annexe C (C.2.3 : verre 2 à 36 °C en intégré, 32 °C en spectral). Produits personnels conservés dans ce navigateur.</p>
        </div></details>
    </div>`;
  }

  /* Rafraîchit les parties de l'éditeur qui ne contiennent pas de champ en cours de saisie. */
  function refreshParts(comp, ui) {
    const lab = document.getElementById('edLabel'), w = document.getElementById('edWarn'), T = M.totals(comp);
    if (lab && !ui.err) lab.textContent = `${M.serialize(comp)} · épaisseur ${fmm(T.total)} mm (verre ${fmm(T.glass)}, intercalaires ${fmm(T.inter)}, lames ${fmm(T.gap)})`;
    if (w) w.innerHTML = M.warnings(comp).map((x) => `<p class="note warn">${sub(x)}</p>`).join('');
    const t = document.querySelector('[data-ed-text]');
    if (t && document.activeElement !== t && !ui.err) t.value = M.serialize(comp);
  }

  function download(name, text, type) {
    const blob = text instanceof Blob ? text : new Blob([text], { type: type || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const exportSvg = (svg, name) => download(name + '.svg', svg, 'image/svg+xml');
  function exportPng(svg, name, scale = 2) {
    const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), w = m ? +m[1] : 720, h = m ? +m[2] : 400;
    const img = new Image(), url = URL.createObjectURL(new Blob([svg.replace(/width="100%"/, `width="${w}" height="${h}"`)], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); c.toBlob((b) => download(name + '.png', b), 'image/png');
    };
    img.src = url;
  }

  /* Gestion d'un événement ; renvoie true s'il concerne l'éditeur. */
  function handle(e, ctx) {
    const t = e.target, ui = ctx.ui, comp = ctx.comp();
    const done = (full) => { if (full) ctx.render(); else { refreshParts(comp, ui); ctx.refresh(); } return true; };
    // sélection dans la coupe
    if (e.type === 'click') {
      const g = t.closest && t.closest('[data-idx]');
      if (g && !t.closest('[data-ed-act]')) { ui.sel = +g.dataset.idx; return done(true); }
    }
    if (t.matches && t.matches('[data-ed-text]')) {
      if (e.type !== 'change') return true;
      try { const c = M.parse(t.value, comp); ui.err = ''; ui.text = ''; ctx.setComp(c); ui.sel = Math.min(ui.sel == null ? 0 : ui.sel, c.layers.length - 1); }
      catch (err) { ui.err = err.message; ui.text = t.value; const lab = document.getElementById('edLabel'); if (lab) lab.innerHTML = `<span style="color:var(--c-red)">${esc(err.message)}</span>`; return true; }
      return done(true);
    }
    if (t.matches && t.matches('[data-ed-q]')) { if (e.type === 'input') { ui.q = t.value; const l = document.getElementById('edLib'); if (l) l.innerHTML = libList(ui, comp); } return true; }
    if (t.matches && t.matches('[data-ed-mine]')) { if (e.type === 'change') { ui.mine = t.checked; const l = document.getElementById('edLib'); if (l) l.innerHTML = libList(ui, comp); } return true; }
    if (t.matches && t.matches('[data-ed-pname]')) return true;
    if (t.matches && t.matches('[data-ed-imp]')) {
      if (e.type !== 'change' || !t.files || !t.files[0]) return true;
      const fr = new FileReader();
      fr.onload = () => { try { const r = LIB().importJSON(fr.result); ctx.toast && ctx.toast(`${r.added} produit(s) importé(s)${r.errors.length ? ` ; ${r.errors.length} rejeté(s) : ${r.errors.slice(0, 3).join(' ; ')}` : ''}`); } catch (err) { ctx.toast && ctx.toast('Fichier non reconnu'); } ui.libOpen = true; ctx.render(); };
      fr.readAsText(t.files[0]);
      return true;
    }
    const f = t.dataset && t.dataset.edF;
    if (f) {
      const [si, key] = f.split(':'), i = +si, L = comp.layers[i];
      if (!L) return true;
      const v = t.value, nv = Number(String(v).replace(',', '.'));
      if (e.type === 'input' && (t.tagName === 'SELECT')) return true;
      ui.sel = i;
      if (key === 'type') {
        if (e.type !== 'change' || v === L.t) return true;
        let nL;
        if (v === 'cav' || L.t === 'cav') nL = M.newLayer(v);
        else if (v === 'lam') { nL = M.newLayer('lam'); nL.plies = [L.plies[0], L.plies[0]]; nL.coat = L.coat; }
        else { nL = M.newLayer('glass'); nL.plies = [L.plies[0]]; nL.coat = L.coat; }
        comp.layers[i] = nL; return done(true);
      }
      if (key === 'des') {
        if (e.type !== 'change') return true;
        try {
          const p = M.parsePly(String(v).trim().replace(',', '.').replace(/#\d+/g, ''));
          const keep = { coat: L.coat, opt: L.opt, prod: L.prod, off: L.off };
          Object.keys(L).forEach((k) => delete L[k]); Object.assign(L, p, keep);
        } catch (err) { ctx.toast && ctx.toast(err.message); }
        return done(true);
      }
      if (key === 'coat') { if (e.type !== 'change') return true; M.setCoat(L, v); return done(true); }
      if (key === 'prod') {
        if (e.type !== 'change') return true;
        if (!v) { L.prod = null; return done(true); }
        const p = LIB().find(v); if (p) M.applyProduct(L, p); return done(true);
      }
      if (key === 'gas') { if (e.type !== 'change') return true; L.gas = { g: v, f: v === 'air' ? 1 : (L.gas && L.gas.g !== 'air' ? L.gas.f : M.DEF_FILL) }; return done(true); }
      if (key === 'gasf') { if (nv > 0 && nv <= 100) L.gas.f = nv / 100; return done(false); }
      if (key === 's') { if (nv > 0) L.s = nv; return done(e.type === 'change'); }
      if (key === 'hb') { if (nv >= 0) L.sp.hb = nv; return done(false); }
      if (key === 'sptype') { L.sp.type = v; return true; }
      if (key === 'mat') { if (e.type !== 'change') return true; L.inter.mat = v; L.inter.e = Math.round(L.inter.films * M.INTER[v].film * 1000) / 1000; return done(true); }
      if (key === 'films') { if (e.type !== 'change') return true; if (nv >= 1 && nv <= 9) { L.inter.films = Math.round(nv); L.inter.e = Math.round(L.inter.films * M.INTER[L.inter.mat].film * 1000) / 1000; } return done(true); }
      if (key === 'inte') { if (nv >= 0) L.inter.e = nv; return done(false); }
      if (key.startsWith('opt.')) {
        const k = key.slice(4);
        if (!L.opt) L.opt = { tau: '', rho: '', rhop: '', eExt: '', eInt: '' };
        L.opt[k] = v === '' ? '' : nv;
        if (L.prod) L.prod.mod = true;
        return done(false);
      }
      return true;
    }
    if (e.type !== 'click') return false;
    const b = t.closest && t.closest('[data-ed-act]'); if (!b) return false;
    const a = b.dataset.edAct, i = +b.dataset.i;
    if (a === 'sel') { if (t.closest('input,select,button,label')) return true; if (ui.sel !== i) { ui.sel = i; return done(true); } return true; }
    if (a === 'lib-toggle') { ui.libOpen = !b.parentElement.open; return true; }
    if (a === 'add') {
      const at = ui.sel != null && comp.layers[ui.sel] ? ui.sel + 1 : comp.layers.length;
      comp.layers.splice(at, 0, M.newLayer(b.dataset.t)); ui.sel = at; return done(true);
    }
    if (a === 'up' || a === 'down') { const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= comp.layers.length) return true; [comp.layers[i], comp.layers[j]] = [comp.layers[j], comp.layers[i]]; ui.sel = j; return done(true); }
    if (a === 'off') { comp.layers[i].off = !comp.layers[i].off; return done(true); }
    if (a === 'del') { if (comp.layers.length <= 1) return true; comp.layers.splice(i, 1); ui.sel = Math.min(i, comp.layers.length - 1); return done(true); }
    if (a === 'flip') { M.flip(comp.layers[i]); return done(true); }
    if (a === 'lib-use') { const L = comp.layers[ui.sel], p = LIB().find(b.dataset.id); if (L && p && L.t !== 'cav') M.applyProduct(L, p); return done(true); }
    if (a === 'lib-del') { LIB().removeCustom(b.dataset.id); ui.libOpen = true; return done(true); }
    if (a === 'lib-save') {
      const L = comp.layers[i], nm = (document.querySelector('[data-ed-pname]') || {}).value || '';
      if (!L || !M.optComplete(L.opt)) { ctx.toast && ctx.toast('Renseigner τ, ρ, ρ′ et les deux ε avant d’enregistrer'); return true; }
      const side = (L.coat || [])[0] || null;
      const r = LIB().addCustom({ fabricant: 'Mes produits', nom: nm.trim() || `Produit ${M.designation(L)}`, type: L.t === 'lam' ? 'feuilleté' : side ? 'verre à couche' : 'verre', epaisseur: M.designation(L), face_couche: side, tau_e: L.opt.tau, rho_e: L.opt.rho, rho_e_prime: L.opt.rhop, eps_face_ext: L.opt.eExt, eps_face_int: L.opt.eInt, source: { fiche: 'saisie manuelle', date: new Date().toISOString().slice(0, 10), url: '' } });
      if (r.err) { ctx.toast && ctx.toast(r.err); return true; }
      L.prod = { id: r.p.id, nom: r.p.nom, src: 'mes produits' };
      ui.libOpen = true; ctx.toast && ctx.toast('Produit ajouté à « mes produits »'); return done(true);
    }
    if (a === 'lib-export' || a === 'lib-exportmine') { download(a === 'lib-export' ? 'glazing-library.json' : 'mes-produits-verriers.json', LIB().exportJSON(a === 'lib-exportmine'), 'application/json'); return true; }
    return false;
  }

  root.LaminaEditor = { html, handle, refreshParts, exportSvg, exportPng, download };
})(window);
