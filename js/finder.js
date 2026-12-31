// Tìm món đồ trong ảnh: hỏi AI, nhìn lại lần hai khi AI phân vân, rồi chọn cách cắt hợp với từng kiểu ảnh.

// Gọi mô hình AI trong worker. Mỗi lần hỏi trả về một Promise.
class Eyes {
  constructor() { this.worker = null; this.line = Promise.resolve(); }

  // Mở worker thẳng từ file; nơi nào trình duyệt cấm (trang nằm trong khung cách ly) thì mở qua blob với địa chỉ tuyệt đối
  static async open(viaBlob) {
    const url = new URL('ai/worker.js', location.href).href;
    if (!viaBlob) try { return new Worker(url); } catch { /* thử cách dưới */ }
    const t = await (await fetch(url)).text();
    return new Worker(URL.createObjectURL(new Blob([`self.BASE=${JSON.stringify(url)};\n`, t], { type: 'text/javascript' })));
  }

  // on: { progress(0..1), stage(), live() }. Mỗi lúc chỉ hỏi một câu, kẻo kết quả của ảnh trước rơi vào ảnh sau.
  // live() trả về false nghĩa là người dùng đã sang ảnh khác, khỏi hỏi nữa
  ask(kind, rgba, on = {}) {
    const job = this.line.then(() => { if (on.live && !on.live()) throw new Error('đã sang ảnh khác'); return this.run(kind, rgba, on); });
    this.line = job.catch(() => {}); return job;
  }
  async run(kind, rgba, on, viaBlob = false) {
    const fresh = !this.worker; this.worker ||= await Eyes.open(viaBlob); const w = this.worker; let talked = false;
    try {
      return await new Promise((ok, no) => {
        w.onerror = () => no(new Error('worker'));
        w.onmessage = ({ data: d }) => { talked = true; if (d.error) no(new Error(d.error)); else if (d.progress) on.progress?.(d.progress); else if (d.stage) on.stage?.(); else ok(d); };
        w.postMessage({ kind, rgba });
      });
    } catch (e) {
      w.terminate(); if (this.worker === w) this.worker = null;
      if (fresh && !talked && !viaBlob) return this.run(kind, rgba, on, true);
      throw e;
    }
  }
}

// Một lần AI nhìn vào khung vuông `box` { x, y, s } của ảnh gốc
class Look {
  constructor(d, box, w, h) { this.d = d; this.box = box; this.w = w; this.h = h; this.memo = {}; }

  // Đưa kết quả về đúng khổ ảnh gốc
  project(a) {
    const n = this.d.n, c = new Mask(a, n, n).toCanvas(), o = canvas(this.w, this.h), x = o.getContext('2d'), { x: bx, y: by, s } = this.box;
    x.imageSmoothingQuality = 'high'; x.drawImage(c, bx, by, s, s); return Mask.fromCanvas(o, this.w, this.h);
  }
  part(k) { return this.memo[k] ||= this.project(clean(this.d.parts[k], this.d.n)); }
  // Mọi thứ AI cho là quần áo, dù chưa biết là loại nào
  get any() { return this.memo.any ||= this.project(this.sum()); }
  sum() { const { top, bottom, dress } = this.d.parts; return top.map((v, i) => Math.min(255, v + bottom[i] + dress[i])); }

  // AI chắc tới đâu: phần nhận rõ một loại trên toàn bộ phần có nghi ngờ là quần áo
  get sure() {
    const { top, bottom, dress } = this.d.parts, s = this.sum(); let n = 0, t = 0;
    for (let i = 0; i < s.length; i++) if (s[i] > 25) { t++; if (Math.max(top[i], bottom[i], dress[i]) > 150) n++; }
    return t ? n / t : 0;
  }
  // Rộng hơn dài thì là áo, không phải đầm: gộp phần AI gọi là đầm vào áo
  squat() {
    const { parts: p, area: a } = this.d, b = this.bounds(128); if (!b || a.dress < a.top || a.dress < a.bottom || (b.y1 - b.y0) / (b.x1 - b.x0) >= 1.1) return;
    p.top = p.top.map((v, i) => Math.min(255, v + p.dress[i])); p.dress = p.dress.map(() => 0); a.top += a.dress; a.dress = 0; this.memo = {};
  }
  // Khung chứa phần nghi là quần áo, theo điểm ảnh gốc; null nếu không có
  bounds(min = 20) {
    const n = this.d.n, s = this.sum(), k = this.box.s / n; let a = n, b = -1, c = n, d = -1;
    for (let i = 0; i < s.length; i++) if (s[i] > min) { const x = i % n, y = i / n | 0; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; }
    return b < 0 ? null : { x0: this.box.x + a * k, x1: this.box.x + (b + 1) * k, y0: this.box.y + c * k, y1: this.box.y + (d + 1) * k };
  }
  // Diện tích từng loại theo ảnh gốc, 0 tới 1
  get area() { const k = this.box.s ** 2 / (this.w * this.h); return Object.fromEntries(Object.entries(this.d.area).map(([p, v]) => [p, v * k])); }
}

class GarmentFinder {
  static SEEN = .015;

  // plain: { d, bg } khi ảnh có nền trơn, null nếu không
  constructor(src, eyes, plain) { this.src = src; this.eyes = eyes; this.plain = plain; this.w = src.width; this.h = src.height; this.unit = Math.max(this.w, this.h) / 512; this.object = null; this.floods = {}; }

  shot(box, n) {
    const c = canvas(n, n), x = c.getContext('2d', { willReadFrequently: true }), k = n / box.s; x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n);
    x.drawImage(this.src, -box.x * k, -box.y * k, this.w * k, this.h * k); return x.getImageData(0, 0, n, n).data;
  }
  square({ x0, x1, y0, y1 }, pad) { const s = Math.max(x1 - x0, y1 - y0) * pad; return { x: (x0 + x1 - s) / 2, y: (y0 + y1 - s) / 2, s }; }
  get whole() { return this.square({ x0: 0, x1: this.w, y0: 0, y1: this.h }, 1); }
  async look(box, on) { return new Look(await this.eyes.ask('cloth', this.shot(box, 512), on), box, this.w, this.h); }

  // Trả về false nếu không thấy quần áo
  async run(want, on) {
    let see = this.see = await this.look(this.whole, on); const first = see, b = see.bounds(); this.soft = b;
    if (!b || (b.x1 - b.x0) * (b.y1 - b.y0) < .01 * this.w * this.h) return false;
    const side = Math.max(b.x1 - b.x0, b.y1 - b.y0) / this.whole.s;
    if (see.sure < .85 || side < .6) {                          // phân vân hoặc món đồ nhỏ quá: phóng to rồi nhìn lại
      on.again?.(); const near = await this.look(this.square(b, 1.25), on), seen = l => Math.max(...Object.values(l.area)) * l.sure;
      if (seen(near) >= seen(see) * .9) see = this.see = near;
    }
    see.squat(); const kind = this.choose(want); if (see.area[kind] < GarmentFinder.SEEN && !this.plain) return false;
    if (kind === 'top') await this.splitSet(on);                // áo và quần cùng màu bị gộp làm một
    // Đầm trên nền phức tạp mà AI phân vân: lấy cả vật thể rồi bỏ cổ, chân đế của ma-nơ-canh cửa hàng
    if (kind === 'dress' && !this.plain && first.sure < .85) { on.again?.(); this.object = await this.thing(on); }
    return true;
  }

  // Tách cả vật thể khỏi nền bằng mô hình thứ hai
  async thing(on) { const d = await this.eyes.ask('bg', this.shot(this.whole, 1024), on); return new Look(d, this.whole, this.w, this.h).project(d.mask.map(v => (v - 70) * 1.8)); }

  get area() { return this.see.area; }
  get seen() { return Object.entries(this.area).filter(p => p[1] > GarmentFinder.SEEN).sort((p, q) => q[1] - p[1]).map(p => p[0]); }
  choose(want) {
    const a = this.area, k = want && a[want] > GarmentFinder.SEEN ? want : Object.keys(a).sort((p, q) => a[q] - a[p])[0];
    return k;
  }

  // ---------- Áo dài quá mức so với bề ngang: gồm cả quần cùng màu. Tìm đường gấu áo rồi cắt ở đó ----------
  async splitSet(on) {
    const b = this.see.bounds(128); if (!b || (b.y1 - b.y0) / (b.x1 - b.x0) < 2.1) return;
    const hem = this.hem(b); if (!hem) return; on.again?.();
    const near = await this.look(this.square({ ...b, y1: hem.y }, 1.15), on); if (near.area.top > GarmentFinder.SEEN) { this.see = near; this.cutAt = hem; }
  }
  // Đường gấu áo: cung hơi võng, ở khoảng giữa người, nơi độ sáng đổi rõ nhất theo chiều dọc
  hem(b) {
    const g = this.src.getContext('2d').getImageData(0, 0, this.w, this.h).data, m = this.see.any, H = b.y1 - b.y0, lum = (x, y) => { const i = (y * this.w + x) * 4; return g[i] * .3 + g[i + 1] * .59 + g[i + 2] * .11; }, u = Math.max(1, Math.round(this.unit * 1.5));
    let best = null;
    for (let y = b.y0 + H * .34 | 0; y < b.y0 + H * .62; y++) {
      let l = -1, r = -1; for (let x = Math.max(0, b.x0 | 0); x < Math.min(this.w, b.x1); x++) if (m.on(y * this.w + x)) { if (l < 0) l = x; r = x; } if (r - l < 20) continue;
      const c = (l + r) / 2, half = (r - l) / 2 * .72;
      for (let sag = 0; sag <= H * .06; sag += H * .01) {
        let t = 0, n = 0; for (let e = -1; e <= 1; e += .04) { const x = Math.round(c + e * half), yy = Math.round(y + sag * (1 - e * e)); if (yy + 2 * u >= this.h) continue; let up = 0, dn = 0; for (let j = 1; j <= u; j++) { up += lum(x, yy - j); dn += lum(x, yy + j); } t += Math.min(25, Math.abs(up - dn) / u); n++; }
        if (n && (!best || t / n > best.v)) best = { v: t / n, y: y + sag, sag, c, half };
      }
    }
    return best;
  }

  // ---------- Cắt món đồ loại k, trả về canvas mặt nạ ----------
  cut(k) {
    this.single = false; const own = this.plain && this.fromPlain(k); if (own) return own;
    if (k === 'dress' && this.object) return this.fromObject();
    const m = this.see.part(k), a = new Uint8ClampedArray(m.a.length); for (let i = 0; i < a.length; i++) a[i] = (m.a[i] - 118) * 5;
    let out = new Mask(a, this.w, this.h); if (this.cutAt && k === 'top') out = this.above(out);
    const fl = this.plain && this.flood(42); if (fl && fl.covers(out.core(this.r(5))) > .93) out = out.within(fl);
    return out.toCanvas();
  }
  r(v) { return Math.max(1, Math.round(v * this.unit)); }
  above(m) { const { y, sag, c, half } = this.cutAt; return new Mask(m.a.map((v, i) => { const e = Math.min(1.3, Math.abs(i % this.w - c) / half); return (i / this.w | 0) > y - sag * e * e ? 0 : v; }), this.w, this.h); }

  flood(tol) { return this.floods[tol] ||= Mask.fromCanvas(floodMask(this.plain.d, this.plain.bg, tol), this.w, this.h); }
  // Ảnh chụp riêng một món trên nền trơn: viền của phép xoá nền sắc hơn viền AI. Không phải ảnh như vậy thì trả về null
  fromPlain(k) {
    const any = this.see.any, core = any.core(this.r(5));
    // Xoá nền ăn vào món đồ thì làm lại với ngưỡng màu chặt hơn
    for (const tol of [42, 24, 12]) {
      const fl = this.flood(tol); if (fl.covers(core) < .93) continue;
      let keep = this.unshade(fl, any).touching(any); if (!this.alone(keep, k)) return null;
      // Ngưỡng chặt giữ lại cả bóng đổ. Phần nằm ngoài viền AI: dải mỏng là bóng thì bỏ, mảng dày là vải AI bỏ sót thì giữ
      if (tol < 42) { const near = any.grow(this.r(1)), rest = keep.without(near); keep = keep.within(near).plus(rest.core(this.r(4)).grow(this.r(5)).within(rest)); }
      this.single = true; return keep.plus(core).closed(this.r(4)).within(any.stretch(3)).plus(keep).toCanvas(); // vá lỗ thủng và nét chữ in trùng màu nền
    }
    return null;
  }
  // Bỏ bóng đổ: cùng sắc với nền nhưng tối hơn, và AI không cho là quần áo
  unshade(fl, any) {
    const { d: { data: p }, bg: { m } } = this.plain;
    return new Mask(fl.a.map((v, i) => { if (!v || any.a[i] > 60) return v; const q = [0, 1, 2].map(c => p[i * 4 + c] / Math.max(1, m[c])), hi = Math.max(...q), lo = Math.min(...q); return lo > .5 && hi - lo < .07 ? 0 : v; }), this.w, this.h);
  }
  // Vùng này chỉ có một món: không có da người ngoài phần quần áo, không lẫn món loại khác
  alone(keep, k) {
    const p = this.plain.d.data, any = this.see.any, oth = Object.keys(PNAME).filter(q => q !== k).map(q => this.see.part(q)); let n = 0, skin = 0, mix = 0;
    for (let i = 0; i < keep.a.length; i += 3) {
      if (!keep.on(i)) continue; n++; if (oth.some(o => o.a[i] > 215)) mix++; if (any.a[i] > 90) continue;
      const R = p[i * 4], G = p[i * 4 + 1], B = p[i * 4 + 2], cb = 128 - .169 * R - .331 * G + .5 * B, cr = 128 + .5 * R - .419 * G - .081 * B; if (R > 95 && G > 60 && B > 40 && cb > 80 && cb < 126 && cr > 136 && cr < 172) skin++;
    }
    return n && skin / n < .012 && mix / n < .12;
  }

  fromObject() {
    const { w, h } = this, top = this.soft.y0 - this.r(3), o = this.object, wid = [], a = o.a.slice();
    for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) { const i = y * w + x; if (y < top) a[i] = 0; if (a[i] > 127) n++; } wid.push(n); }
    const max = Math.max(...wid); let end = h - 1; while (end > 0 && wid[end] < max * .45) end--;                 // chân đế mảnh ở dưới
    for (let i = (end + 1) * w; i < a.length; i++) a[i] = 0;
    const m = new Mask(a, w, h); return m.touching(this.see.any, .02).toCanvas();
  }
}
