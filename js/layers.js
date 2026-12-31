// Xếp các món đang mặc thành từng lớp như ngoài đời: áo khoác che phần áo trong nằm dưới nó, lớp trên đổ bóng xuống lớp dưới.
// Mỗi món vẫn là một ảnh riêng để kéo thả được; ở đây chỉ cắt và đổ bóng lên bản sao của ảnh đó.
class Layers {
  static INNER = new Set(['top', 'dress']);   // nằm trong áo khoác
  static cache = new Map();
  static LIMIT = 24;
  static sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // Trả các món theo thứ tự vẽ: [{ w, v, el, img }]
  static of({ g, wear }) { return new Layers(g, wear).pieces(); }

  constructor(g, wear) {
    this.body = BODY[g]; this.g = g;
    this.list = wear.map(w => ({ w, it: byId(w.id) })).filter(p => p.it?.m).map(p => ({ ...p, v: worn(p.it, g) }));
  }

  pieces() {
    return this.list.map((p, i) => {
      const above = this.list.slice(i + 1).filter(q => q.it.cat !== 'acc');
      if (p.it.cat === 'acc' || !above.length) return { w: p.w, v: p.v, el: p.v.el, img: p.v.img };
      const key = [this.g, ...[p, ...above].map(q => this.stamp(q))].join('|');
      let c = Layers.cache.get(key);
      if (!c) {
        const el = this.compose(p, above); c = { el, img: el.toDataURL('image/png') };
        Layers.cache.set(key, c); if (Layers.cache.size > Layers.LIMIT) Layers.cache.delete(Layers.cache.keys().next().value);
      }
      return { w: p.w, v: p.v, ...c };
    });
  }

  // Đổi vị trí, cỡ hay hình thì phải vẽ lại. worn() tạo đối tượng mới mỗi lần hình đổi
  stamp({ w, v }) { v.no ||= ++Layers.count; return [v.no, ...[w.x, w.y, w.s, w.r].map(n => Math.round(n * 100)), w.f].join(','); }
  static count = 0;

  compose(p, above) {
    const { W, H } = p.v.m, c = Layers.sheet(Math.round(W), Math.round(H)), x = c.getContext('2d');
    x.drawImage(p.v.el, 0, 0, c.width, c.height);
    const over = f => { x.save(); this.toLocal(x, p); f(); x.restore(); };
    const outer = Layers.INNER.has(p.it.cat) && above.find(q => q.it.cat === 'outer');
    if (outer) over(() => { x.globalCompositeOperation = 'destination-out'; x.drawImage(this.covered(outer), 0, 0, 600, 800); });
    over(() => { x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .34; x.drawImage(this.shadow(above), 0, 0, 600, 800); });
    return c;
  }

  // Đổi hệ toạ độ từ khung 600 × 800 sang ảnh của món
  toLocal(x, { w, v }) { x.translate(v.m.W / 2, v.m.H / 2); x.scale(1 / (w.s * w.f), 1 / w.s); x.rotate(-w.r * Math.PI / 180); x.translate(-w.x, -w.y); }
  // Vẽ một món vào khung 600 × 800
  place(x, { w, v }) { x.save(); x.translate(w.x, w.y); x.rotate(w.r * Math.PI / 180); x.scale(w.s * w.f, w.s); x.drawImage(v.el, -v.m.W / 2, -v.m.H / 2, v.m.W, v.m.H); x.restore(); }

  // Bóng mềm của các lớp trên
  shadow(above) {
    const a = Layers.sheet(600, 800), x = a.getContext('2d'); above.forEach(q => this.place(x, q));
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1c0a10'; x.fillRect(0, 0, 600, 800);
    const b = Layers.sheet(600, 800), y = b.getContext('2d'); y.filter = 'blur(6px)'; y.drawImage(a, 0, 4); return b;
  }

  // Vùng mà áo khoác che mất áo trong, kể cả chỗ áo trong phồng ra ngoài mép áo khoác
  covered(outer) {
    const c = Layers.sheet(600, 800), x = c.getContext('2d', { willReadFrequently: true }); this.place(x, outer);
    const d = x.getImageData(0, 0, 600, 800).data, on = (px, y) => px >= 0 && px < 600 && d[(y * 600 + px) * 4 + 3] > 160; // bóng đổ của áo khoác mờ hơn mức này
    const out = x.createImageData(600, 800), hide = (px, y) => { if (px >= 0 && px < 600) out.data[(y * 600 + px) * 4 + 3] = 255; }, arm = this.body.arm, y0 = arm[0][0] | 0, y1 = arm[arm.length - 1][0] | 0;
    for (const sg of [-1, 1]) {
      const at = r => 300 + sg * r, edge = [], sleeve = [];
      for (let y = 0; y < 800; y++) {
        let r = 0; while (r < 300 && !on(at(r), y)) r++;         // qua khoảng hở giữa hai vạt
        while (r < 300 && on(at(r), y)) r++;                      // hết vạt áo
        edge.push(r < 300 ? r : 0);
        const a = lerpT(arm, y, 1), h = lerpT(arm, y, 2); let n = 0; for (let k = -2; k <= 2; k++) if (on(Math.round(at(a + k * h / 4)), y)) n++;
        sleeve.push(y >= y0 && y <= y1 && n >= 3);
      }
      const end = sleeve.lastIndexOf(true), first = edge.findIndex(e => e > 0), armpit = y0 + 60;
      // Áo khoác có tay thì che hết tới cổ tay. Áo gile, hay phần dưới cổ tay, thì tay áo trong được lộ ra
      if (end > armpit) for (let y = Math.max(0, first); y <= end; y++) {
        const near = edge.slice(Math.max(first, y - 2), y + 3).filter(Boolean); if (!near.length) continue;
        let e = near.reduce((a, b) => a + b, 0) / near.length - 1.5; const up = edge[Math.max(first, y - 14)];
        if (up - e > 6 && y > end - 30) e = up;                                   // gấu áo xéo: không cắt vào món dài hơn áo khoác
        for (let r = Math.ceil(e); r < 300; r++) hide(at(r), y);
      }
      // đường vai: áo trong không nhô lên khỏi vai áo khoác, trừ phần cổ
      const neck = this.body.torso[0][1] + 14;
      for (let r = neck; r < 170; r++) { let t = 0; while (t < 260 && !on(at(r), t)) t++; if (t < 260) for (let y = Math.max(0, t - 30); y < t + 2; y++) hide(at(r), y); }
    }
    x.putImageData(out, 0, 0); return c;
  }
}
