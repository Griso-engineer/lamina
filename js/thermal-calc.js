/* ==========================================================================
   Lamina — températures des verres et des lames sous rayonnement solaire (Build-Up), sans DOM.
   NF P 78-470 (2015) :
     § 6.2  conditions conventionnelles et réelles ;
     § 7    absorptions effectives, éq. 3-8 (éq. 5 : dénominateur pris sous sa forme physique
            (1 − ρ′1ρ2)(1 − ρ′2ρ3) − τ2²·ρ′1·ρ3 ; la forme imprimée « τ2²·(1 − ρ′1ρ2) » est une coquille :
            elle ne redonne pas les tableaux C.14, C.17, C.20, C.23) ;
     § 8    conductances : ε_c éq. 9, h_s = h_g + h_r éq. 10-15, h_e éq. 18-19, h_i éq. 20-21 ;
            gaz annexe A (identique à NF EN 673:2024 tableau 3 et annexe B), mélanges NF EN 673 éq. 10 ;
            départ : gaz à 20 °C, T_m = 293 K, ΔT = 15 K (double) ou 7,5 K puis éq. 16-17 (triple),
            h_e = 13 et h_i = 9 W/(m²·K) (annexe C) ; convergence au 1/100 de degré ;
     § 9    verre isotherme, bilan éq. 22-26 (système tridiagonal).
   Option hors norme : conduction dans le verre (λ = 1,0 W/(m·K), intercalaires assimilés au verre,
   absorption répartie pour moitié sur chaque face), deux températures par composant.
   Utilisable dans le navigateur (window.LaminaThermal) et sous Node (module.exports).
   ========================================================================== */
(function (root) {
  'use strict';
  const M = (typeof module !== 'undefined' && module.exports) ? require('./glazing-model.js') : root.LaminaComp;
  const SIG = 5.67e-8, K0 = 273.15;

  /* Émissivité corrigée, NF P 78-470 éq. 9 (NF EN 673:2024 éq. 9 : 1,1887 / −0,4967 / 0,2452, écart < 0,03 K). */
  const epsC = (en) => 1.2 * en - 0.54 * en * en + 0.28 * en * en * en;

  /* NF P 78-470 annexe A, tableau A.1 : [ρ20, ∂ρ/∂T, μ20, ∂μ/∂T, λ20, ∂λ/∂T, c] ; X(T) = X20 + ∂X·(T − 20). */
  const GAS = {
    air: [1.189, -0.0044, 1.811e-5, 0.0050e-5, 2.576e-2, 0.0080e-2, 1008],
    ar: [1.640, -0.0060, 2.228e-5, 0.0064e-5, 1.734e-2, 0.0050e-2, 519],
    kr: [3.430, -0.0130, 2.470e-5, 0.0070e-5, 0.926e-2, 0.0026e-2, 245],
    xe: [5.495, -0.0209, 2.299e-5, 0.0074e-5, 0.546e-2, 0.0017e-2, 161]
  };
  const pure = (k, t) => { const g = GAS[k]; return { rho: g[0] + g[1] * (t - 20), mu: g[2] + g[3] * (t - 20), lam: g[4] + g[5] * (t - 20), c: g[6] }; };
  /* Mélange gaz / air pondéré par les fractions volumiques (NF EN 673:2024 § 6.2, éq. 10). t en °C. */
  function gasProps(gas, t) {
    const g = gas && GAS[gas.g] ? gas.g : 'air', f = g === 'air' ? 1 : Math.min(1, Math.max(0, +gas.f || 0));
    const a = pure('air', t), b = pure(g, t), o = {};
    for (const k in a) o[k] = f * b[k] + (1 - f) * a[k];
    return o;
  }

  /* Coefficients A et n de Nu = A·(Gr·Pr)^n selon l'inclinaison β du vitrage sur l'horizontale (§ 8.1),
     interpolés linéairement entre les deux points les plus proches (90°, 45°, 0°). */
  function convA(beta) {
    const b = Math.min(90, Math.max(0, Number.isFinite(+beta) ? +beta : 90));
    const P = [[0, 0.16, 0.28], [45, 0.10, 0.31], [90, 0.035, 0.38]];
    const i = b <= 45 ? 0 : 1, [b0, A0, n0] = P[i], [b1, A1, n1] = P[i + 1], u = (b - b0) / (b1 - b0);
    return { A: A0 + u * (A1 - A0), n: n0 + u * (n1 - n0) };
  }
  /* Conductance de lame h_s = h_g + h_r (éq. 10-15). s [m], dT [K], Tm [K], e1, e2 émissivités corrigées. */
  function hsOf(s, dT, Tm, e1, e2, gas, An) {
    const g = gasProps(gas, Tm - K0);
    const Gr = 9.81 * s ** 3 * Math.abs(dT) * g.rho ** 2 / (Tm * g.mu ** 2), Pr = g.mu * g.c / g.lam;
    const Nu = Math.max(1, An.A * (Gr * Pr) ** An.n);
    const hg = Nu * g.lam / s, hr = 4 * SIG / (1 / e1 + 1 / e2 - 1) * Tm ** 3;
    return { hg, hr, hs: hg + hr, Nu, Gr, Pr };
  }

  /* Absorptions effectives (§ 7). c : [{ tau, rho, rhop }] de l'extérieur vers l'intérieur. */
  function absorb(c) {
    const t = c.map((x) => +x.tau), r = c.map((x) => +x.rho), rp = c.map((x) => +x.rhop);
    const a = t.map((_, i) => 1 - t[i] - r[i]), ap = t.map((_, i) => 1 - t[i] - rp[i]);
    if (c.length === 1) return [a[0]];
    if (c.length === 2) { const D = 1 - rp[0] * r[1]; return [a[0] + ap[0] * t[0] * r[1] / D, a[1] * t[0] / D]; }
    if (c.length === 3) {
      const D = (1 - rp[0] * r[1]) * (1 - rp[1] * r[2]) - t[1] ** 2 * rp[0] * r[2];
      return [a[0] + (ap[0] * t[0] * r[1] * (1 - rp[1] * r[2]) + ap[0] * t[0] * t[1] ** 2 * r[2]) / D,
        (a[1] * t[0] * (1 - rp[1] * r[2]) + ap[1] * t[0] * t[1] * r[2]) / D, a[2] * t[0] * t[1] / D];
    }
    return null;
  }

  /* Conditions : préréglages § 6.2. Conditions de confort (RT 2012 Th-S) non adaptées à la durabilité (§ 6.2.1 note 2). */
  const PRESETS = {
    conv: { label: 'NF P 78-470 conventionnelles (§ 6.2.2)', Te: 35, Ti: 25, phi: 800, tilt: 90, ref: 'NF P 78-470 § 6.2.2' },
    reel: { label: 'Conditions réelles (§ 6.2.1)', ref: 'NF P 78-470 § 6.2.1' },
    perso: { label: 'Personnalisé', ref: 'conditions personnalisées' }
  };
  const DEF_COND = { preset: 'conv', Te: 35, Ti: 25, phi: 800, tilt: 90, hce: 8, hci: 3.6, conduction: false };
  /* h_ce, h_ci conventionnels (§ 8.2-8.3) : 8 et 3,6 W/(m²·K) en vertical ; 9 et 2,5 si incliné (β < 60°). */
  const hcOf = (tilt) => (+tilt < 60 ? { hce: 9, hci: 2.5 } : { hce: 8, hci: 3.6 });
  function resolve(cond) {
    const c = Object.assign({}, DEF_COND, cond || {}), p = PRESETS[c.preset] ? c.preset : 'conv';
    const num = (x, d) => (Number.isFinite(+x) && x !== '' && x != null ? +x : d);
    let o;
    if (p === 'conv') o = { Te: 35, Ti: 25, phi: 800, tilt: 90, hce: 8, hci: 3.6 };
    else {
      o = { Te: num(c.Te, 35), Ti: num(c.Ti, 25), phi: num(c.phi, 800), tilt: num(c.tilt, 90) };
      const h = hcOf(o.tilt);
      o.hce = p === 'perso' ? num(c.hce, h.hce) : h.hce; o.hci = p === 'perso' ? num(c.hci, h.hci) : h.hci;
    }
    return Object.assign(o, { preset: p, ref: PRESETS[p].ref, label: PRESETS[p].label, conduction: !!c.conduction, lamGlass: 1.0 });
  }

  /* Résolution du bilan (§ 9) : nœuds = composants (ou deux faces par composant avec l'option conduction). */
  function solveLin(M0, b0) {
    const N = b0.length, M1 = M0.map((r) => r.slice()), b = b0.slice();
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const f = M1[j][i] / M1[i][i]; if (!f) continue; for (let k = i; k < N; k++) M1[j][k] -= f * M1[i][k]; b[j] -= f * b[i]; }
    const x = new Array(N);
    for (let i = N - 1; i >= 0; i--) { let s = b[i]; for (let k = i + 1; k < N; k++) s -= M1[i][k] * x[k]; x[i] = s / M1[i][i]; }
    return x;
  }

  /* Calcul complet. comp : composition (glazing-model) ; cond : conditions (préréglage ou valeurs). */
  function compute(comp, cond) {
    const C = resolve(cond), S = M.structure(comp), W = [], info = [];
    const out = { valid: false, warnings: W, info, cond: C, n: S.comps.length };
    if (!S.ok) { W.push(S.msg); return out; }
    const n = S.comps.length;
    if (n > 3) { W.push(`${n} composants : hors domaine de la NF P 78-470 (doubles et triples vitrages) — calcul non effectué.`); return out; }
    const miss = S.comps.map((L, i) => (M.optComplete(L.opt) ? null : 'V' + (i + 1))).filter(Boolean);
    if (miss.length) { W.push(`Propriétés optiques manquantes : ${miss.join(', ')} — choisir un produit ou saisir τ_e, ρ_e, ρ′_e, ε_n.`); return out; }
    const opt = S.comps.map((L) => L.opt);
    if (opt.some((o) => +o.tau + +o.rho > 1 || +o.tau + +o.rhop > 1)) { W.push('τ + ρ > 1 sur un composant : propriétés optiques incohérentes.'); return out; }
    if (S.cavs.some((L) => !(+L.s > 0))) { W.push('Épaisseur de lame nulle.'); return out; }
    if (n === 1) info.push('Composant seul : α_e = α (extension directe, la NF P 78-470 traite les doubles et triples vitrages).');
    if (C.conduction) info.push('Option conduction dans le verre (hors NF P 78-470, § 9 : verre isotherme) : λ = 1,0 W/(m·K), deux températures par composant.');
    const ae = absorb(opt);
    const eps = opt.flatMap((o) => [epsC(+o.eExt), epsC(+o.eInt)]);
    const An = convA(C.tilt), TeK = C.Te + K0, TiK = C.Ti + K0, phi = C.phi;
    const gaps = S.cavs.map((L) => ({ s: +L.s / 1000, gas: L.gas }));
    const kGl = S.comps.map((L) => C.lamGlass / (M.thick(L) / 1000));
    const H = (k, dT, Tm) => hsOf(gaps[k].s, dT, Tm, eps[2 * k + 1], eps[2 * k + 2], gaps[k].gas, An);

    // Système : nœud(s) par composant ; retourne les températures [K] par nœud.
    const cond2 = C.conduction, NN = cond2 ? 2 * n : n;
    const extNode = (i) => (cond2 ? 2 * i : i), intNode = (i) => (cond2 ? 2 * i + 1 : i);
    function solve(he, hi, hs) {
      const A = Array.from({ length: NN }, () => new Array(NN).fill(0)), b = new Array(NN).fill(0);
      const link = (p, q, h) => { A[p][p] += h; A[q][q] += h; A[p][q] -= h; A[q][p] -= h; };
      for (let i = 0; i < n; i++) {
        if (cond2) { b[extNode(i)] += ae[i] * phi / 2; b[intNode(i)] += ae[i] * phi / 2; link(extNode(i), intNode(i), kGl[i]); }
        else b[i] += ae[i] * phi;
      }
      A[0][0] += he; b[0] += he * TeK; A[NN - 1][NN - 1] += hi; b[NN - 1] += hi * TiK;
      hs.forEach((h, k) => link(intNode(k), extNode(k + 1), h));
      return solveLin(A, b);
    }
    // Départ § 8.1 : gaz à 20 °C (T_m = 293 K), ΔT = 15 K (double) ; triple : 7,5 K puis éq. 16-17 ; h_e = 13, h_i = 9 (annexe C).
    let he = 13, hi = 9, hsx;
    if (n === 2) hsx = [H(0, 15, 293)];
    else if (n === 3) {
      const h0 = [H(0, 7.5, 293).hs, H(1, 7.5, 293).hs], s = h0[0] + h0[1];
      hsx = [H(0, 15 * h0[1] / s, 293), H(1, 15 * h0[0] / s, 293)];
    } else hsx = [];
    let T = solve(he, hi, hsx.map((x) => x.hs)), it = 1, conv = false;
    for (; it < 100; it++) {
      he = C.hce + eps[0] * 4 * SIG * ((T[0] + TeK) / 2) ** 3;
      hi = C.hci + eps[eps.length - 1] * 4 * SIG * ((T[NN - 1] + TiK) / 2) ** 3;
      hsx = gaps.map((g, k) => H(k, T[intNode(k)] - T[extNode(k + 1)], (T[intNode(k)] + T[extNode(k + 1)]) / 2));
      const Tn = solve(he, hi, hsx.map((x) => x.hs));
      const d = Math.max(...Tn.map((x, i) => Math.abs(x - T[i])));
      T = Tn;
      if (d < 1e-3) { conv = true; break; }
    }
    if (!conv) W.push('Pas de convergence des températures en 100 itérations.');
    const faces = S.comps.map((_, i) => [T[extNode(i)] - K0, T[intNode(i)] - K0]);
    return Object.assign(out, {
      valid: conv, ae, eps, An,
      T: faces.map((f) => (f[0] + f[1]) / 2), faces,
      Tm: gaps.map((_, k) => (faces[k][1] + faces[k + 1][0]) / 2),
      he, hi, hs: hsx.map((x) => x.hs), hg: hsx.map((x) => x.hg), hr: hsx.map((x) => x.hr), Nu: hsx.map((x) => x.Nu),
      gasProps: gaps.map((g, k) => gasProps(g.gas, (faces[k][1] + faces[k + 1][0]) / 2)),
      it
    });
  }

  const api = { epsC, GAS, gasProps, convA, hsOf, absorb, PRESETS, DEF_COND, hcOf, resolve, compute };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaThermal = api;
})(typeof window !== 'undefined' ? window : null);
