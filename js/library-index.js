/* ==========================================================================
   Lamina — index et recherche de la bibliothèque de verres et de couches (module pur, sans DOM).
   · Entrées : enregistrements IGSDB publiés (data/igsdb-library.json, CC BY-ND 4.0 : les valeurs mesurées ne
     sont jamais modifiées — l'index AJOUTE des métadonnées et garde une référence à l'enregistrement d'origine),
     produits personnels (format Lamina) et éléments génériques de Lamina (verres, feuilletés, intercalaires).
   · Métadonnées : type normalisé, fabricant normalisé, famille commerciale, épaisseur, face revêtue,
     texte de recherche (minuscules, sans accents, synonymes).
   · Recherche tolérante (préfixes, ordre libre, une faute de frappe), classement : famille exacte >
     début de nom > contenu > approché ; filtres, facettes avec comptes, regroupement par famille.
   Utilisable dans le navigateur (window.LaminaLibIndex) et sous Node (module.exports).
   ========================================================================== */
(function (root) {
  'use strict';
  const TYPES = {
    'verre-clair': 'Verre clair', 'verre-extra-clair': 'Verre extra-clair', 'verre-teinte': 'Verre teinté',
    'couche-basse-emissivite': 'Couche basse émissivité', 'couche-controle-solaire': 'Couche de contrôle solaire',
    'feuillete': 'Feuilleté', 'intercalaire': 'Intercalaire', 'film': 'Film', 'autre': 'Autre'
  };
  /* Fabricants : variantes regroupées (le nom d'origine reste affiché dans la fiche). */
  const MAKERS = [
    [/^saint[- ]?gobain/i, 'Saint-Gobain'], [/^agc|^asahi/i, 'AGC'], [/^guardian/i, 'Guardian'], [/^glas tr/i, 'Glas Trösch'],
    [/^pilkington|^nsg/i, 'Pilkington'], [/^sisecam|^şişecam/i, 'Şişecam'], [/^arcon/i, 'arcon'], [/^generic/i, 'Générique (LBNL)'],
    [/^vitro|^ppg/i, 'Vitro'], [/^cardinal/i, 'Cardinal']
  ];
  const makerOf = (raw, ov) => (ov && ov[raw]) || (MAKERS.find(([re]) => re.test(raw || '')) || [null, raw || '—'])[1];

  // ---------- normalisation du texte ----------
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/®|™/g, '').replace(/[^a-z0-9.\/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const compact = (s) => norm(s).replace(/[\s.\/-]+/g, '');
  /* Synonymes ajoutés au texte de recherche selon le type. */
  const SYN = {
    'verre-clair': 'clair float verre clair clear',
    'verre-extra-clair': 'extra clair extraclair extra-clair low iron faible teneur en fer diamant ultra clair',
    'verre-teinte': 'teinte teinté tinted colore',
    'couche-basse-emissivite': 'low e lowe basse emissivite faiblement emissif couche isolation thermique renforcee itr',
    'couche-controle-solaire': 'controle solaire solar control couche selective low e lowe',
    feuillete: 'feuillete laminated stadip securit',
    intercalaire: 'intercalaire interlayer film'
  };

  // ---------- règles de classement ----------
  const RE_XCLEAR = /diamant|optiwhite|clearvision|starphire|ultra ?clear|low[- ]?iron|eurowhite|ultrawhite|optiblanc|crystal ?clear|extra ?clair/i;
  const RE_TINT = /bronze|gr[ae]y|green|vert|gris|blue|bleu|azur|aqua|tinted|parsol|teint|optifloat (?!clear)|arctic/i;
  const RE_PLASTIC = /acrylic|polycarbonat|pmma|plexi/i;
  const RE_SOLAR = /cool[- ]?lite|sunguard|suncool|stopray|stopsol|ipasol|superselekt|sunstop|combi|guardian sun|\bsun\b|solar|sunbelt|sunlite|xtreme|antelio|reflecta|tentesol|duosol|climax|parasol|selekt|eclipse|energy|smart/i;
  const RE_LOWE = /planitherm|climaguard|iplus|thermobel|optitherm|k ?glass|low[- ]?e|silverstar|infrastop|climatop|top n|ultra n|\bone\b|en2plus/i;
  const RE_OTHER = /bioclean|\bactiv\b|self[- ]?clean|autonettoy|anti[- ]?reflet|vision[- ]?lite|luxar|clarity|ornilux|avisafe|whiteshine|mirox|miroir/i;   // autonettoyant, anti-reflet, anti-collision, décoratif
  /* Type d'un enregistrement IGSDB : verre revêtu ou non, émissivité de la face revêtue, τv, mots-clés du nom. */
  function typeOf(p) {
    const name = `${p.name || ''} ${p.coating_name || ''} ${p.appearance || ''}`, s = p.integrated_spectral_averages_summary || {};
    if (RE_PLASTIC.test(name)) return 'autre';
    if (p.subtype === 'LAMINATE') return 'feuillete';
    if (p.subtype === 'INTERLAYER') return 'intercalaire';
    if (p.subtype === 'FILM' || p.subtype === 'APPLIED_FILM') return 'film';
    const coated = p.subtype === 'COATED' && ['FRONT', 'BACK', 'BOTH'].includes(p.coated_side);
    if (!coated) {
      if (RE_XCLEAR.test(name)) return 'verre-extra-clair';
      if (RE_TINT.test(name) || +s.tf_vis < 0.80) return 'verre-teinte';
      return 'verre-clair';
    }
    const eps = coatedEps(p), tv = +s.tf_vis, te = +s.tf_sol;
    // 1. gammes connues (le nom commercial prime) ; 2. produits spéciaux ; 3. seuils sur les valeurs
    if (RE_SOLAR.test(name) && !/planitherm|climaguard|iplus top|optitherm/i.test(name)) return 'couche-controle-solaire';
    if (RE_LOWE.test(name)) return 'couche-basse-emissivite';
    if (RE_OTHER.test(name)) return 'autre';
    if (eps >= 0.5) return tv >= 0.80 ? 'autre' : 'couche-controle-solaire';   // couche émissive : réfléchissante (solaire) ou fonctionnelle
    if (eps <= 0.2 && tv >= 0.70 && te >= 0.45) return 'couche-basse-emissivite';
    return 'couche-controle-solaire';
  }
  const coatedSide = (p) => (p.subtype === 'COATED' && ['FRONT', 'BACK', 'BOTH'].includes(p.coated_side) ? p.coated_side : null);
  function coatedEps(p) {
    const c = coatedSide(p);
    return c === 'BACK' ? +p.emissivity_back : c === 'BOTH' ? Math.min(+p.emissivity_front, +p.emissivity_back) : +p.emissivity_front;
  }
  /* Famille : nom de couche, ou nom commercial sans épaisseur ni substrat. */
  const THICK = /\b\d+(?:[.,]\d+)?\s*mm\b|^\d+(?:[.,]\d+)?\s*mm\s*/gi;
  function familyOf(p) {
    const coated = !!coatedSide(p);
    // nom de couche, sauf chez AGC où il s'agit d'un code interne (« ipasol ultraselect 5123 » pour « Stopray Ultraselect 51/23 »)
    const useCoat = coated && p.coating_name && String(p.coating_name).trim() && !/^agc/i.test(p.manufacturer_name || '');
    let f = String(useCoat ? p.coating_name : p.name).replace(/\s+on\s+.*$/i, '').replace(THICK, ' ').replace(/^sgg\s+/i, '').replace(/®|™/g, '');
    if (coated) f = f.replace(/\b(clearvision|clearlite|diamant|india)\b/gi, ' ');   // substrat d'un verre revêtu
    if (!p.coating_name) f = f.replace(/(float|low-iron)\s*\d+$/i, '$1');            // « float10 », « low-iron6 » (arcon)
    if (/^generic/i.test(p.manufacturer_name || '')) f = f.replace(/\s+\d+(?:[.,]\d+)?$/, '');   // « Generic Polycarbonate 12 »
    f = f.replace(/\s+/g, ' ').trim();
    return f || p.name;
  }
  const subOf = (name) => (RE_XCLEAR.test(name) && !/extraclear/i.test(name.replace(/\s/g, '')) ? 'xclear' : 'clear');

  /* Entrée d'index pour un enregistrement IGSDB : métadonnées + référence `rec` à l'enregistrement d'origine. */
  function fromRecord(p, ov = {}) {
    const s = p.integrated_spectral_averages_summary || {}, id = 'igsdb-' + p.id, side = coatedSide(p);
    const type = (ov.type && ov.type[id]) || typeOf(p), maker = makerOf(p.manufacturer_name, ov.maker);
    const family = (ov.family && ov.family[id]) || familyOf(p);
    const e = +p.thickness;
    const sub = subOf(`${p.name} ${p.appearance || ''}`);
    return {
      id, src: 'igdb', rec: p, type, maker, makerRaw: p.manufacturer_name, family, name: p.name, e, side, sub,
      tauV: s.tf_vis, tauE: s.tf_sol, rhoE: s.rf_sol, rhoEprime: s.rb_sol, epsFront: p.emissivity_front, epsBack: p.emissivity_back,
      epsCoated: side ? coatedEps(p) : null, g: null, igdb: p.igdb_id, nfrc: p.nfrc_id, ver: p.igdb_database_version, std: s.calculation_standard_name || ''
    };
  }
  /* Produit personnel (format Lamina : kind, tau, rho, rhop, eps…). */
  function fromMine(p) {
    const coated = p.kind === 'coated';
    const type = coated ? (+p.eps <= 0.2 && +p.tauv >= 0.7 ? 'couche-basse-emissivite' : 'couche-controle-solaire') : (p.sub === 'xclear' ? 'verre-extra-clair' : 'verre-clair');
    return { id: p.id, src: 'mine', mine: p, type, maker: p.maker || 'Mes produits', makerRaw: p.maker || '', family: p.coating || p.name, name: p.name, e: +p.e,
      side: coated ? 'FRONT' : null, sub: p.sub || 'clear', tauV: p.tauv, tauE: p.tau, rhoE: p.rho, rhoEprime: p.rhop,
      epsFront: p.eps, epsBack: p.epsGlass, epsCoated: coated ? p.eps : null, g: null, igdb: null, nfrc: null, ver: '', std: p.std || '' };
  }
  /* Éléments génériques de Lamina (sans données fabricant). */
  function generics() {
    const G = [];
    G.push({ id: 'gen-clear', gen: { t: 'g', glass: 'clear' }, type: 'verre-clair', family: 'Verre clair (float)', name: 'Verre clair (float) — générique', maker: 'Lamina', e: null });
    G.push({ id: 'gen-xclear', gen: { t: 'g', glass: 'xclear' }, type: 'verre-extra-clair', family: 'Verre extra-clair', name: 'Verre extra-clair — générique', maker: 'Lamina', e: null });
    [[3, 3, 1], [3, 3, 2], [4, 4, 1], [4, 4, 2], [5, 5, 1], [5, 5, 2], [6, 6, 1], [6, 6, 2], [8, 8, 2], [8, 8, 4], [10, 10, 2], [10, 10, 4], [12, 12, 2]].forEach(([a, b, f]) => {
      const des = (a < 10 ? `${a}${b}` : `${a}${b}`) + '.' + f, e = Math.round(f * 0.38 * 100) / 100;
      G.push({ id: 'gen-lam-' + des, gen: { t: 'kit', plies: [a, b], mat: 'PVB', ie: e }, type: 'feuillete', family: 'Feuilleté ' + des,
        name: `Feuilleté ${des} — ${a} + PVB ${String(e).replace('.', ',')} + ${b} (générique)`, maker: 'Lamina', e: a + b + e });
    });
    [['PVB', 'PVB', 0.76], ['PVBA', 'PVB acoustique', 0.76], ['SG', 'SentryGlas', 0.89], ['SGX', 'SentryGlas Xtra', 0.89], ['EVA', 'EVA', 0.76]].forEach(([k, l, e]) =>
      G.push({ id: 'gen-int-' + k, gen: { t: 'i', mat: k }, type: 'intercalaire', family: l, name: `${l} — générique`, maker: 'Lamina', e }));
    return G.map((g) => Object.assign({ src: 'lamina', makerRaw: 'Lamina', side: null, sub: 'clear', tauV: null, tauE: null, rhoE: null, rhoEprime: null, epsFront: null, epsBack: null, epsCoated: null, g: null }, g));
  }

  /* Texte de recherche : nom, famille, fabricant, références, synonymes du type ; mots et forme compacte. */
  function addText(x) {
    const parts = [x.name, x.family, x.maker, x.makerRaw, x.igdb ? 'igdb ' + x.igdb : '', x.nfrc ? 'nfrc ' + x.nfrc : '', SYN[x.type] || '', TYPES[x.type] || '', x.sub === 'xclear' ? SYN['verre-extra-clair'] : ''];
    x.text = norm(parts.join(' '));
    x.words = Array.from(new Set(x.text.split(' ').filter(Boolean)));
    x.fam = norm(x.family); x.nam = norm(x.name).replace(/^sgg /, '');   // « SGG » : préfixe de marque, ignoré pour le classement
    x.compact = compact(x.name + ' ' + x.family);
    x.famKey = x.src + '|' + x.maker + '|' + x.fam;
    return x;
  }
  /* Construction de l'index. */
  function build(records, opts = {}) {
    const ov = opts.overrides || {};
    const L = (records || []).map((p) => addText(fromRecord(p, ov)));
    (opts.mine || []).forEach((p) => L.push(addText(fromMine(p))));
    if (opts.generics !== false) generics().forEach((g) => L.push(addText(g)));
    return L;
  }

  // ---------- recherche ----------
  function lev1(a, b, max) {   // distance de Damerau-Levenshtein bornée
    if (Math.abs(a.length - b.length) > max) return max + 1;
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      let rowMin = Infinity;
      for (let j = 1; j <= b.length; j++) {
        const c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        rowMin = Math.min(rowMin, d[i][j]);
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  const STOP = new Set(['mm', 'de', 'du', 'la', 'le', 'les', 'sur', 'on', 'et', 'a']);
  /* Score d'une entrée pour une requête ; 0 si un mot de la requête ne correspond à rien. */
  function score(x, q, toks) {
    let s = 0;
    if (q && x.fam === q) s += 1000;
    else if (q && (x.nam.startsWith(q) || x.fam.startsWith(q))) s += 600;
    else if (q && (x.nam.includes(q) || x.fam.includes(q))) s += 300;
    if (q && x.nam.includes(q)) s += 200;   // le nom lui-même contient la requête (pas seulement la famille)
    let fuzzy = false;
    for (const t of toks) {
      let best = 0;
      if (/^\d+([.,]\d+)?$/.test(t) && x.e != null && Math.abs(+t.replace(',', '.') - x.e) < 0.35 && !t.includes('.')) best = 30;   // épaisseur
      for (const w of x.words) {
        if (w === t) { best = Math.max(best, 30); break; }
        if (w.startsWith(t)) best = Math.max(best, 20);
        else if (best < 10 && w.includes(t)) best = 10;
      }
      if (!best && t.length >= 3 && /[a-z]/.test(t) && x.compact.includes(t.replace(/[.\/-]/g, ''))) best = 12;   // « skn176 », « coollite »
      if (!best && t.length >= 4) {
        const max = t.length >= 8 ? 2 : 1;
        if (x.words.some((w) => w.length >= 3 && lev1(t, w.slice(0, Math.max(t.length, Math.min(w.length, t.length + 1))), max) <= max)) { best = 4; fuzzy = true; }
      }
      if (!best) return 0;
      s += best;
    }
    return 100 + s - (fuzzy ? 50 : 0) - x.nam.length * 0.05;   // toujours > 0 quand tous les mots correspondent
  }
  /* Recherche : renvoie les entrées triées par pertinence (puis épaisseur). types : filtre de types admis. */
  function search(index, query, opts = {}) {
    const q = norm(query), toks = q.split(' ').filter((t) => t && !STOP.has(t));
    const types = opts.types ? new Set(opts.types) : null;
    const pool = types ? index.filter((x) => types.has(x.type)) : index;
    if (!toks.length) return pool.slice();
    const out = [];
    for (const x of pool) { const sc = score(x, q, toks); if (sc > 0) out.push([sc, x]); }
    out.sort((a, b) => b[0] - a[0] || (a[1].e || 0) - (b[1].e || 0));
    return out.map((r) => r[1]);
  }

  // ---------- filtres, facettes, familles ----------
  const sideLabel = (x) => (x.side === 'FRONT' ? 'face avant' : x.side === 'BACK' ? 'face arrière' : x.side === 'BOTH' ? 'deux faces' : 'sans couche');
  const thickLabel = (x) => (x.e == null ? '—' : String(Math.round(x.e)));
  const FACETS = { type: (x) => x.type, maker: (x) => x.maker, e: thickLabel, side: sideLabel, src: (x) => (x.src === 'mine' ? 'mes produits' : x.src === 'lamina' ? 'génériques' : 'LBNL IGDB') };
  const inRange = (v, r) => !r || (v != null && v !== '' && +v >= r[0] - 1e-9 && +v <= r[1] + 1e-9);
  /* filters : { type:Set, maker:Set, e:Set, side:Set, src:Set, tauV:[min,max], tauE:[…], eps:[…] } */
  function passes(x, f, skip) {
    for (const k of Object.keys(FACETS)) if (k !== skip && f[k] && f[k].size && !f[k].has(FACETS[k](x))) return false;
    return inRange(x.tauV, f.tauV) && inRange(x.tauE, f.tauE) && inRange(x.epsCoated, f.eps);
  }
  const filter = (list, f = {}) => list.filter((x) => passes(x, f));
  /* Comptes par option de chaque facette (en tenant compte des autres filtres). */
  function facets(list, f = {}) {
    const out = {};
    for (const k of Object.keys(FACETS)) {
      const m = new Map();
      for (const x of list) if (passes(x, f, k)) { const v = FACETS[k](x); m.set(v, (m.get(v) || 0) + 1); }
      out[k] = m;
    }
    return out;
  }
  /* Regroupement par famille (fabricant + famille), dans l'ordre de la liste. */
  function families(list) {
    const m = new Map();
    for (const x of list) {
      let g = m.get(x.famKey);
      if (!g) { g = { key: x.famKey, family: x.family, maker: x.maker, type: x.type, items: [] }; m.set(x.famKey, g); }
      g.items.push(x);
    }
    const rng = (g, k) => { const v = g.items.map((x) => x[k]).filter((y) => y != null && y !== ''); return v.length ? [Math.min(...v), Math.max(...v)] : null; };
    for (const g of m.values()) {
      g.items.sort((a, b) => (a.e || 0) - (b.e || 0) || a.name.localeCompare(b.name));
      g.thick = Array.from(new Set(g.items.map(thickLabel))).sort((a, b) => +a - +b);
      for (const k of ['tauV', 'tauE', 'rhoE', 'epsCoated']) g[k] = rng(g, k);
    }
    return Array.from(m.values());
  }
  /* Valeurs d'une entrée prêtes pour le moteur : couche orientée côté couche (ρ côté couche, ρ′ côté verre). */
  function oriented(x) {
    if (x.src === 'mine') { const p = x.mine; return { tau: +p.tau, rho: +p.rho, rhop: +p.rhop, eps: +p.eps }; }
    const back = x.side === 'BACK';
    return { tau: +x.tauE, rho: +(back ? x.rhoEprime : x.rhoE), rhop: +(back ? x.rhoE : x.rhoEprime), eps: +(x.epsCoated != null ? x.epsCoated : x.epsFront) };
  }

  const api = { TYPES, MAKERS, makerOf, norm, compact, typeOf, familyOf, fromRecord, fromMine, generics, build, search, score, lev1, filter, facets, families, FACETS, sideLabel, thickLabel, oriented };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaLibIndex = api;
})(typeof window !== 'undefined' ? window : null);
