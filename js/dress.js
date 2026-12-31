// "Mặc" ảnh quần áo thật lên ma-nơ-canh: đo món đồ từ đường viền, uốn theo vai, tay, eo, chân, rồi đổ bóng theo khối người.
const Q = 1.5;                       // số điểm ảnh cho mỗi đơn vị khung 600 × 800
const ART = {};                      // ảnh ma-nơ-canh và bản đồ sáng tối
const lerpT = (t, y, i) => { if (y <= t[0][0]) return t[0][i]; for (let k = 1; k < t.length; k++) if (y <= t[k][0]) { const a = t[k - 1], b = t[k]; return a[i] + (b[i] - a[i]) * (y - a[0]) / (b[0] - a[0]); } return t[t.length - 1][i]; };
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
const bodyHalf = (B, y) => Math.max(y < 440 ? lerpT(B.torso, y, 1) : 0, y > 385 ? lerpT(B.leg, y, 1) + lerpT(B.leg, y, 2) : 0);
const bodyTop = (B, x) => { const k = Math.min(B.top.length - 1.001, Math.abs(x) / 5), i = k | 0; return B.top[i] + (B.top[i + 1] - B.top[i]) * (k - i); };
const median = v => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0;
const pct = (v, p) => v.length ? [...v].sort((a, b) => a - b)[Math.min(v.length - 1, v.length * p | 0)] : 0;

async function loadArt() {
  for (const g of ['f', 'm']) {
    const im = await loadImg(`assets/${g}.webp`), sh = await loadImg(`assets/${g}-shade.webp`), c = document.createElement('canvas'); c.width = 300; c.height = 400;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(sh, 0, 0, 300, 400);
    const d = x.getImageData(0, 0, 300, 400).data, v = new Float32Array(120000); for (let i = 0; i < v.length; i++) v[i] = d[i * 4] / 204;
    ART[g] = { im, sh: v };
  }
}

// ---------- Đọc đường viền món đồ ----------
function outline(m, cat) {
  const { a, w, h } = m, y0 = Math.round(m.y0 * m.k), y1 = Math.round(m.y1 * m.k), x0 = Math.round(m.x0 * m.k), x1 = Math.round(m.x1 * m.k), H = y1 - y0, BW = x1 - x0;
  // tâm: trung vị điểm giữa của các hàng, ít bị lệch vì tay áo
  const mids = []; for (let y = y0 + H * .1 | 0; y < y1; y++) { let l = -1, r = -1; for (let x = x0; x < x1; x++) if (a[y * w + x]) { if (l < 0) l = x; r = x; } if (l >= 0) mids.push((l + r) / 2); }
  const c = median(mids) || (x0 + x1) / 2, rows = [];
  for (let y = y0; y < y1; y++) {
    const runs = []; let s = -1; for (let x = x0; x <= x1; x++) { const on = x < x1 && a[y * w + x]; if (on && s < 0) s = x; if (!on && s >= 0) { if (x - s > 1) runs.push([s, x]); s = -1; } }
    if (!runs.length) { rows.push(null); continue; }
    let i = runs.findIndex(r => r[0] <= c && r[1] >= c), l, r;
    if (i >= 0) [l, r] = runs[i]; else { // giữa hở (áo khoác mở, hai ống quần): gộp hai mảnh sát tâm
      const L = runs.filter(q => q[1] <= c).pop(), R = runs.find(q => q[0] >= c); l = (L || R)[0]; r = (R || L)[1]; if (!L || !R) { const o = L || R; [l, r] = o; }
    }
    rows.push({ l, r, L: runs[0][0], R: runs[runs.length - 1][1], runs });
  }
  const top = new Float32Array(w).fill(y1); for (let x = x0; x < x1; x++) for (let y = y0; y < y1; y++) if (a[y * w + x]) { top[x] = y; break; }
  return { c, rows, top, x0, x1, y0, y1, H, BW };
}

// ---------- Tính phép uốn: (u, v) trên ảnh → (x, y) trên khung, kèm độ "là tay áo" ----------
function planTop(o, B, cat, adj) {
  const ls = cat === 'dress' ? null : LongSleeves.find(o), R = ls ? ls.body : o.rows, wid = (p, q) => R.slice(o.H * p | 0, Math.ceil(o.H * q)).filter(Boolean).map(r => r.r - r.l);
  const T = ls ? ls.T : Math.max(.28 * o.BW, cat === 'dress' ? pct(wid(.16, .5), .3) : Math.min(median(wid(.6, .92)), pct(wid(.35, .92), .35) * 1.12));
  let ay = 0; const lim = o.H * (cat === 'dress' ? .5 : .82) | 0; for (let i = 0, seen = 0, miss = 0; i < lim; i++) { if (!R[i]) continue; if (R[i].r - R[i].l > T * 1.18) { ay = i; seen = 1; miss = 0; } else if (seen && ++miss > o.H * .03) break; } if (ay < o.H * .08 || ay >= lim - 1) ay = o.H * (cat === 'dress' ? .16 : .32) | 0; if (ls) ay = Math.min(ay, o.H * .32 | 0);
  const av = o.y0 + ay, c = median(R.slice(ay).filter(Boolean).map(r => (r.l + r.r) / 2)) || o.c;
  const chest = lerpT(B.torso, B.chestY, 1), waist = lerpT(B.torso, B.waistY, 1), ease = { top: 1.24, outer: 1.42, dress: 1.14 }[cat];
  const s = (cat === 'dress' ? chest + waist : 2 * chest) * ease / T * adj.w; let sy = s / adj.w * { top: 1.16, outer: 1.12, dress: 1.2 }[cat];
  // đường vai của áo đặt trùng đường vai ma-nơ-canh
  const hood = cat === 'dress' ? null : Hood.find(o, T, c), tp = x => Math.max(hood?.y || 0, o.top[Math.max(0, Math.min(o.top.length - 1, Math.round(x)))]), p = .34 * T, vs = (tp(c - p) + tp(c + p)) / 2, yb = bodyTop(B, p * s) - 2;
  if (cat === 'dress') sy = Math.max(sy, Math.min(sy * 1.5, (B.footY - 90 - yb) / o.H * (o.H / T > 4.2 ? 1 : 0)));
  const maxY = B.footY - 4; if (yb + (o.y1 - vs) * sy > maxY) sy = (maxY - yb) / (o.y1 - vs);
  const Y = v => yb + (Math.min(v, av) - vs) * sy + Math.max(0, v - av) * sy * adj.l;
  // hệ số bóp eo, nở hông theo từng hàng
  const f = [[], []]; for (let i = 0; i < R.length; i++) { const r = R[i] || R[i - 1]; for (const k of [0, 1]) { if (!r || i < ay) { f[k].push(1); continue; } const nat = Math.max(1, (k ? r.r - c : c - r.l)) * s, b = bodyHalf(B, Y(o.y0 + i)) + 3; f[k].push(Math.max(.8, Math.min(1.4, nat < b ? b / nat : 1 - (nat - b * 1.08 > 0 ? Math.min(.2, (nat - b * 1.08) / nat * (cat === 'outer' ? .15 : .35)) : 0)))); } }
  for (const k of [0, 1]) { const q = f[k], n = Math.max(3, o.H * .05 | 0), z = q.slice(); for (let i = 0; i < q.length; i++) { let t = 0, j = 0; for (let d = -n; d <= n; d++) { const v = z[Math.max(ay, Math.min(q.length * .93 | 0, i + d))]; t += v; j++; } q[i] = i < ay ? 1 + (t / j - 1) * ss(ay * .45, ay, i) : t / j; } }
  // áo phải phủ kín bờ vai và bắp tay: hàng nào hẹp hơn người thì đẩy mép ra
  const arm = y => y > B.arm[0][0] + 8 ? lerpT(B.arm, y, 1) + lerpT(B.arm, y, 2) : 0, push = [[], []];
  for (let i = 0; i <= ay; i++) for (const k of [0, 1]) { const r = R[i]; const y = Math.max(Y(o.y0 + i), bodyTop(B, .45 * T * s)); push[k].push(!ls && r && i > ay * .12 ? Math.max(0, Math.min(22, Math.max(arm(y), bodyHalf(B, y)) + 4 - Math.max(0, k ? r.R - c : c - r.L) * s)) : 0); }
  for (const k of [0, 1]) push[k] = push[k].map((_, i) => { let t = 0, n = 0; for (let d = -5; d <= 5; d++) { t += push[k][Math.max(0, Math.min(ay, i + d))]; n++; } return t / n; });
  // hướng tay áo trên ảnh và hướng tay ma-nơ-canh
  const side = [-1, 1].map(d => {
    if (ls) return { d, turn: 0, end: -9 };
    let sx = 0, syy = 0, n = 0, far = 0, end = ay; const px = c + d * .5 * T, py = tp(c + d * .44 * T) + .07 * T;
    for (let i = 0; i < R.length; i++) { const r = R[i]; if (!r) continue; for (const [l, q] of r.runs) for (let x = l; x < q; x++) { const out = (x - c) * d; if (out < .53 * T) continue; if (i > ay && x >= r.l && x < r.r) continue; const e = Math.hypot((x - px) * s, (i + o.y0 - py) * sy); far = Math.max(far, e); const wt = e * e; sx += (x - px) * d * s * wt; syy += (i + o.y0 - py) * sy * wt; n += wt; if (i > ay) end = i; } }
    if (!n || far < 14) return { d, px, py, turn: 0, end: -9 };
    const from = Math.atan2(syy / n, sx / n), rad = Math.hypot(syy, sx) / n, long = far > 120, hang = Math.acos(Math.max(-.2, Math.min(.8, (lerpT(B.arm, Y(py) + rad * .97, 1) + 1 - Math.abs(px - c) * s) / rad))), to = Math.min(hang, long ? 1.55 : 1.24); // rad, đo từ phương ngang ra ngoài
    return { d, px, py, turn: Math.max(-.3, Math.min(1.25, to - from)), far, end };
  });
  const base = (u, v) => {
    const i = Math.max(0, Math.min(R.length - 1, Math.round(v - o.y0))), d = u < c ? 0 : 1, sg = d ? 1 : -1, S = side[d], out = (u - c) * sg, r = R[i];
    // là tay áo?
    const wt = ss(.44 * T, .66 * T, out); let wb = 0; if (r && i <= S.end + 2) { const e = d ? r.r - c : c - r.l, nx = d ? r.runs.find(q => q[0] >= r.r) : r.runs.filter(q => q[1] <= r.l).pop(), gap = nx ? (d ? nx[0] - r.r : r.l - nx[1]) : 2; wb = ss(e + gap * .25, e + gap * .75 + .5, out); }
    const k = i <= ay ? (S.end < 0 ? 0 : wt) : wb;
    let x = (u - c + (hood && v < hood.y ? hood.shift(v) : 0)) * s * (f[d][i] * (1 - k) + k), y = Y(v);
    if (S.end >= 0) x += sg * push[d][Math.min(ay, i)] * (i <= ay ? ss(.25 * T, .5 * T, out) : k * (1 - .7 * ss(ay, ay + .5 * o.H, i)));
    // ép đường vai trùng nhau
    const lift = (q, z) => Math.max(-16, Math.min(22, bodyTop(B, q * s) - 2 - Y(tp(c + z * q)))), n0 = .22 * T; let dy; if (out < n0) { const e = .5 + (u - c) / (2 * n0); dy = lift(n0, -1) * (1 - e) + lift(n0, 1) * e; } else dy = lift(Math.min(.47 * T, out), sg);
    y += dy * (1 - ss(.0, .95, (v - vs) / Math.max(1, av - vs))) * (1 - k * .5);
    if (k > 0 && S.turn) { const X = (S.px - c) * s, P = Y(S.py), t = S.turn * k * sg, dx = x - X, d2 = y - P; x = X + dx * Math.cos(t) - d2 * Math.sin(t); y = P + dx * Math.sin(t) + d2 * Math.cos(t); }
    return [300 + x, y, k];
  };
  if (ls) ls.wrap(base, B, s, sy); base.reshaped = !!(ls || hood); return base;
}
function planBottom(o, B, adj) {
  const R = o.rows, wv = R.slice(o.H * .01 | 0, Math.max(3, o.H * .07)).filter(Boolean), W = Math.max(median(wv.map(r => r.r - r.l)), .62 * median(R.slice(o.H * .1 | 0, o.H * .35 | 0).filter(Boolean).map(r => r.r - r.l)), 4), c = median(wv.map(r => (r.l + r.r) / 2)) || o.c;
  const yb = B.waistY - 4, s = 2 * (lerpT(B.torso, B.waistY + 6, 1) + 3) / W * adj.w, full = B.footY - 26 - yb, asp = o.H / W;
  let sy = s / adj.w * 1.18; if (asp > 1.9) { const want = full / o.H; sy = Math.max(s / adj.w, Math.min(s / adj.w * 1.95, want)); }
  sy = Math.min(sy, (B.footY - 8 - yb) / o.H) * adj.l;
  // hàng bắt đầu tách hai ống
  let cr = R.length; for (let i = R.length - 1; i > o.H * .12; i--) { const r = R[i]; if (!r) continue; if (r.runs.length > 1 && r.runs.some(q => q[1] <= c + 2 + W * .1) && r.runs.some(q => q[0] >= c - 2 - W * .1)) cr = i; else if (cr < R.length) break; }
  const split = cr < R.length * .92, inner = [[], []], ed = [[], []];
  for (let i = 0; i < R.length; i++) { const r = R[i] || R[i - 1] || { l: c - W / 2, r: c + W / 2, runs: [] }; const L = split && i >= cr ? r.runs.filter(q => (q[0] + q[1]) / 2 < c) : 0, G = split && i >= cr ? r.runs.filter(q => (q[0] + q[1]) / 2 >= c) : 0; ed[0].push(L?.length ? L[0][0] : r.L ?? r.l); ed[1].push(G?.length ? G[G.length - 1][1] : r.R ?? r.r); inner[0].push(L?.length ? L[L.length - 1][1] : c); inner[1].push(G?.length ? G[0][0] : c); }
  const sm = (q, n) => q.map((_, i) => { let t = 0, k = 0; for (let d = -n; d <= n; d++) if (q[i + d] !== undefined) { t += q[i + d]; k++; } return t / k; });
  const E = ed.map(q => sm(q, 2)), I = inner.map(q => sm(q, 3));
  return (u, v) => {
    const i = Math.max(0, Math.min(R.length - 1, Math.round(v - o.y0))), d = u < c ? 0 : 1, sg = d ? 1 : -1, y = yb + (v - o.y0) * sy;
    const e = Math.abs(E[d][i] - c) * s, b = bodyHalf(B, y) + 3;
    const half = Math.min(Math.max(e, b), b * 2.4 + 30);                    // mép ngoài luôn phủ kín hông, đùi
    let x = Math.min(1.1, (u - c) * sg / Math.max(1, Math.abs(E[d][i] - c))) * half; // đo nhầm mép cũng không để vải văng ra ngoài
    if (split) {
      const k = ss(cr - .06 * o.H, cr + .1 * o.H, i), lc = lerpT(B.leg, Math.min(y, 735), 1), lw = lerpT(B.leg, Math.min(y, 735), 2) + 3;
      const w0 = Math.abs(E[d][i] - I[d][i]) * s / 2, hw = Math.max(lw, w0), inn = i >= cr ? (I[d][i] - c) * sg : 0, p = Math.max(-.6, Math.min(1.1, ((u - c) * sg - inn) / Math.max(1, Math.abs(E[d][i] - c) - inn)));
      const cen = Math.max(lc, hw * .96), leg = cen - hw + p * 2 * hw; x = x * (1 - k) + leg * k;
    }
    return [300 + sg * x, y, 0];
  };
}

// ---------- Vẽ lại ảnh theo phép uốn ----------
function warp(it, g) {
  const m = it.m, B = BODY[g], adj = { w: 1, l: 1, ...it.adj }, o = outline(m, it.cat), f = it.cat === 'bottom' ? planBottom(o, B, adj) : planTop(o, B, it.cat, adj);
  const nx = 44, ny = 60, pad = 1.5, u0 = o.x0 - pad, v0 = o.y0 - pad, du = (o.x1 - o.x0 + 2 * pad) / nx, dv = (o.y1 - o.y0 + 2 * pad) / ny;
  let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9;
  // mỗi mảnh vải là một lưới: [phép uốn, điều kiện điểm ảnh thuộc mảnh đó]
  const pieces = (f.pieces || [[f]]).map(([map, own]) => {
    const P = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = u0 + i * du, v = v0 + j * dv, [x, y, k] = map(u, v); P.push([x, y, k, u / m.k, v / m.k]); if (own && !own(u, v)) continue; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); }
    return { P, own };
  });
  ax = Math.max(0, Math.floor(ax) - 8); ay = Math.max(0, Math.floor(ay) - 8); bx = Math.min(600, Math.ceil(bx) + 10); by = Math.min(800, Math.ceil(by) + 14);
  const W = Math.round((bx - ax) * Q), H = Math.round((by - ay) * Q);
  // thu nhỏ ảnh gốc trước để không bị răng cưa
  const k = Math.min(1, 1.35 * Math.max(W / (m.x1 - m.x0), H / (m.y1 - m.y0))), sc = document.createElement('canvas'); sc.width = Math.max(2, m.W * k | 0); sc.height = Math.max(2, m.H * k | 0);
  const sx = sc.getContext('2d', { willReadFrequently: true }); sx.imageSmoothingQuality = 'high'; sx.drawImage(it.el, 0, 0, sc.width, sc.height);
  const S = sx.getImageData(0, 0, sc.width, sc.height).data, sw = sc.width, sh = sc.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d', { willReadFrequently: true }), D = cx.createImageData(W, H), d = D.data, shade = ART[g].sh;
  const tri = (a, b, c, own) => {
    const X = [a, b, c].map(p => (p[0] - ax) * Q), Y = [a, b, c].map(p => (p[1] - ay) * Q), det = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(det) < 1e-6) return;
    const xa = Math.max(0, Math.floor(Math.min(...X))), xb = Math.min(W - 1, Math.ceil(Math.max(...X))), ya = Math.max(0, Math.floor(Math.min(...Y))), yb = Math.min(H - 1, Math.ceil(Math.max(...Y)));
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const p = ((Y[1] - Y[2]) * (x + .5 - X[2]) + (X[2] - X[1]) * (y + .5 - Y[2])) / det, q = ((Y[2] - Y[0]) * (x + .5 - X[2]) + (X[0] - X[2]) * (y + .5 - Y[2])) / det, r = 1 - p - q;
      if (p < -.001 || q < -.001 || r < -.001) continue;
      let u = (p * a[3] + q * b[3] + r * c[3]) * k - .5, v = (p * a[4] + q * b[4] + r * c[4]) * k - .5; if (own && !own((u + .5) / k * m.k, (v + .5) / k * m.k)) continue; u = Math.max(0, Math.min(sw - 1.001, u)); v = Math.max(0, Math.min(sh - 1.001, v));
      const ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi, n = (vi * sw + ui) * 4, w = [(1 - fu) * (1 - fv), fu * (1 - fv), (1 - fu) * fv, fu * fv], at = [n, n + 4, n + sw * 4, n + sw * 4 + 4];
      let A = 0, r1 = 0, g1 = 0, b1 = 0; for (let e = 0; e < 4; e++) { const al = S[at[e] + 3] * w[e]; A += al; r1 += S[at[e]] * al; g1 += S[at[e] + 1] * al; b1 += S[at[e] + 2] * al; }
      if (A < 3) continue; const i = (y * W + x) * 4, z = A / 255, bg = d[i + 3] / 255, oa = z + bg * (1 - z);
      d[i] = (r1 / A * z + d[i] * bg * (1 - z)) / oa; d[i + 1] = (g1 / A * z + d[i + 1] * bg * (1 - z)) / oa; d[i + 2] = (b1 / A * z + d[i + 2] * bg * (1 - z)) / oa; d[i + 3] = oa * 255;
    }
  };
  for (const { P, own } of pieces) {
    const cells = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = j * (nx + 1) + i, q = [P[n], P[n + 1], P[n + nx + 1], P[n + nx + 2]]; cells.push([q[0][2] + q[1][2] + q[2][2] + q[3][2], q]); }
    // thân trước, tay áo sau; hai nhóm vẽ riêng để tay nằm đè lên thân
    for (const top of [false, true]) for (const [z, q] of cells) if (z >= 2 === top) { tri(q[0], q[1], q[2], own); tri(q[1], q[3], q[2], own); }
  }
  // đổ bóng theo khối người
  const str = it.sample ? .95 : .7, cloth = it.img.startsWith('data:image/svg'), rnd = (x, y) => { const t = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return t - Math.floor(t); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return (rnd(i, j) * (1 - u) + rnd(i + 1, j) * u) * (1 - v) + (rnd(i, j + 1) * (1 - u) + rnd(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (!d[i + 3]) continue; const X = Math.min(298, (x / Q + ax) / 2), Y = Math.min(398, (y / Q + ay) / 2), xi = X | 0, yi = Y | 0, fx = X - xi, fy = Y - yi, n = yi * 300 + xi; const l = (shade[n] * (1 - fx) + shade[n + 1] * fx) * (1 - fy) + (shade[n + 300] * (1 - fx) + shade[n + 301] * fx) * fy, fold = cloth ? (noise(x / 15 + noise(x / 90, y / 80) * 2.5, y / 120) - .5) * .13 + (rnd(x, y) - .5) * .07 + ((x + y) % 3 ? 0 : -.025) : 0, e = 1 + (Math.min(1.12, l) - .97) * str + fold; d[i] = Math.min(255, d[i] * e); d[i + 1] = Math.min(255, d[i + 1] * e); d[i + 2] = Math.min(255, d[i + 2] * e); }
  cx.putImageData(D, 0, 0);
  // bóng của vải đổ xuống người
  const out = document.createElement('canvas'); out.width = W; out.height = H; const x = out.getContext('2d');
  const sil = document.createElement('canvas'); sil.width = W; sil.height = H; const z = sil.getContext('2d'); z.fillStyle = '#2a1016'; for (const [ox, oy, al] of [[0, 2, .16], [1, 4, .12], [2, 6, .09], [3, 9, .06], [-1, 5, .06]]) { z.globalAlpha = al; const t = document.createElement('canvas'); t.width = W; t.height = H; const q = t.getContext('2d'); q.drawImage(cv, ox * Q, oy * Q); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#2a1016'; q.fillRect(0, 0, W, H); z.drawImage(t, 0, 0); }
  z.globalAlpha = 1; z.globalCompositeOperation = 'destination-in'; z.drawImage(ART[g].im, -ax * Q, -ay * Q, 600 * Q, 800 * Q); x.drawImage(sil, 0, 0); x.drawImage(cv, 0, 0);
  return { reshaped: f.reshaped, el: out, clean: cv, img: out.toDataURL('image/png'), at: { x: (ax + W / Q / 2), y: (ay + H / Q / 2), s: 1 / Q } };
}
const WARP = { top: 1, outer: 1, dress: 1, bottom: 1 };
// phiên bản đang mặc của một món: đã uốn theo người, hoặc ảnh phẳng với giày và phụ kiện
function worn(it, g = st.g) {
  it.v ||= {}; if (it.v[g]) return it.v[g];
  let v;
  if (WARP[it.cat] && !it.flat) { try { const q = warp(it, g); v = { reshaped: q.reshaped, el: q.el, img: q.img, at: q.at, m: scan(q.clean, q.clean.width, q.clean.height) }; } catch (e) { console.error(e); } }
  return it.v[g] = v || { el: it.el, img: it.img, m: it.m, at: flatFit(it, g) };
}
