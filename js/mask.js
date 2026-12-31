// Vùng được giữ lại của ảnh, lưu độ đục từng điểm. Dùng để so và ghép kết quả của AI với phép xoá nền trơn.
class Mask {
  constructor(a, w, h) { this.a = a; this.w = w; this.h = h; }

  static fromCanvas(src, w, h) {
    const c = canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, a = new Uint8ClampedArray(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    return new Mask(a, w, h);
  }

  on(i) { return this.a[i] > 127; }

  // Phần lõi: bỏ viền dày r điểm, vì viền của AI hay lem ra nền. Phần nới: thêm viền dày r điểm
  core(r) { return this.spread(r, false); }
  grow(r) { return this.spread(r, true); }
  spread(r, on) {
    let a = this.a.map(v => v > 127 ? 255 : 0);
    for (const s of [1, this.w]) { const z = a; a = z.map((v, i) => { for (let d = -r; d <= r; d++) if (!!z[i + d * s] === on) return on ? 255 : 0; return v; }); }
    return new Mask(a, this.w, this.h);
  }

  // Tăng độ đục lên k lần, để vùng AI còn phân vân cũng được tính
  stretch(k) { return new Mask(this.a.map(v => v * k), this.w, this.h); }

  // Lấp khe và lỗ hẹp hơn 2r điểm
  closed(r) { return this.grow(r).core(r); }

  // Ghép với vùng khác: phần chung, phần gộp, phần còn lại
  within(o) { return this.mix(o, Math.min); }
  plus(o) { return this.mix(o, Math.max); }
  without(o) { return this.mix(o, (a, b) => Math.min(a, 255 - b)); }
  mix(o, f) { return new Mask(this.a.map((v, i) => f(v, o.a[i])), this.w, this.h); }

  // Bao nhiêu phần của `other` cũng nằm trong vùng này, 0 tới 1
  covers(other) { let n = 0, t = 0; for (let i = 0; i < this.a.length; i++) if (other.on(i)) { t++; if (this.on(i)) n++; } return t ? n / t : 0; }

  // Chỉ giữ những mảnh liền nhau có ít nhất `min` phần nằm trong `other`: bỏ chữ, logo, khung in trên ảnh
  touching(other, min = .2) {
    const { w, h } = this, seen = new Uint8Array(w * h), a = new Uint8ClampedArray(w * h);
    for (let i = 0; i < seen.length; i++) {
      if (seen[i] || !this.on(i)) continue;
      const part = [i]; let hit = 0; seen[i] = 1;
      for (let q = 0; q < part.length; q++) { const j = part[q], x = j % w; if (other.on(j)) hit++; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < seen.length && !seen[k] && this.on(k)) { seen[k] = 1; part.push(k); } }
      if (hit >= part.length * min) for (const j of part) a[j] = 255;
    }
    return new Mask(a, w, h);
  }

  toCanvas() { const c = canvas(this.w, this.h), x = c.getContext('2d'), d = x.createImageData(this.w, this.h); for (let i = 0; i < this.a.length; i++) d.data[i * 4 + 3] = this.a[i]; x.putImageData(d, 0, 0); return c; }
}
