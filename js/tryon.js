// Ảnh chất lượng cao: gửi set đang phối tới máy chủ AI trên máy này (vton/server.py), mỗi lượt mặc thêm một phần.

// Nói chuyện với máy chủ. Đổi máy chủ hay đổi cách gọi thì chỉ sửa lớp này.
class TryOnServer {
  static URL = 'http://127.0.0.1:8000';
  static APP = 'http://localhost:3000';          // máy chủ chỉ nhận yêu cầu từ địa chỉ này
  static WAIT = 5 * 60000;                       // lâu nhất cho một lượt, kể cả lúc xếp hàng

  async ready() {
    if (location.origin !== TryOnServer.APP) return false;
    try { const r = await fetch(TryOnServer.URL + '/health', { signal: AbortSignal.timeout(3000) }); return r.ok && !!(await r.json()).ready; } catch { return false; }
  }
  async wear(step, signal) {
    const over = AbortSignal.timeout(TryOnServer.WAIT); let r;
    try {
      r = await fetch(TryOnServer.URL + '/tryon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(step), signal: AbortSignal.any([signal, over]) });
      if (r.ok) { const { image } = await r.json(); if (/^data:image\/(png|jpeg|webp);base64,/.test(image)) return image; }
    } catch (e) {
      if (signal.aborted) throw e;
      throw new Error(over.aborted ? 'Máy chủ AI chạy quá lâu.' : 'Mất kết nối với máy chủ AI. Xem máy chủ còn chạy không.');
    }
    throw new Error(r.status === 503 ? 'Card đồ hoạ thiếu bộ nhớ. Đóng bớt ứng dụng rồi thử lại.' : 'Máy chủ AI không vẽ được món này.');
  }
}

// Một lượt mặc: gửi ảnh gốc của món đồ, chưa uốn theo người. `at.now` là ảnh đang có, `at.base` là ảnh ngay trước đó.
class TryOnStep {
  static SIZE = 1024;
  constructor(category, w) { this.category = category; this.w = w; this.name = byId(w.id).name; }
  garment() { const { el, m } = byId(this.w.id); return TryOnStep.png(el, m); }
  async run(server, at, signal) { const now = await server.wear({ person: at.now, garment: this.garment(), category: this.category }, signal); return { base: at.now, now }; }
  // Cắt vùng có hình của ảnh `im` thành PNG
  static png(im, { x0, y0, x1, y1 }) {
    const w = x1 - x0, h = y1 - y0, k = Math.min(1, TryOnStep.SIZE / Math.max(w, h)), c = Layers.sheet(Math.round(w * k), Math.round(h * k)), z = c.getContext('2d');
    z.imageSmoothingQuality = 'high'; z.drawImage(im, x0, y0, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/png');
  }
}

// Áo khoác mặc ngoài áo hoặc đầm. Mô hình chỉ vẽ được một áo mỗi lượt, mặc thêm là mất áo trong.
// Vì vậy gửi áo khoác kèm áo trong tô một màu phông, rồi thay chỗ màu phông bằng áo trong đã vẽ ở lượt trước.
class JacketStep extends TryOnStep {
  // Màu phông: `of` đo mức ám màu phông, `clean` gỡ phần ám đó khỏi mép áo khoác
  static KEYS = [
    { css: '#00c853', of: (r, g, b) => g - Math.max(r, b), clean: (r, g, b) => [r, Math.min(g, Math.max(r, b)), b] },
    { css: '#e600c8', of: (r, g, b) => Math.min(r, b) - g, clean: (r, g, b) => [Math.min(r, g), g, Math.min(b, g)] },
  ];
  constructor(inner, w, g) { super(byId(inner.id).cat === 'dress' ? 'one-pieces' : 'tops', w); this.inner = inner; this.g = g; }
  async run(server, at, signal) {
    const key = this.key(), r = await server.wear({ person: at.base, garment: this.garment(key), category: this.category }, signal);
    return { base: at.now, now: await this.merge(r, at, key) };
  }
  // Vẽ một món vào khung 600 × 800
  static place(x, { w, v, el }) { x.save(); x.translate(w.x, w.y); x.rotate(w.r * Math.PI / 180); x.scale(w.s * w.f, w.s); x.drawImage(el, -v.m.W / 2, -v.m.H / 2, v.m.W, v.m.H); x.restore(); }
  // Chọn màu phông ít trùng với áo khoác nhất
  key() {
    const c = Layers.sheet(80, 80), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(byId(this.w.id).el, 0, 0, 80, 80); const d = x.getImageData(0, 0, 80, 80).data;
    const hits = k => { let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 90 && k.of(d[i], d[i + 1], d[i + 2]) > 15) n++; return n; };
    return JacketStep.KEYS.reduce((a, b) => hits(b) < hits(a) ? b : a);
  }
  layers() { return Layers.of({ g: this.g, wear: [this.inner, this.w] }); }
  garment(key) {
    const c = Layers.sheet(1200, 1600), x = c.getContext('2d'), [inner, outer] = this.layers(); x.scale(2, 2);
    JacketStep.place(x, inner); x.globalCompositeOperation = 'source-in'; x.fillStyle = key.css; x.fillRect(0, 0, 600, 800);
    x.globalCompositeOperation = 'source-over'; JacketStep.place(x, outer);
    return TryOnStep.png(c, scan(c, c.width, c.height));
  }
  // Khoảng hở cổ: chỗ áo trong lộ ra giữa hai ve áo khoác, phần trên ngực
  neck(W, H) {
    const x = Layers.sheet(W, H).getContext('2d', { willReadFrequently: true }), b = BODY[this.g], r = b.torso[0][1] + 14, [inner, outer] = this.layers();
    x.scale(W / 600, H / 800); x.beginPath(); x.rect(300 - r, 0, r * 2, b.chestY); x.clip();
    JacketStep.place(x, inner); x.globalCompositeOperation = 'destination-out'; JacketStep.place(x, outer);
    return x.getImageData(0, 0, W, H).data;
  }
  async merge(result, { now, base }, key) {
    const ims = await Promise.all([result, now, base].map(openImg)), W = ims[0].naturalWidth, H = ims[0].naturalHeight, neck = this.neck(W, H);
    const xs = ims.map(im => { const x = Layers.sheet(W, H).getContext('2d', { willReadFrequently: true }); x.fillStyle = '#eceaeb'; x.fillRect(0, 0, W, H); x.drawImage(im, 0, 0, W, H); return x; });
    const px = xs.map(x => x.getImageData(0, 0, W, H)), [d, under, bare] = px.map(p => p.data), gap = (m, n, i) => Math.abs(m[i] - n[i]) + Math.abs(m[i + 1] - n[i + 1]) + Math.abs(m[i + 2] - n[i + 2]);
    const lit = []; for (let i = 0; i < d.length; i += 4) if (key.of(d[i], d[i + 1], d[i + 2]) > 60) lit.push(Math.max(d[i], d[i + 1], d[i + 2]));
    const bright = lit.sort((m, n) => m - n)[lit.length * .7 | 0] || 255;
    for (let i = 0; i < d.length; i += 4) {
      const c = [d[i], d[i + 1], d[i + 2]], top = Math.max(...c) || 1, open = neck[i + 3] > 200, tint = key.of(...c) / top;
      const cloth = open ? clamp((tint - .015) / .06, 0, 1) : clamp((tint - .08) / .3, 0, 1);   // ở khoảng hở cổ, ám nhẹ cũng là áo trong
      // mô hình hay khoét cổ áo trong sâu hơn thật: chỗ đáng lẽ là áo trong mà lại lộ ma-nơ-canh
      const hole = open && gap(under, bare, i) > 60 ? 1 - clamp((gap(d, bare, i) - 40) / 60, 0, 1) : 0, t = Math.max(cloth, hole); if (!t) continue;
      const shade = cloth > hole && tint > .5 ? clamp(top / bright, .55, 1) : 1, own = key.clean(...c);   // giữ bóng áo khoác đổ lên áo trong
      for (let j = 0; j < 3; j++) d[i + j] = own[j] * (1 - t) + under[i + j] * shade * t;
    }
    xs[0].putImageData(px[0], 0, 0); return xs[0].canvas.toDataURL('image/png');
  }
}

// Chia một set thành các lượt mặc, từ trong ra ngoài. Giày và phụ kiện thì mô hình chưa vẽ được.
class TryOnPlan {
  constructor({ g, wear }) {
    this.g = g; const worn = wear.filter(w => byId(w.id)?.el).map(w => ({ ...w })), of = c => worn.find(w => byId(w.id).cat === c);
    const bottom = of('bottom'), inner = of('dress') || of('top'), outer = of('outer');
    this.steps = [bottom && new TryOnStep('bottoms', bottom), inner && new TryOnStep(byId(inner.id).cat === 'dress' ? 'one-pieces' : 'tops', inner), outer && (inner ? new JacketStep(inner, outer, g) : new TryOnStep('tops', outer))].filter(Boolean);
    this.skipped = worn.map(w => byId(w.id)).filter(i => i.cat === 'shoes' || i.cat === 'acc').map(i => i.name);
  }
  start() { const im = ART[this.g].im, now = TryOnStep.png(im, { x0: 0, y0: 0, x1: im.naturalWidth, y1: im.naturalHeight }); return { base: now, now }; }
}

// Phần "Ảnh chất lượng cao" trong cửa sổ "AI mặc thử". Máy chủ tắt thì phần này ẩn đi.
class TryOnPanel {
  static CHECK = 5000;                           // cửa sổ đang mở thì bấy lâu hỏi máy chủ một lần
  constructor(server) {
    this.server = server; this.on = false; this.job = null; this.pic = '';
    $('hqgo').onclick = () => this.run(); $('hqstop').onclick = () => this.job?.abort();
    $('hqdl').onclick = async () => saveFile('anh-mac-thu.png', await (await fetch(this.pic)).blob());
    $('ad').addEventListener('close', () => clearTimeout(this.timer));
  }
  // Gọi mỗi khi cửa sổ mở ra
  async open() {
    clearTimeout(this.timer); this.draw();
    if (!this.job) this.on = await this.server.ready();
    this.draw(); if ($('ad').open) { clearTimeout(this.timer); this.timer = setTimeout(() => this.open(), TryOnPanel.CHECK); }
  }
  draw() {
    const busy = !!this.job;
    $('hq').hidden = !this.on && !busy && !this.pic && !$('hqsay').textContent;
    $('hqgo').hidden = busy || !this.on; $('hqstop').hidden = $('hqprog').hidden = !busy; $('hqout').hidden = !this.pic;
  }
  say(s) { $('hqsay').textContent = s; }
  async run() {
    const plan = new TryOnPlan(st), n = plan.steps.length; if (this.job) return;
    if (!n) return this.say('Set này chỉ có giày hoặc phụ kiện, AI chưa vẽ được. Hãy mặc thêm áo, quần hoặc đầm.');
    const job = this.job = new AbortController(), worn = [], bar = $('hqprog').firstElementChild; let at = plan.start();
    this.pic = ''; bar.style.width = '4%'; this.draw();
    try {
      for (const [i, s] of plan.steps.entries()) {
        this.say(`Đang mặc ${s.name} (${i + 1}/${n}). Còn khoảng ${n - i} phút, bạn cứ đóng cửa sổ này và phối đồ tiếp.`);
        at = await s.run(this.server, at, job.signal);
        worn.push(s.name); this.show(at.now, worn); bar.style.width = (i + 1) / n * 100 + '%';
      }
      this.say(plan.skipped.length ? `Xong. AI chưa vẽ được giày và phụ kiện, nên ảnh thiếu: ${plan.skipped.join(', ')}.` : 'Xong.');
      if ($('ad').open) $('hqout').scrollIntoView({ block: 'nearest' }); else toast('Ảnh chất lượng cao đã xong. Bấm “AI mặc thử” để xem.');
    } catch (e) {
      const stop = job.signal.aborted; if (!stop) console.error(e);
      this.say((stop ? 'Đã dừng.' : e.message) + (worn.length ? ' Ảnh dưới đây mới mặc được một phần.' : ''));
      if (!stop && !$('ad').open) toast('Chưa tạo xong ảnh chất lượng cao. Bấm “AI mặc thử” để xem lý do.');
    }
    this.job = null; this.on = await this.server.ready(); this.draw();
  }
  show(img, worn) { this.pic = $('hqpic').src = img; $('hqpic').alt = $('hqcap').textContent = 'Đang mặc: ' + worn.join(', '); this.draw(); }
}
const tryOn = new TryOnPanel(new TryOnServer());
