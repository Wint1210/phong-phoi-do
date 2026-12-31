// Áo tay dài chụp trải phẳng: tay áo nằm sát thân nên phải tìm khe giữa tay và thân, rồi ướm từng ống tay theo cánh tay ma-nơ-canh.
class LongSleeves {
  // o: đường viền từ outline(). Trả về null nếu không phải áo tay dài
  static find(o) {
    const { rows: R, H, y0 } = o; let side = [0, 1].map(d => {
      // các hàng có mảnh tay áo rời khỏi mảnh thân
      const hit = []; for (let i = H * .2 | 0; i < R.length; i++) { const r = R[i]; if (!r) continue; const q = d ? r.runs.find(z => z[0] >= r.r) : r.runs.filter(z => z[1] <= r.l).pop(); if (q && q[1] - q[0] > 3) hit.push({ i, e: d ? r.r : r.l, g: d ? q[0] : q[1] }); }
      // lấy đoạn liền nhau dài nhất, vì tay áo có thể có nếp hở nhỏ ở chỗ khác
      let best = [], cur = []; for (const h of hit) { if (cur.length && h.i - cur[cur.length - 1].i > 3) cur = []; cur.push(h); if (cur.length > best.length) best = cur; }
      return best.length >= Math.max(3, H * .02) ? best : null;
    });
    if (!side[0] || !side[1]) side = LongSleeves.cuffs(o);
    if (!side) return null;
    const e = side.map(s => median(s.map(h => h.e))), T = e[1] - e[0], end = Math.max(...side.map(s => s[s.length - 1].i));
    if (T < .3 * o.BW || T > .85 * o.BW || end < H * .6) return null;
    const me = new LongSleeves(); Object.assign(me, { o, T, c: (e[0] + e[1]) / 2, side: side.map(s => ({ from: s[0].i, edge: s[0].e, gap: new Map(s.map(h => [h.i, h])), last: s[s.length - 1] })), y0 });
    const tp = x => o.top[Math.max(0, Math.min(o.top.length - 1, Math.round(x)))];
    me.sh = [-1, 1].map(d => ({ x: me.c + d * .47 * T, y: tp(me.c + d * .47 * T) })); me.arms = [0, 1].map(d => me.arm(d));
    return me.arms.every(Boolean) ? me : null;
  }

  // Tay áo dính liền thân suốt chiều dài, chỉ hai cổ tay thò xuống dưới gấu: thân áo là khoảng trống giữa hai cổ tay
  static cuffs({ rows: R, H, BW, c }) {
    const hit = [[], []];
    for (let i = H * .8 | 0; i < R.length; i++) { const q = R[i]?.runs; if (q?.length !== 2 || q[0][1] > c || q[1][0] < c || q.some(z => z[1] - z[0] > .35 * BW || z[1] - z[0] < 4)) continue; hit[0].push({ i, e: q[0][1], g: q[0][1] }); hit[1].push({ i, e: q[1][0], g: q[1][0] }); }
    return hit[0].length >= Math.max(3, H * .03) ? hit : null;
  }

  // Ranh giới giữa thân và tay ở hàng i: phía trên khe là đường may nách, từ khe trở xuống là giữa khe
  seam(d, i) {
    const s = this.side[d], g = s.gap.get(i); if (g) return (g.e + g.g) / 2; if (i > s.from) return i > s.last.i ? s.last.e : s.edge;
    const a = this.sh[d], k = Math.max(0, Math.min(1, (i - (a.y - this.y0)) / Math.max(1, s.from - (a.y - this.y0)))); return a.x + (s.edge - a.x) * k;
  }
  // Mép thân áo, bỏ tay
  get body() {
    return this.o.rows.map((r, i) => { if (!r) return r; const l = Math.max(r.L, this.seam(0, i)), q = Math.min(r.R, this.seam(1, i)); return i > this.side[0].last.i && i > this.side[1].last.i ? { ...r, L: r.l, R: r.r } : { l, r: q, L: l, R: q, runs: [[l, q]] }; });
  }

  // Trục ống tay: từ vai tới cổ tay áo, kèm tâm và nửa bề rộng theo từng đoạn
  arm(d) {
    const sg = d ? 1 : -1, P = { x: this.sh[d].x, y: this.sh[d].y + .06 * this.T }, pts = [];
    this.o.rows.forEach((r, i) => { if (!r || i > this.side[d].last.i + this.o.H * .25) return; const m = this.seam(d, i); for (const [l, q] of r.runs) for (let x = l; x < q; x++) if ((x - m) * sg > 0) { if (i > this.side[d].last.i && x >= r.l && x < r.r) continue; pts.push([x, i + this.y0]); } });
    if (pts.length < 40) return null;
    const far = pts.map(p => Math.hypot(p[0] - P.x, p[1] - P.y)), cut = pct(far, .93), tip = pts.filter((_, i) => far[i] >= cut), C = { x: median(tip.map(p => p[0])), y: median(tip.map(p => p[1])) };
    const len = Math.hypot(C.x - P.x, C.y - P.y) || 1, ax = (C.x - P.x) / len, ay = (C.y - P.y) / len, N = 14, bin = Array.from({ length: N + 1 }, () => []);
    const at = (x, y) => [((x - P.x) * ax + (y - P.y) * ay) / len, ((x - P.x) * ay - (y - P.y) * ax) * sg];     // t dọc ống tay, w ra ngoài
    for (const [x, y] of pts) { const [t, w] = at(x, y); if (t > -.05 && t < 1.12) bin[Math.max(0, Math.min(N, Math.round(t * N)))].push(w); }
    let mid = bin.map(b => b.length ? (pct(b, .02) + pct(b, .98)) / 2 : null), half = bin.map(b => b.length ? Math.max(2, (pct(b, .98) - pct(b, .02)) / 2) : null);
    const fill = q => { for (let i = 1; i <= N; i++) q[i] ??= q[i - 1]; for (let i = N - 1; i >= 0; i--) q[i] ??= q[i + 1]; return q.map((_, i) => (q[Math.max(0, i - 1)] + q[i] * 2 + q[Math.min(N, i + 1)]) / 4); };
    mid = fill(mid); half = fill(half);
    const pick = (q, t) => { const k = Math.max(0, Math.min(N - .001, t * N)), i = k | 0; return q[i] + (q[i + 1] - q[i]) * (k - i); };
    return { len, at, mid: t => pick(mid, t), half: t => pick(half, t) };
  }

  // Ghép phép uốn thân áo `base` với phép uốn ống tay theo cánh tay
  wrap(base, B, s, sy) {
    const back = B.arm.findIndex((a, i) => i && a[0] < B.arm[i - 1][0]), wrist = B.arm[back > 0 ? back - 1 : B.arm.length - 1][0] + 5;
    const plan = this.arms.map((A, d) => { const y0 = base(this.sh[d].x, this.sh[d].y + .06 * this.T)[1], full = wrist - y0, nat = A.len * sy; return { A, y0, len: nat > full * .7 ? full : nat }; });
    const seams = [0, 1].map(d => this.o.rows.map((_, i) => this.seam(d, i))), last = this.o.rows.length - 1;
    // điểm (u, v) thuộc ống tay nào: 0, 1, hoặc -1 nếu là thân áo
    const owner = (u, v) => { const i = Math.max(0, Math.min(last, Math.round(v - this.y0))), d = u < this.c ? 0 : 1; return (u - seams[d][i]) * (d ? 1 : -1) > 0 && (i <= this.side[d].last.i || this.beyond(d, u)) ? d : -1; };
    const along = d => (u, v) => {
      const p = base(u, v), sg = d ? 1 : -1, { A, y0, len } = plan[d], [t, w] = A.at(u, v), y = y0 + t * len, cx = lerpT(B.arm, y, 1), hw = lerpT(B.arm, y, 2) + 4, h = A.half(t), z = Math.max(Math.min(s, hw * 1.75 / h), hw / h), q = ss(-.14, .12, t);
      return [p[0] + (300 + sg * (cx + (w - A.mid(t)) * z) - p[0]) * q, p[1] + (y - p[1]) * q, t];
    };
    // đầu vai áo phải trùm lên vai người: kéo mép trên của ống tay lên sát đường vai
    const sleeve = d => { const f = along(d); return (u, v) => { const [x, y, t] = f(u, v), i = Math.max(0, Math.min(this.o.top.length - 1, Math.round(u))), e = f(u, this.o.top[i]), gap = Math.max(0, Math.min(15, e[1] - bodyTop(B, e[0] - 300) + 3)); return [x, y - gap * (1 - ss(0, .35, t)) * (1 - ss(.1, .4, e[2])), 1]; }; };
    // thân và từng ống tay là lưới riêng, tay vẽ sau nên nằm đè lên thân
    base.pieces = [[base, (u, v) => owner(u, v) < 0], [sleeve(0), (u, v) => owner(u, v) === 0], [sleeve(1), (u, v) => owner(u, v) === 1]]; return base;
  }
  beyond(d, u) { const g = this.side[d].last; return d ? u >= (g.e + g.g) / 2 : u <= (g.e + g.g) / 2; }
}

// Áo có mũ đang trùm lên: phần mũ nằm trên vai, không được tính là vai
class Hood {
  static find(o, T, c) {
    const { rows: R, H, y0 } = o, i = R.findIndex(r => r && r.R - r.L >= .9 * T); if (i < H * .2 || i > H * .6) return null;
    const top = R.slice(0, i).filter(Boolean); if (top.filter(r => r.runs.length > 1).length < top.length * .3 || median(top.map(r => r.R - r.L)) > .66 * T) return null;  // mũ trùm thì có khoảng hở cho khuôn mặt
    const me = new Hood(); me.y = y0 + i; me.h = i; me.c = c; me.cx = median(R.slice(H * .03 | 0, i * .7 | 0).filter(Boolean).map(r => (r.L + r.R) / 2)); return me;
  }
  // Người mẫu nghiêng đầu thì kéo mũ về giữa
  shift(v) { return (this.c - this.cx) * ss(0, 1, (this.y - v) / (.5 * this.h)); }
}
