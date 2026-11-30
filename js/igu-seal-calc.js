/* ==========================================================================
   Lamina — joint de scellement des vitrages isolants (double ou triple).
   Moteur pur (sans DOM), unités internes SI : m, Pa, K, N/m.
   · NF P 78-470 (2015) : pression de lame (gaz parfait, plaque appuyée sur 4 côtés, Timoshenko),
     réaction dans le joint R = δ·A·Δp (éq. 69-71) ; triple vitrage § 10.2.
   · FD P 78-468 (2023) : renvoi à la NF P 78-470, seuil R ≤ 1,12 N/mm (annexe B.3.2), températures
     forfaitaires (tableaux 12 et 13), hauteur de mastic des doubles vitrages VEC (annexe C).
   · NF EN 16612 annexe C : partage des charges entre verres (VEC).
   · CEKAL Pvi 013js01/02 : seuil 0,95 N/mm pour les VI de type B et C.
   Utilisable dans le navigateur (window.LaminaSeal) et sous Node (module.exports).
   ========================================================================== */
(function (root) {
  'use strict';
  const T0 = 273.15;
  const DEF = { E: 70e9, nu: 0.20, hb: 0.010, Tfab: 15, altFab: 100, altPose: 400, sigDes: 0.14 };

  /* Pression atmosphérique normale à l'altitude [m] (NF P 78-470 éq. 1-2) [Pa]. */
  const patm = (alt) => 101325 * Math.pow(1 - 0.0065 * alt / 288.15, 5.255);

  /* Lecture d'un composant : « 6 », « 6,0 » (monolithique) ; « 44.2 », « 66.1 », « 444 », « 1010.2 » (feuilleté :
     chaque chiffre est un pli, ou deux chiffres de 10 à 19) ; « 8+10 » (plis explicites). Retourne les plis [mm]
     et l'épaisseur équivalente e_eq = (Σ e_i³)^(1/3) (ω = 0 : NF P 78-470 annexe B, FD P 78-468 tableau 32). */
  function parseGlass(txt) {
    const s = String(txt == null ? '' : txt).trim().replace(/\s/g, '').replace(',', '.');
    if (!s) return null;
    let plies;
    if (/[+\/]/.test(s)) plies = s.split(/[+\/]/).map(Number);
    else {
      const m = s.match(/^(\d+)(?:\.(\d+))?$/);
      if (!m) { const x = Number(s); plies = [x]; }
      else if ((!m[2] && Number(m[1]) <= 25) || (m[2] && m[1].length === 1)) plies = [Number(s)];   // « 6 », « 19 », « 5.5 » : monolithique
      else {
        const d = m[1];
        if (d.length % 2 === 0 && d.length >= 4 && /^1\d$/.test(d.slice(0, 2))) plies = d.match(/\d\d/g).map(Number);
        else plies = d.split('').map(Number);
        if (m[2] && plies.some((x) => !(x > 0)) && Number(s) <= 25) plies = [Number(s)];   // « 10.5 » : monolithique
      }
    }
    if (!plies.length || plies.some((x) => !(x > 0))) return null;
    const eq = Math.cbrt(plies.reduce((t, x) => t + x * x * x, 0));
    return { plies, eq, lam: plies.length > 1, label: plies.length > 1 ? `feuilleté ${plies.join(' + ')} mm` : `monolithique ${plies[0]} mm` };
  }

  /* Coefficients de plaque appuyée sur 4 côtés (Timoshenko) : α (flèche), γ (volume), δ (réaction au milieu
     du grand côté). A, B : dimensions de calcul (A petit côté). */
  function coeffs(a, b, hb = DEF.hb, nu = DEF.nu, M = 199) {
    let A = a - 2 * hb, B = b - 2 * hb;
    if (A > B) [A, B] = [B, A];
    let alp = 0, gam = 0, s1 = 0, s2 = 0;
    for (let m = 1; m <= M; m += 2) {
      const am = m * Math.PI * B / (2 * A), th = Math.tanh(am), sg = ((m - 1) / 2) % 2 ? -1 : 1;
      gam += 1 / m ** 6 * (1.5 - th * th / 2 - 3 * th / (2 * am));
      if (am < 300) {
        const ch = Math.cosh(am), sh = Math.sinh(am);
        alp += sg / m ** 5 * (1 - (am * th + 2) / (2 * ch));
        s1 += 1 / (m * m * ch); s2 += am * sh / (m * m * ch * ch);
      } else alp += sg / m ** 5;
    }
    alp *= 4 / Math.PI ** 5; gam *= 8 * B / (Math.PI ** 6 * A);
    const delta = 0.5 - 4 / Math.PI ** 2 * s1 + 2 * (1 - nu) / Math.PI ** 2 * s2;
    return { A, B, alpha: alp, gamma: gam, delta };
  }
  const rigid = (e, E, nu) => E * e ** 3 / (12 * (1 - nu * nu));   // R_i [N·m]

  /* Familles forfaitaires FD P 78-468 tableaux 12 et 13 (été). */
  const FAMILIES = {
    DV1: { label: 'DV1 — double vitrage courant', n: 2, T: [44], dH: 300 },
    DV2: { label: 'DV2 — contrôle solaire, ou DV1 avec store blanc', n: 2, T: [58], dH: 300 },
    TV1: { label: 'TV1 — triple vitrage courant', n: 3, T: [50, 48], dH: 300 },
    TV2: { label: 'TV2 — triple de contrôle solaire, ou TV1 avec store blanc', n: 3, T: [60, 48], dH: 200 }
  };
  /* Seuils de réaction admissible [N/mm]. */
  const POSES = {
    A: { label: 'VI courant en feuillure (EN 1279 type A)', lim: 1.12, ref: 'FD P 78-468 B.3.2' },
    B: { label: 'Joint exposé au soleil (type B)', lim: 0.95, ref: 'CEKAL Pvi 013js01/02' },
    C: { label: 'VEC, VEA, vitrage à clamer (type C)', lim: 0.95, ref: 'CEKAL Pvi 013js01/02', note: 'Le FD P 78-468 retient 1,12 N/mm ; CEKAL maintient 0,95 N/mm pour la certification des VI de type C.' },
    custom: { label: 'Seuil saisi', lim: null, ref: 'saisie' }
  };

  /* Double vitrage : pression de lame P_a (NF P 78-470 éq. 37-43, gaz parfait non linéarisé). */
  function solveDouble(o, k, R1, R2) {
    const { A, B, gamma } = k, s = o.s, Pe = o.Pe, Pi = o.Pi;
    const G = gamma / s * A ** 5 / B;
    const KA = G * (1 / R1 + 1 / R2), KB = 1 - G * (Pe / R1 + Pi / R2), KC = -o.Pfab * (o.Ta[0] + T0) / (o.Tfab + T0);
    const Pa = (-KB + Math.sqrt(KB * KB - 4 * KA * KC)) / (2 * KA);
    return { P: [Pa], G, KA, KB, KC };
  }
  /* Triple vitrage : pressions P_1 (lame extérieure) et P_2 (lame intérieure) par Newton 2 × 2 (§ 10.2). */
  function solveTriple(o, k, R) {
    const { A, B, gamma } = k, c = gamma * A ** 6, Pe = o.Pe, Pi = o.Pi;
    const V01 = A * B * o.s[0], V02 = A * B * o.s[1], Ta1 = o.Ta[0] + T0, Ta2 = o.Ta[1] + T0, Tf = o.Tfab + T0;
    let P1 = Pe, P2 = Pe, conv = false, it = 0;
    for (; it < 100; it++) {
      const Va1 = V01 + c * ((P1 - P2) / R[1] - (Pe - P1) / R[0]);
      const Va2 = V02 + c * ((P2 - Pi) / R[2] - (P1 - P2) / R[1]);
      const F1 = P1 * Va1 / Ta1 - o.Pfab * V01 / Tf, F2 = P2 * Va2 / Ta2 - o.Pfab * V02 / Tf;
      const j11 = (Va1 + P1 * c * (1 / R[1] + 1 / R[0])) / Ta1, j12 = -P1 * c / R[1] / Ta1;
      const j21 = -P2 * c / R[1] / Ta2, j22 = (Va2 + P2 * c * (1 / R[2] + 1 / R[1])) / Ta2;
      const det = j11 * j22 - j12 * j21;
      if (!Number.isFinite(det) || det === 0) break;
      const d1 = (F1 * j22 - F2 * j12) / det, d2 = (j11 * F2 - j21 * F1) / det;
      P1 -= d1; P2 -= d2;
      if (Math.abs(d1) < 1e-3 && Math.abs(d2) < 1e-3) { conv = true; break; }
    }
    return { P: [P1, P2], conv, it };
  }

  /* Calcul complet. s : état saisi (unités d'affichage : mm, °C, m d'altitude, kPa, MPa). */
  function compute(s) {
    const R = { valid: true, warnings: [], info: [], errors: [] };
    const n = s.n === 3 ? 3 : 2;
    const E = num(s.E, 70) * 1e9, nu = num(s.nu, DEF.nu), hb = num(s.hb, 10) / 1000;
    const a = num(s.a) / 1000, b = num(s.b) / 1000;
    const glasses = (s.glass || []).slice(0, n).map(parseGlass);
    const lames = (s.lames || []).slice(0, n - 1).map((x) => num(x) / 1000);
    const bad = [];
    if (!(a > 0 && b > 0)) bad.push('dimensions a et b');
    if (glasses.length < n || glasses.some((g) => !g)) bad.push('composition des verres');
    if (lames.length < n - 1 || lames.some((x) => !(x > 0))) bad.push('épaisseur de lame');
    if (!(E > 0) || !(nu >= 0 && nu < 0.5)) bad.push('E ou ν');
    if (!(hb >= 0) || !(a - 2 * hb > 0 && b - 2 * hb > 0)) bad.push('h_b (dimensions de calcul négatives)');
    // températures
    const mode = s.tMode || 'forfait', fam = FAMILIES[s.family] || (n === 3 ? FAMILIES.TV1 : FAMILIES.DV1);
    let Ta;
    if (mode === 'forfait') {
      if (fam.n !== n) bad.push('famille de vitrage incompatible avec le nombre de verres');
      Ta = fam.T.slice();
    } else if (mode === 'verres') {
      const T = (s.Tg || []).slice(0, n).map((x) => num(x, NaN));
      if (T.length < n || T.some((x) => !Number.isFinite(x))) bad.push('températures des verres');
      Ta = n === 3 ? [(T[0] + T[1]) / 2, (T[1] + T[2]) / 2] : [(T[0] + T[1]) / 2];
    } else {
      const T = (s.Tl || []).slice(0, n - 1).map((x) => num(x, NaN));
      if (T.length < n - 1 || T.some((x) => !Number.isFinite(x))) bad.push('température de lame');
      Ta = T;
    }
    const altFab = num(s.altFab, DEF.altFab), altPose = num(s.altPose, DEF.altPose), Tfab = num(s.Tfab, DEF.Tfab), dpMeteo = num(s.dpMeteo, 0) * 1000;
    const pose = POSES[s.pose] || POSES.A, lim = pose.lim != null ? pose.lim : num(s.limCustom, NaN);
    if (!(lim > 0)) bad.push('seuil de réaction');
    if (bad.length) { R.valid = false; R.errors = bad; R.warnings.push('Données invalides : ' + bad.join(', ') + '.'); return R; }

    const k = coeffs(a, b, hb, nu), e = glasses.map((g) => g.eq / 1000), Ri = e.map((x) => rigid(x, E, nu));
    const Pfab = patm(altFab), Ppose = patm(altPose) + dpMeteo;
    const o = { s: n === 3 ? lames : lames[0], Pe: Ppose, Pi: Ppose, Pfab, Ta, Tfab };
    const sol = n === 3 ? solveTriple(o, k, Ri) : solveDouble(o, k, Ri[0], Ri[1]);
    Object.assign(R, { n, k, a, b, e, Ri, glasses, lames, Ta, Tfab, Pfab, Ppose, altFab, altPose, mode, fam, pose, lim, sol, E, nu, hb });
    // pressions isochores, pressions résiduelles, réactions
    const p0 = Ta.map((t) => Pfab * (t + T0) / (Tfab + T0) - Ppose);
    R.p0 = p0;
    if (n === 2) {
      const Pa = sol.P[0], dp = Pa - Ppose;
      const r = k.delta * k.A * Math.max(Pa - o.Pe, Pa - o.Pi) / 1000;
      R.cavities = [{ P: Pa, dp, p0: p0[0], phi: p0[0] !== 0 ? dp / p0[0] : NaN }];
      R.reactions = [{ label: 'Joint', R: r }];
      R.loads = [Pa - o.Pe, Pa - o.Pi];   // pression nette sur chaque verre (positive : vers l'extérieur de la lame)
    } else {
      const [P1, P2] = sol.P;
      if (!sol.conv) R.warnings.push('Triple vitrage : la résolution (Newton 2 × 2) n’a pas convergé ; résultats non fiables.');
      R.cavities = [{ P: P1, dp: P1 - Ppose, p0: p0[0], phi: (P1 - Ppose) / p0[0] }, { P: P2, dp: P2 - Ppose, p0: p0[1], phi: (P2 - Ppose) / p0[1] }];
      R.reactions = [{ label: 'Joint extérieur', R: k.delta * k.A * Math.max(P1 - o.Pe, P1 - P2) / 1000 }, { label: 'Joint intérieur', R: k.delta * k.A * Math.max(P2 - o.Pi, P2 - P1) / 1000 }];
      R.loads = [P1 - o.Pe, P1 - P2, P2 - o.Pi];
    }
    // flèches des verres f_i = α·12(1−ν²)·Δp_i·A⁴/(E·e_i³)
    R.defl = R.loads.map((dp, i) => k.alpha * 12 * (1 - nu * nu) * dp * k.A ** 4 / (E * e[i] ** 3));
    R.reactions.forEach((x) => { x.ratio = x.R / lim; x.compressed = x.R < 0; });
    R.gov = R.reactions.reduce((m, x) => (!m || x.R > m.R ? x : m), null);
    R.max = Math.max(0, R.gov.R / lim);
    R.status = R.max <= 1 ? 'ok' : 'ko';
    // domaine et remarques
    if (mode === 'forfait' && Math.abs(altPose - altFab) > fam.dH) R.warnings.push(`Écart d’altitude ${Math.abs(altPose - altFab)} m supérieur au domaine de la famille ${s.family} (± ${fam.dH} m) : températures forfaitaires non applicables, calcul réel des températures nécessaire (FD P 78-468 § 7.1.3.1.2).`);
    if (pose.note) R.info.push(pose.note);
    if (s.bombe) R.warnings.push('Vitrage bombé (flèche > 1/50 de la développée) : hors NF P 78-470, modèle aux éléments finis nécessaire.');
    if (s.incline) R.info.push('Paroi inclinée ou store : températures selon NF P 78-477-1 — saisir les températures des verres ou de lame (modes 2 ou 3).');
    if (s.nonRect) R.info.push('Forme non rectangulaire : rectangle équivalent de même aire, grand côté égal à la plus grande hauteur (NF P 78-470 § 5.4).');
    // VEC (double vitrage seulement)
    if (s.pose === 'C' && s.vec && s.vec.on) R.vec = vecCheck(s, R);
    return R;
  }

  /* Hauteur de mastic d'un double vitrage VEC (FD P 78-468 annexe C ; partage NF EN 16612 tableau C.1). */
  function vecCheck(s, R) {
    const V = { ok: true, msgs: [] };
    if (R.n !== 2) { V.ok = false; V.msgs.push('Triples vitrages VEC non couverts par l’annexe C du FD P 78-468 (en attente de la révision du cahier VEC 3488 v2).'); return V; }
    const v = s.vec, k = R.k, A = k.A, B = k.B, sL = R.lames[0];
    const Wdp = Math.abs(num(v.Wdp, 0)) * 1000, sig = num(v.sig, DEF.sigDes), hsc = num(v.hsc, NaN), Th = num(v.Th, 15);
    const phi = 1 / (1 + (R.Ppose / (A * B * sL)) * k.gamma * A ** 6 * (1 / R.Ri[0] + 1 / R.Ri[1]));
    const e1 = R.e[0] ** 3, e2 = R.e[1] ** 3, d1 = e1 / (e1 + e2), d2 = 1 - d1;
    const p0h = (0.012 * (R.altPose - R.altFab) + 0.34 * (Th - R.Tfab)) * 1000;   // Pa ; > 0 : pression de lame tirant le verre extérieur vers l'extérieur
    const wind = (d1 + phi * d2) * 1.5 * Wdp, iso = phi * p0h, isoUsed = iso > 0 ? iso : 0;
    const Fd = wind + isoUsed;
    const aMin = Math.min(R.a, R.b);
    const hCalc = aMin * Fd / (2000 * sig);
    const hReq = s.vec.collage ? 6 : Math.max(6, hCalc);
    Object.assign(V, { phi, d1, d2, p0h, wind, iso, isoUsed, Fd, sig, aMin, hCalc, hReq, hsc, Wdp, Th });
    if (!(sig > 0)) { V.ok = false; V.msgs.push('σ_des invalide.'); return V; }
    if (Number.isFinite(hsc)) { V.ratio = hReq / hsc; V.pass = hsc >= hReq; }
    if (s.vec.collage) V.msgs.push('Collage structurel sur le verre extérieur : le mastic de scellement n’a pas de fonction structurelle (NF EN 13022-1) ; seul le minimum de 6 mm s’applique.');
    if (iso <= 0) V.msgs.push('Pression isochore d’hiver nulle ou de sens favorable : non cumulée avec le vent.');
    return V;
  }

  function num(v, d = 0) { const x = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(x) ? x : d; }

  const api = { DEF, patm, parseGlass, coeffs, solveDouble, solveTriple, compute, vecCheck, FAMILIES, POSES, rigid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaSeal = api;
})(typeof window !== 'undefined' ? window : null);
