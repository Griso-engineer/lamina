/* ==========================================================================
   Lamina — bibliothèque de produits verriers (Build-Up).
   · Produits de base : data/glazing-library.json (exemples NF P 78-470 annexe C uniquement).
   · Produits personnels : localStorage « lamina.lib.v1 », import / export JSON (même schéma).
   Schéma : id, fabricant, nom, type (verre | verre à couche | feuilleté), epaisseur, face_couche (ext | int | null),
   tau_e, rho_e, rho_e_prime, eps_face_ext, eps_face_int, tau_v, source { fiche, date, url }, remarque.
   À prévoir : import de fichiers IGDB (format texte LBNL) pour le calcul spectral — interface importIGDB() réservée.
   ========================================================================== */
(function (root) {
  'use strict';
  const KEY = 'lamina.lib.v1', URL = 'data/glazing-library.json';
  const TYPES = ['verre', 'verre à couche', 'feuilleté'];
  let base = [], custom = [], ready = false, pending = null;
  const listeners = [];

  function readCustom() {
    try { const j = JSON.parse(root.localStorage.getItem(KEY)); return j && Array.isArray(j.products) ? j.products : []; } catch (e) { return []; }
  }
  function writeCustom() {
    try { root.localStorage.setItem(KEY, JSON.stringify({ schema: 'lamina-glazing-library/1', products: custom })); return true; } catch (e) { return false; }
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const num = (x) => (x === '' || x == null ? null : Number(String(x).replace(',', '.')));

  /* Contrôle et normalisation d'un produit (import ou saisie). Retourne { p, err }. */
  function clean(p, mine) {
    const q = {
      id: String(p.id || ''), fabricant: String(p.fabricant || ''), nom: String(p.nom || '').trim(), type: TYPES.includes(p.type) ? p.type : 'verre',
      epaisseur: String(p.epaisseur == null ? '' : p.epaisseur), face_couche: p.face_couche === 'ext' || p.face_couche === 'int' ? p.face_couche : null,
      tau_e: num(p.tau_e), rho_e: num(p.rho_e), rho_e_prime: num(p.rho_e_prime), eps_face_ext: num(p.eps_face_ext), eps_face_int: num(p.eps_face_int),
      tau_v: num(p.tau_v), source: { fiche: String((p.source && p.source.fiche) || ''), date: String((p.source && p.source.date) || ''), url: String((p.source && p.source.url) || '') },
      remarque: String(p.remarque || '')
    };
    if (mine) q.mine = true;
    const bad = ['tau_e', 'rho_e', 'rho_e_prime', 'eps_face_ext', 'eps_face_int'].filter((k) => !(q[k] >= 0 && q[k] <= 1));
    if (!q.nom) return { err: 'nom manquant' };
    if (bad.length) return { err: `${q.nom} : ${bad.join(', ')} hors de 0-1` };
    if (q.tau_e + q.rho_e > 1 || q.tau_e + q.rho_e_prime > 1) return { err: `${q.nom} : τ + ρ > 1` };
    return { p: q };
  }

  function setBase(json) {
    const arr = Array.isArray(json) ? json : (json && json.products) || [];
    base = arr.map((p) => clean(p).p).filter(Boolean);
    ready = true;
    listeners.forEach((f) => { try { f(); } catch (e) { /* ignore */ } });
  }
  function load() {
    if (ready) return Promise.resolve(all());
    if (pending) return pending;
    if (root && root.localStorage) custom = readCustom();
    pending = fetch(URL, { cache: 'no-cache' }).then((r) => r.json()).then((j) => { setBase(j); return all(); })
      .catch(() => { ready = true; listeners.forEach((f) => f()); return all(); });
    return pending;
  }
  const all = () => base.concat(custom);
  const find = (id) => all().find((p) => p.id === id) || null;
  /* Recherche par fabricant ou nom ; filtres : mine (produits personnels), kind ('glass' | 'lam'). */
  function search(q, o = {}) {
    const t = norm(q).split(/\s+/).filter(Boolean);
    return all().filter((p) => {
      if (o.mine && !p.mine) return false;
      if (o.kind === 'lam' && p.type !== 'feuilleté') return false;
      if (o.kind === 'glass' && p.type === 'feuilleté') return false;
      const hay = norm(p.fabricant + ' ' + p.nom + ' ' + p.epaisseur);
      return t.every((w) => hay.includes(w));
    });
  }
  function addCustom(p) {
    const r = clean(p, true); if (r.err) return r;
    r.p.id = r.p.id && !find(r.p.id) ? r.p.id : 'u-' + Math.random().toString(36).slice(2, 9);
    custom.push(r.p); writeCustom(); return r;
  }
  function removeCustom(id) { custom = custom.filter((p) => p.id !== id); writeCustom(); }
  /* Import JSON : { products: [...] } ou tableau ; les produits valides rejoignent « mes produits ». */
  function importJSON(text) {
    const j = JSON.parse(text), arr = Array.isArray(j) ? j : j.products;
    if (!Array.isArray(arr)) throw new Error('format');
    const res = { added: 0, errors: [] };
    arr.forEach((p) => { const r = addCustom(Object.assign({}, p, { id: p.id && find(p.id) ? '' : p.id })); if (r.err) res.errors.push(r.err); else res.added++; });
    return res;
  }
  function exportJSON(onlyMine) {
    const products = (onlyMine ? custom : all()).map((p) => { const q = Object.assign({}, p); delete q.mine; return q; });
    return JSON.stringify({ schema: 'lamina-glazing-library/1', exported: new Date().toISOString(), products }, null, 1);
  }
  /* Réservé : import IGDB (LBNL) pour le calcul spectral — non implémenté dans cette version. */
  function importIGDB() { throw new Error('Import IGDB non disponible dans cette version'); }
  const onReady = (f) => listeners.push(f);

  const api = { KEY, TYPES, load, setBase, all, find, search, addCustom, removeCustom, importJSON, exportJSON, importIGDB, clean, onReady, get ready() { return ready; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaLib = api;
})(typeof window !== 'undefined' ? window : null);
