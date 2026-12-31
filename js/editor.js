// Cửa sổ thêm đồ: nhận ảnh hoặc link, tách nền, khoanh món, cất vào tủ.
let queue = [], job = null, src = null, mk = null, hist = [], mode = 'lasso', path = null, worker = null, turn = 0;
const cv = $('cv'), cx2 = cv.getContext('2d');
$('ct').innerHTML = Object.entries(CATS).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const say = s => $('say').textContent = s;
const CATCH = [['outer', /khoác|blazer|cardigan|hoodie|jacket|vest\b|măng tô|bomber/i], ['dress', /áo dài|đầm|váy liền|váy dài|yếm|jumpsuit|dress/i], ['bottom', /quần|chân váy|váy|jean|short|skirt/i], ['shoes', /giày|dép|sandal|boot|sneaker|guốc/i], ['acc', /túi|nón|mũ|khăn|kính|vòng|dây chuyền|thắt lưng|dây nịt|cà vạt|balo|tất|vớ|bông tai/i], ['top', /áo|sơ mi|tee|polo|croptop/i]];
const guess = n => CATCH.find(([, r]) => r.test(n))?.[0] || 'top';
// Link dạng shopee.vn/Ten-san-pham-i.123.456 đã chứa sẵn tên
function nameFrom(u) { try { const p = decodeURIComponent(new URL(u).pathname.split('/').pop()); const m = p.match(/^(.+)-i\.\d+\.\d+$/); return m ? m[1].replace(/-+/g, ' ').trim().slice(0, 80) : ''; } catch { return ''; } }

function openEditor(o = {}) {
  queue = []; $('urlsay').textContent = ''; $('url').value = '';
  if (o.edit) start({ edit: o.edit, name: o.edit.name, price: o.edit.price, cat: o.edit.cat, link: o.edit.link, images: [o.edit.img] });
  else { $('pick').hidden = false; $('cut').hidden = true; $('edh').textContent = 'Thêm đồ'; }
  if (!$('ed').open) $('ed').showModal();
}
$('add').onclick = () => openEditor();
$('ed').addEventListener('close', () => { turn++; queue = []; job = null; });

const read = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(f); });
async function files(list) {
  const v = [...list].filter(f => f.type.startsWith('image/')); if (!v.length) return toast('Hãy chọn file ảnh.');
  const link = safeLink($('url').value), nm = nameFrom(link);
  if (!$('ed').open) openEditor();
  const js = []; for (const f of v) js.push({ name: nm, cat: nm ? guess(nm) : 'top', link, images: [await read(f)] });
  queue.push(...js); if ($('cut').hidden) next();
}
function next() { const j = queue.shift(); if (j) start(j); else $('ed').close(); }
$('file').onclick = () => $('fi').click();
$('fi').onchange = e => { files(e.target.files); e.target.value = ''; };
addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); files(f); } });
for (const t of ['dragover', 'dragleave', 'drop']) addEventListener(t, e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); $('drop').classList.toggle('hot', t === 'dragover'); if (t === 'drop') files(e.dataTransfer.files); });

// ---------- Cầu nối với tiện ích Chrome (Antigravity làm). Quy ước ghi trong GIAO-VIEC-ANTIGRAVITY.md ----------
let ask = null;
const post = m => window.postMessage({ source: 'phoido-app', ...m }, '*');
addEventListener('message', e => {
  const d = e.data; if (e.source !== window || d?.source !== 'phoido-ext') return;
  if (d.type === 'ack' && ask?.id === d.id) { clearTimeout(ask.t); $('urlsay').textContent = 'Đang lấy ảnh từ Shopee…'; ask.t = setTimeout(() => { ask = null; $('get').disabled = false; $('urlsay').textContent = 'Shopee phản hồi lâu quá. Hãy dán ảnh sản phẩm vào khung phía trên.'; }, 30000); }
  if (d.type === 'error' && ask?.id === d.id) { clearTimeout(ask.t); ask = null; $('get').disabled = false; $('urlsay').textContent = String(d.message || 'Không lấy được ảnh từ link này.').slice(0, 200); }
  if (d.type === 'items' && Array.isArray(d.items)) {
    if (ask) { clearTimeout(ask.t); ask = null; $('get').disabled = false; }
    const v = d.items.slice(0, 60).map(i => ({ name: String(i.name || '').slice(0, 80), price: Math.round(+i.price) || 0, link: safeLink(i.link), images: (i.images || []).filter(s => okImg(s) && !s.startsWith('data:image/svg')).slice(0, 12) })).filter(i => i.images.length).map(i => ({ ...i, cat: guess(i.name) }));
    if (!v.length) return; if (!$('ed').open) openEditor(); queue.push(...v); if ($('cut').hidden) next();
  }
});
$('get').onclick = () => {
  const u = safeLink($('url').value.trim()); if (!u || !/(^|\.)(shopee\.\w+(\.\w+)?|shp\.ee)$/.test(new URL(u).hostname)) return $('urlsay').textContent = 'Hãy dán link bắt đầu bằng https://shopee.vn/';
  const id = String(Date.now()); $('get').disabled = true; $('urlsay').textContent = 'Đang tìm tiện ích Chrome…';
  ask = { id, t: setTimeout(() => { ask = null; $('get').disabled = false; const n = nameFrom(u); $('urlsay').textContent = `${n ? 'Đã nhận tên “' + n + '”. ' : 'Đã nhận link. '}Chưa có tiện ích Chrome nên chưa tự lấy được ảnh: hãy dán hoặc chọn ảnh ở khung phía trên, tên và link sẽ tự điền.`; }, 1200) };
  post({ type: 'fetch', id, url: u });
};

// ---------- Mở một món ----------
function start(j) {
  job = j; $('pick').hidden = true; $('cut').hidden = false;
  $('edh').textContent = j.edit ? 'Sửa món đồ' : queue.length ? `Thêm đồ, còn ${queue.length} món nữa` : 'Thêm đồ';
  $('nm').value = j.name || ''; $('ct').value = j.cat || 'top'; $('pr').value = j.price || ''; $('lk').value = j.link || ''; $('fe').textContent = ''; $('del').hidden = !j.edit;
  $('ok').textContent = j.edit ? 'Lưu thay đổi' : 'Cất vào tủ';
  $('pics').hidden = j.images.length < 2; $('pics').innerHTML = j.images.map((s, i) => `<button data-i="${i}" aria-label="Ảnh ${i + 1}"><img alt="" src="${esc(s)}"></button>`).join('');
  setMode('lasso'); use(0);
}
$('pics').onclick = e => { const b = e.target.closest('[data-i]'); if (b) use(+b.dataset.i); };
async function use(i) {
  const my = ++turn; document.querySelectorAll('#pics button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); $('prog').hidden = true;
  let im; try { im = await loadImg(job.images[i]); } catch { return say('Không mở được ảnh này. Hãy thử ảnh khác.'); }
  if (my !== turn) return;
  const k = Math.min(1, 1000 / Math.max(im.naturalWidth, im.naturalHeight)); src = canvas(Math.max(1, im.naturalWidth * k | 0), Math.max(1, im.naturalHeight * k | 0));
  src.getContext('2d').drawImage(im, 0, 0, src.width, src.height); cv.width = src.width; cv.height = src.height; resetMask(); hist = [];
  if (job.edit) return say('Dùng Tẩy hoặc Khoanh món đồ nếu muốn sửa lại viền.');
  const d = src.getContext('2d').getImageData(0, 0, src.width, src.height); let clear = 0; for (let q = 3; q < d.data.length; q += 4) if (d.data[q] < 20) clear++;
  job.ai = job.fl = job.plain = null; $('parts').hidden = true;
  if (clear > d.data.length / 4 * .03) return say('Ảnh này đã tách nền sẵn.');
  const bg = border(d); if (bg.even > .93) { flood(d, bg); job.fl = mk; job.plain = { d, bg }; let n = 0; const q = mk.getContext('2d').getImageData(0, 0, mk.width, mk.height).data; for (let i = 3; i < q.length; i += 4) if (q[i] > 128) n++; job.fg = n / (q.length / 4); }
  const c = $('ct').value; if (c === 'shoes' || c === 'acc') { if (job.fl) say('Đã xoá nền trơn.'); else think('bg'); } else think('cloth');
}
function resetMask() { mk = canvas(src.width, src.height); const x = mk.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, mk.width, mk.height); paint(); }
function snap() { const c = canvas(mk.width, mk.height); c.getContext('2d').drawImage(mk, 0, 0); hist.push(c); if (hist.length > 15) hist.shift(); }
function cutout() { const c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(mk, 0, 0); return c; }
function paint() {
  cx2.clearRect(0, 0, cv.width, cv.height); cx2.globalAlpha = .16; cx2.drawImage(src, 0, 0); cx2.globalAlpha = 1; cx2.drawImage(cutout(), 0, 0);
  if (path && mode === 'lasso') { const u = cv.width / 260; cx2.beginPath(); path.forEach((p, i) => i ? cx2.lineTo(...p) : cx2.moveTo(...p)); cx2.lineWidth = u * 2.2; cx2.strokeStyle = '#fff'; cx2.stroke(); cx2.lineWidth = u; cx2.strokeStyle = '#b3122d'; cx2.stroke(); }
}
function setAlpha(a, w, h) { const c = canvas(w, h), x = c.getContext('2d'), d = x.createImageData(w, h); for (let i = 0; i < w * h; i++) d.data[i * 4 + 3] = a[i]; x.putImageData(d, 0, 0); const m = mk.getContext('2d'); m.clearRect(0, 0, mk.width, mk.height); m.imageSmoothingQuality = 'high'; m.drawImage(c, 0, 0, mk.width, mk.height); paint(); }

// ---------- Nền trơn: loang từ mép ảnh vào ----------
function border(d) {
  const w = d.width, h = d.height, p = d.data, v = []; const step = Math.max(1, (w + h) / 400 | 0);
  for (let x = 0; x < w; x += step) v.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += step) v.push(y * w, y * w + w - 1);
  const med = c => v.map(i => p[i * 4 + c]).sort((a, b) => a - b)[v.length >> 1], m = [med(0), med(1), med(2)];
  return { m, even: v.filter(i => Math.max(...[0, 1, 2].map(c => Math.abs(p[i * 4 + c] - m[c]))) < 22).length / v.length };
}
function flood(d, { m }, tol = 42) {
  const w = d.width, h = d.height, p = d.data, a = new Uint8ClampedArray(w * h).fill(255), q = [];
  const near = i => Math.abs(p[i * 4] - m[0]) + Math.abs(p[i * 4 + 1] - m[1]) + Math.abs(p[i * 4 + 2] - m[2]) < tol;
  const add = i => { if (a[i] && near(i)) { a[i] = 0; q.push(i); } };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); } for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (q.length) { const i = q.pop(), x = i % w; if (x) add(i - 1); if (x < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); }
  const s = new Uint8ClampedArray(a); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (a[i]) s[i] = Math.max(0, (a[i] + a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) / 5 * 1.6 - 153); }
  setAlpha(s, w, h);
}
$('plain').onclick = () => { snap(); const d = src.getContext('2d').getImageData(0, 0, src.width, src.height); flood(d, border(d)); };

// ---------- AI: nhận ra quần áo, hoặc tách vật khỏi nền ----------
const PART = { top: 'top', outer: 'top', bottom: 'bottom', dress: 'dress' }, PNAME = { top: 'Áo', bottom: 'Quần, chân váy', dress: 'Đầm liền' };
// Mở worker thẳng từ file; nơi nào trình duyệt cấm (trang nằm trong khung cách ly) thì mở qua blob với địa chỉ tuyệt đối
async function openWorker(viaBlob) {
  const url = new URL('ai/worker.js', location.href).href;
  if (!viaBlob) try { return new Worker(url); } catch { /* thử cách dưới */ }
  const t = await (await fetch(url)).text();
  return new Worker(URL.createObjectURL(new Blob([`self.BASE=${JSON.stringify(url)};\n`, t], { type: 'text/javascript' })));
}
async function think(kind, viaBlob) {
  const my = ++turn, n = kind === 'cloth' ? 512 : 1024; $('prog').hidden = false; $('prog').firstChild.style.width = 0; $('aicut').disabled = true;
  say(kind === 'cloth' ? 'Đang mở AI nhận diện quần áo (lần đầu tải khoảng 57 MB)…' : 'Đang mở AI tách nền (lần đầu tải khoảng 45 MB)…');
  const c = canvas(n, n), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, n, n); x.drawImage(src, 0, 0, n, n);
  const done = s => { $('aicut').disabled = false; if (my === turn) { $('prog').hidden = true; if (s) say(s); } };
  const fail = () => { worker?.terminate(); worker = null; done(job?.fl ? 'Đã xoá nền trơn. Không chạy được AI ở đây; nếu ảnh có người mẫu, hãy dùng “Khoanh món đồ”.' : 'Không chạy được AI ở đây. Hãy dùng “Khoanh món đồ” hoặc “Tẩy”, vẫn tách được.'); };
  let talked = false; const fresh = !worker;
  try { worker ||= await openWorker(viaBlob); } catch { return fail(); }
  worker.onerror = () => { if (fresh && !talked && !viaBlob && my === turn) { worker.terminate(); worker = null; think(kind, true); } else fail(); };
  worker.onmessage = ({ data: d }) => {
    talked = true;
    if (d.error) return fail();
    if (my !== turn) { if (d.mask || d.parts) $('aicut').disabled = false; return; }
    if (d.progress) $('prog').firstChild.style.width = d.progress * 100 + '%';
    if (d.stage) say(kind === 'cloth' ? 'AI đang tìm quần áo trong ảnh, chờ vài giây…' : 'AI đang tách nền, chờ vài giây…');
    if (d.mask) { snap(); setAlpha(d.mask, n, n); done('Xong. Dùng Tẩy hoặc Khoanh món đồ nếu còn dư.'); }
    if (d.parts) {
      const big = Object.entries(d.area).sort((p, q) => q[1] - p[1]), want = PART[$('ct').value];
      if (big[0][1] < .015) { if (job.fl) return done('Không thấy quần áo trong ảnh, đã giữ nguyên phần xoá nền. Nếu là giày hay phụ kiện, hãy chọn đúng loại.'); $('aicut').disabled = false; return think('bg'); }
      job.ai = d; const pick = job.name && d.area[want] > .015 ? want : big[0][0]; const seen = big.filter(p => p[1] > .015);
      $('parts').hidden = seen.length < 2; $('parts').innerHTML = '<span>Trong ảnh có:</span>' + seen.map(([k]) => `<button data-p="${k}">${PNAME[k]}</button>`).join('');
      take(pick); done(job.fl && skin() < .012 ? 'Ảnh chụp riêng món đồ, đã xoá nền. Kiểm tra lại ô Loại giúp tôi nhé.' : 'AI đã lấy riêng “' + PNAME[pick] + '” ra khỏi ảnh. Sai món thì chọn lại, còn dư thì dùng Tẩy.');
    }
  };
  worker.postMessage({ kind, rgba: x.getImageData(0, 0, n, n).data });
}
// lấy một phần (áo, quần, đầm) từ kết quả AI
function take(k) {
  const d = job.ai; if (!d) return; snap();
  document.querySelectorAll('#parts button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === k)); if (PART[$('ct').value] !== k) $('ct').value = k;
  const fl = plainCut(d, k);
  // trải phẳng một món trên nền trơn: viền của phép xoá nền sắc hơn viền AI
  if (fl && (d.area[k] > job.fg * .72 || skin() < .012)) { mk = fl; return paint(); }
  setAlpha(clean(d.parts[k], d.n), d.n, d.n);
  const x = mk.getContext('2d'), q = x.getImageData(0, 0, mk.width, mk.height), p = q.data; for (let i = 3; i < p.length; i += 4) p[i] = Math.max(0, Math.min(255, (p[i] - 118) * 5)); x.putImageData(q, 0, 0);
  if (fl) { x.globalCompositeOperation = 'destination-in'; x.drawImage(fl, 0, 0); x.globalCompositeOperation = 'source-over'; }
  paint();
}
// Kết quả xoá nền trơn sau khi đối chiếu với AI; null nếu không tin được, ví dụ đồ trắng trên nền trắng bị xoá lẫn vào nền
function plainCut(d, k) {
  if (!job.fl) return null;
  const n = d.n, ai = new Mask(d.parts[k], n, n), core = ai.core(5);
  // Xoá nền ăn vào món đồ thì làm lại với ngưỡng màu chặt hơn
  for (const tol of [42, 24, 12]) {
    const fl = tol === 42 ? job.fl : (resetMask(), flood(job.plain.d, job.plain.bg, tol), mk), plain = Mask.fromCanvas(fl, n, n);
    if (plain.covers(core) < .93) continue;
    let keep = plain.touching(core);
    // Ngưỡng chặt giữ lại cả bóng đổ. Phần nằm ngoài viền AI: dải mỏng là bóng thì bỏ, mảng dày là vải AI bỏ sót thì giữ
    if (tol < 42) { const near = ai.grow(1), rest = keep.without(near); keep = keep.within(near).plus(rest.core(4).grow(5).within(rest)); }
    const c = canvas(src.width, src.height), x = c.getContext('2d'); x.drawImage(fl, 0, 0);
    x.globalCompositeOperation = 'destination-in'; x.drawImage((tol < 42 ? keep : keep.grow(2)).toCanvas(), 0, 0, c.width, c.height); // bỏ chữ, logo rời
    x.globalCompositeOperation = 'source-over'; x.drawImage(core.toCanvas(), 0, 0, c.width, c.height);                          // vá lỗ thủng bên trong
    return c;
  }
  return null;
}
// tỉ lệ màu da trong phần đã xoá nền: gần 0 nghĩa là ảnh chụp riêng món đồ, không có người mặc
function skin() {
  if (job.skin?.[0] === src) return job.skin[1]; const c = canvas(120, 160), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, 120, 160); const d = x.getImageData(0, 0, 120, 160).data; x.clearRect(0, 0, 120, 160); x.drawImage(job.fl, 0, 0, 120, 160); const m = x.getImageData(0, 0, 120, 160).data; let n = 0, t = 0;
  for (let i = 0; i < d.length; i += 4) if (m[i + 3] > 128) { t++; const [R, G, B] = [d[i], d[i + 1], d[i + 2]], cb = 128 - .169 * R - .331 * G + .5 * B, cr = 128 + .5 * R - .419 * G - .081 * B; if (R > 70 && cb > 80 && cb < 126 && cr > 136 && cr < 172) n++; }
  job.skin = [src, n / Math.max(1, t)]; return job.skin[1];
}
// bỏ các mảnh vụn, rồi làm mượt viền
function clean(a, n) {
  const lab = new Int32Array(n * n), size = [0]; let id = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 127 && !lab[i]) { id++; let t = 0; const q = [i]; lab[i] = id; while (q.length) { const j = q.pop(); t++; const x = j % n; for (const k of [x ? j - 1 : -1, x < n - 1 ? j + 1 : -1, j - n, j + n]) if (k >= 0 && k < a.length && a[k] > 127 && !lab[k]) { lab[k] = id; q.push(k); } } size.push(t); }
  const max = Math.max(...size); let o = new Float32Array(n * n); for (let i = 0; i < o.length; i++) o[i] = lab[i] && size[lab[i]] > max * .06 ? 255 : 0;
  for (let t = 0; t < 2; t++) for (const s of [1, n]) { const z = o; o = new Float32Array(n * n); for (let i = 2 * s; i < z.length - 2 * s; i++) o[i] = (z[i - 2 * s] + z[i - s] + z[i] + z[i + s] + z[i + 2 * s]) / 5; }
  return o;
}
$('parts').onclick = e => { const k = e.target.dataset?.p; if (k) { take(k); say('Đã chuyển sang “' + PNAME[k] + '”.'); } };
$('ct').onchange = () => { const k = PART[$('ct').value]; if (job?.ai && k && job.ai.area[k] > .015) take(k); };
$('aicut').onclick = () => think(PART[$('ct').value] ? 'cloth' : 'bg');

// ---------- Khoanh, tẩy, lấy lại ----------
function setMode(m) { mode = m; document.querySelectorAll('#modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); $('br').disabled = m === 'lasso'; }
$('modes').onclick = e => { if (e.target.dataset.m) setMode(e.target.dataset.m); };
const at = e => { const r = cv.getBoundingClientRect(), k = Math.min(r.width / cv.width, r.height / cv.height); return [(e.clientX - r.left - (r.width - cv.width * k) / 2) / k, (e.clientY - r.top - (r.height - cv.height * k) / 2) / k]; };
function brush(a, b) { const x = mk.getContext('2d'), r = $('br').value * cv.width / 400; x.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over'; x.lineCap = 'round'; x.lineWidth = r; x.strokeStyle = '#000'; x.beginPath(); x.moveTo(...a); x.lineTo(b[0] + .01, b[1]); x.stroke(); x.globalCompositeOperation = 'source-over'; }
cv.addEventListener('pointerdown', e => { if (!mk) return; cv.setPointerCapture(e.pointerId); path = [at(e)]; if (mode !== 'lasso') { snap(); brush(path[0], path[0]); } paint(); });
cv.addEventListener('pointermove', e => { if (!path) return; const p = at(e), l = path[path.length - 1]; if (mode === 'lasso') { if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 2) path.push(p); } else { brush(l, p); path = [p]; } paint(); });
const lift = () => {
  if (!path) return; const p = path; path = null;
  if (mode === 'lasso' && p.length > 8) { snap(); const x = mk.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.beginPath(); p.forEach((q, i) => i ? x.lineTo(...q) : x.moveTo(...q)); x.closePath(); x.fill(); x.globalCompositeOperation = 'source-over'; say('Đã lấy phần trong vòng. Dùng Tẩy để dọn viền, hoặc Hoàn tác để khoanh lại.'); }
  paint();
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', () => { path = null; paint(); });
$('eu').onclick = () => { const h = hist.pop(); if (h) { mk = h; paint(); } };
$('er').onclick = () => { snap(); resetMask(); };

// ---------- Cất vào tủ ----------
$('nm').onchange = () => { if (job?.edit) return; const g = guess($('nm').value), k = PART[$('ct').value]; if (!job.ai || PART[g] === k || !PART[g]) $('ct').value = g; };
$('ok').onclick = async () => {
  const err = s => $('fe').textContent = s, name = $('nm').value.trim(); if (!name) { err('Hãy đặt tên cho món đồ.'); return $('nm').focus(); }
  if (!src) return err('Ảnh chưa sẵn sàng.');
  const c = cutout(), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let a = c.width, b = 0, t = c.height, u = 0;
  for (let i = 0; i < c.width * c.height; i++) if (d[i * 4 + 3] > 24) { const x = i % c.width, y = i / c.width | 0; if (x < a) a = x; if (x > b) b = x; if (y < t) t = y; if (y > u) u = y; }
  if (b - a < 8 || u - t < 8) return err('Đã xoá gần hết ảnh. Bấm Hoàn tác hoặc Ảnh gốc.');
  const w = b - a + 1, h = u - t + 1, k = Math.min(1, 800 / Math.max(w, h)), o = canvas(Math.round(w * k), Math.round(h * k)); const q = o.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, a, t, w, h, 0, 0, o.width, o.height);
  const e = job.edit, cat0 = e?.cat, it = e || { id: 'do' + Date.now() + Math.random().toString(36).slice(2, 6), fit: {} };
  const touched = !e || hist.length;
  if (e && cat0 !== $('ct').value) it.v = {};
  Object.assign(it, { name, cat: $('ct').value, price: +$('pr').value.replace(/\D/g, '') || 0, link: safeLink($('lk').value) });
  if (touched) { it.img = o.toDataURL('image/webp', .9); await measure(it); } if (e && (touched || cat0 !== it.cat)) { it.fit = {}; it.adj = undefined; }
  if (!e) items.unshift(it);
  try { await store.put(it); } catch { toast('Trình duyệt hết chỗ lưu. Món này sẽ mất khi tải lại trang.'); }
  cat = ''; tab(1); rack();
  if (e) { const i = st.wear.findIndex(v => v.id === it.id); if (i >= 0 && (touched || cat0 !== it.cat)) st.wear[i] = { id: it.id, ...autoFit(it) }; draw(); } else wear(it.id);
  next();
};
$('del').onclick = async () => { const it = job.edit; items = items.filter(i => i !== it); st.wear = st.wear.filter(w => w.id !== it.id); past = []; if (sel === it.id) sel = null; await store.del(it.id).catch(() => {}); rack(); draw(); $('ed').close(); toast('Đã xoá “' + it.name + '”.'); };
