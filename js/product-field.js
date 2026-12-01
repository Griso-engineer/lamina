/* ==========================================================================
   Lamina — « champ de produit » : saisie avec suggestions (combobox ARIA) pour les cellules « Type / produit »
   de la composition (Build-Up). Recherche via js/library-index.js ; favoris et produits récents en localStorage.
   Le module de l'onglet fournit les sources de chaque ligne et applique le choix (cfg.onPick).
   ========================================================================== */
(function (root) {
  'use strict';
  const IX = () => root.LaminaLibIndex;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f3 = (x) => (x == null || x === '' || !Number.isFinite(+x) ? '—' : (+x).toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
  const FAV = 'lamina.lib.fav', REC = 'lamina.lib.recent';
  const rd = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const favs = () => rd(FAV);
  const isFav = (id) => favs().includes(id);
  function toggleFav(id) { const f = favs(), i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.unshift(id); wr(FAV, f.slice(0, 60)); return i < 0; }
  function pushRecent(id) { const r = rd(REC).filter((x) => x !== id); r.unshift(id); wr(REC, r.slice(0, 12)); }
  const recents = () => rd(REC);

  /* Mise en évidence des mots de la requête dans un texte affiché. */
  function hl(text, q) {
    let s = esc(text);
    const toks = (IX() ? IX().norm(q) : String(q || '').toLowerCase()).split(' ').filter((t) => t.length >= 2).sort((a, b) => b.length - a.length);
    for (const t of toks) s = s.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&') + ')', 'ig'), '\u0001$1\u0002');
    return s.replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>');
  }
  /* Cellule : champ de saisie (combobox). */
  function html(i, label, ph) {
    return `<div class="pf"><input type="text" class="pf-in" data-pf="${i}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pfList" aria-haspopup="listbox" value="${esc(label)}" placeholder="${esc(ph || 'Rechercher…')}" autocomplete="off" spellcheck="false" title="Taper pour chercher (↑ ↓ Entrée, Échap)"></div>`;
  }

  /* cfg : { ensure() → Promise, ready() → bool, list(i, q) → { groups:[{title, items:[entry]}], total, loading, error }, labelOf(i), onPick(i, entry), onBrowse(i, q) } */
  function attach(app, cfg) {
    let list = document.getElementById('pfList');
    if (!list) { list = document.createElement('div'); list.id = 'pfList'; list.className = 'pf-list'; list.setAttribute('role', 'listbox'); list.hidden = true; document.body.appendChild(list); }
    const S = { input: null, row: null, items: [], active: -1 };
    const place = () => {
      if (!S.input) return;
      const r = S.input.getBoundingClientRect();
      list.style.left = (r.left + window.scrollX) + 'px'; list.style.top = (r.bottom + window.scrollY + 2) + 'px';
      list.style.width = Math.max(r.width, Math.min(560, window.innerWidth - r.left - 16)) + 'px';
    };
    function render() {
      if (!S.input) return;
      const q = S.input.dataset.q || '', R = cfg.list(S.row, q);
      S.items = [];
      let h = '';
      for (const g of R.groups) {
        if (!g.items.length) continue;
        h += `<div class="pf-grp" role="presentation">${esc(g.title)}</div>`;
        for (const x of g.items) {
          const k = S.items.length; S.items.push(x);
          const vals = x.special ? '' : [x.e != null ? f3(x.e) + ' mm' : '', x.tauV != null ? 'τv ' + f3(x.tauV) : '', x.epsCoated != null ? 'ε ' + f3(x.epsCoated) : ''].filter(Boolean).join(' · ');
          const fam = x.family && x.family !== x.name ? `<b>${hl(x.family, q)}</b> <span class="pf-var">${hl(x.name, q)}</span>` : `<b>${hl(x.name || x.family, q)}</b>`;
          h += `<div role="option" id="pfo-${k}" class="pf-opt${k === S.active ? ' active' : ''}" data-k="${k}" aria-selected="${k === S.active}">
            <div class="pf-main">${fam}</div><div class="pf-sub">${esc(x.maker || '')}${x.src === 'mine' ? ' <span class="pf-badge">mes produits</span>' : ''}${vals ? ' · ' + vals : ''}${x.typeLabel ? ' · ' + esc(x.typeLabel) : ''}</div>
            ${x.special || x.src === 'lamina' ? '' : `<button type="button" class="pf-star${isFav(x.id) ? ' on' : ''}" data-pffav="${esc(x.id)}" tabindex="-1" aria-label="${isFav(x.id) ? 'Retirer des favoris' : 'Ajouter aux favoris'}" title="Favori">${isFav(x.id) ? '★' : '☆'}</button>`}</div>`;
        }
      }
      if (R.loading) h += '<div class="pf-msg"><span class="bu-spin"></span> Chargement de la bibliothèque…</div>';
      else if (R.error) h += `<div class="pf-msg warn">Bibliothèque non chargée (${esc(R.error)}).</div>`;
      else if (!S.items.length) h += '<div class="pf-msg">Aucun résultat.</div>';
      h += `<div class="pf-foot"><button type="button" class="btn sm" data-pfbrowse>Parcourir…</button><span>${R.total != null ? R.total + ' résultat' + (R.total > 1 ? 's' : '') : ''}</span></div>`;
      list.innerHTML = h; list.hidden = false; S.input.setAttribute('aria-expanded', 'true');
      S.input.setAttribute('aria-activedescendant', S.active >= 0 ? 'pfo-' + S.active : '');
      place();
      const a = list.querySelector('.pf-opt.active'); if (a) a.scrollIntoView({ block: 'nearest' });
    }
    function open(input) {
      S.input = input; S.row = +input.dataset.pf; S.active = -1; input.dataset.q = '';
      input.select();
      render();
      if (!cfg.ready()) cfg.ensure().then(() => { if (S.input === input) render(); });
    }
    function close(restore) {
      if (S.input) { S.input.setAttribute('aria-expanded', 'false'); S.input.removeAttribute('aria-activedescendant'); if (restore) S.input.value = cfg.labelOf(S.row); }
      list.hidden = true; S.input = null; S.items = []; S.active = -1;
    }
    function pick(k) {
      const x = S.items[k], row = S.row; if (!x) return;
      if (!x.special && x.src !== 'lamina') pushRecent(x.id);
      close(false);
      cfg.onPick(row, x);
    }
    app.addEventListener('focusin', (e) => { const t = e.target; if (t.matches && t.matches('[data-pf]') && S.input !== t) open(t); });
    app.addEventListener('input', (e) => { const t = e.target; if (t.matches && t.matches('[data-pf]')) { if (S.input !== t) open(t); t.dataset.q = t.value; S.active = -1; render(); } });
    app.addEventListener('keydown', (e) => {
      const t = e.target; if (!(t.matches && t.matches('[data-pf]')) || S.input !== t) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); if (S.items.length) S.active = (S.active + 1) % S.items.length; render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (S.items.length) S.active = S.active <= 0 ? S.items.length - 1 : S.active - 1; render(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (S.active >= 0) pick(S.active); else if (S.items.length) pick(0); }
      else if (e.key === 'Escape') { e.preventDefault(); close(true); t.blur(); }
      else if (e.key === 'Tab') close(true);
    });
    app.addEventListener('focusout', (e) => { const t = e.target; if (t.matches && t.matches('[data-pf]')) setTimeout(() => { if (S.input === t && document.activeElement !== t) close(true); }, 150); });
    list.addEventListener('mousedown', (e) => {
      e.preventDefault();   // le champ garde le focus
      const st = e.target.closest('[data-pffav]');
      if (st) { toggleFav(st.dataset.pffav); render(); return; }
      if (e.target.closest('[data-pfbrowse]')) { const row = S.row, q = S.input ? S.input.dataset.q || '' : ''; close(true); cfg.onBrowse(row, q); return; }
      const o = e.target.closest('.pf-opt'); if (o) pick(+o.dataset.k);
    });
    window.addEventListener('resize', place); window.addEventListener('scroll', place, { passive: true });
    return { close: () => close(true), refresh: () => { if (S.input) render(); } };
  }

  root.LaminaProductField = { html, attach, favs, isFav, toggleFav, pushRecent, recents, hl };
})(window);
