const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => (v || 0).toLocaleString('vi-VN') + 'đ';
const CATS = { top: 'Áo', outer: 'Áo khoác', bottom: 'Quần, chân váy', dress: 'Đầm, áo dài', shoes: 'Giày dép', acc: 'Phụ kiện' };
const LAYER = { shoes: 0, bottom: 1, dress: 2, top: 3, outer: 4, acc: 5 };
let items = [], looks = [], st = { g: 'f', scene: 'phong', wear: [] }, sel = null, cat = '', past = [];
const byId = id => items.find(i => i.id === id);
const copy = o => JSON.parse(JSON.stringify(o));
let tt; function toast(s) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 4500); }
const openImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Không mở được ảnh')); i.src = src; });
// ảnh của app được tải bằng fetch rồi mở qua blob, để canvas luôn đọc được điểm ảnh kể cả khi trang nằm trong khung cách ly
async function loadImg(src) {
  if (!src.startsWith('assets/')) return openImg(src);
  try { const r = await fetch(src); if (!r.ok) throw 0; return await openImg(URL.createObjectURL(await r.blob())); } catch { return openImg(src); }
}

// ---------- Đo món đồ: vùng có hình ----------
function scan(im, W, H) {
  const k = Math.min(1, 260 / Math.max(W, H)), w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(H * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let i = 0; i < a.length; i++) if (d[i * 4 + 3] > 90) { a[i] = 1; const px = i % w, py = i / w | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px + 1); y0 = Math.min(y0, py); y1 = Math.max(y1, py + 1); }
  if (x1 <= x0) { x0 = y0 = 0; x1 = w; y1 = h; a.fill(1); }
  return { W, H, w, h, k, a, x0: x0 / k, x1: x1 / k, y0: y0 / k, y1: y1 / k };
}
async function measure(it) { const im = await loadImg(it.img); it.el = im; it.m = scan(im, im.naturalWidth, im.naturalHeight); it.v = {}; return it; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ---------- Đặt giày, phụ kiện và đồ để phẳng ----------
function flatFit(it, g) {
  const b = BODY[g], m = it.m, bw = m.x1 - m.x0, bh = m.y1 - m.y0, n = it.name.toLowerCase(), c = it.cat; let s, x = 300, y;
  const put = top => top + (m.H / 2 - m.y0) * s, chest = 2 * lerpT(b.torso, b.chestY, 1), waist = 2 * lerpT(b.torso, b.waistY, 1), neck = b.top[0];
  if (c === 'top' || c === 'outer') { s = Math.max(chest * 1.9 / bw, 200 / bh); s = Math.min(s, 300 / bh); y = put(neck); }
  else if (c === 'dress') { s = 480 / bh; y = put(neck); }
  else if (c === 'bottom') { s = Math.min(waist * 1.6 / bw, (b.footY - b.waistY) / bh); y = put(b.waistY - 4); }
  else if (c === 'shoes') { s = Math.min(b.feet * 1.3 / bw, 84 / bh); y = b.footY + 6 - (m.y1 - m.H / 2) * s; }
  else if (/nón|mũ|khăn|băng đô|cài tóc|\bhat\b|\bcap\b/.test(n)) { s = b.headW * 1.28 / bw; y = b.headY + 20; }
  else if (/kính/.test(n)) { s = b.headW * .94 / bw; y = b.headY + 46; }
  else if (/dây chuyền|vòng cổ|cà vạt/.test(n)) { s = 62 / bw; y = put(neck + 8); }
  else if (/thắt lưng|dây nịt/.test(n)) { s = waist * 1.1 / bw; y = b.waistY + 8; }
  else { s = 130 / Math.max(bw, bh); x = g === 'f' ? 412 : 428; y = 478; }
  return { x: x + (m.W / 2 - (m.x0 + m.x1) / 2) * s, y, s };
}
// vị trí tự động, cộng thêm phần bạn đã tự chỉnh
function autoFit(it, g = st.g) { const a = worn(it, g).at, o = it.fit?.[g]; return o ? { x: a.x + o.x, y: a.y + o.y, s: a.s * o.k, r: o.r, f: o.f } : { ...a, r: 0, f: 1 }; }

// ---------- Mặc, cởi, hoàn tác ----------
function mark() { past.push(copy(st)); if (past.length > 60) past.shift(); }
function keep() { store.set('state', copy(st)).catch(() => {}); }
function putOn(id, at) {
  const it = byId(id); if (!it?.m) return;
  const c = it.cat;
  st.wear = st.wear.filter(w => { const o = byId(w.id)?.cat; return w.id !== id && !(c !== 'acc' && o === c) && !(c === 'dress' && (o === 'top' || o === 'bottom')) && !(c === 'top' && o === 'dress'); });
  const f = autoFit(it);
  if (at && Math.hypot(at.x - f.x, at.y - f.y) > 190) { f.x = at.x; f.y = at.y; }
  let i = st.wear.findIndex(w => LAYER[byId(w.id)?.cat] > LAYER[c]); if (i < 0) i = st.wear.length;
  st.wear.splice(i, 0, { id, ...f });
}
const wear = (id, at) => { mark(); putOn(id, at); sel = id; draw(); };
const takeOff = id => { mark(); st.wear = st.wear.filter(w => w.id !== id); if (sel === id) sel = null; draw(); };
function undo() { const p = past.pop(); if (!p) return; st = p; st.wear = st.wear.filter(w => byId(w.id)); if (!st.wear.some(w => w.id === sel)) sel = null; draw(); }
// nhớ cách chỉnh của bạn cho từng dáng, lần sau mặc là đúng ngay
function remember(w) { const it = byId(w.id); if (!it) return; const a = worn(it).at; it.fit = { ...it.fit, [st.g]: { x: w.x - a.x, y: w.y - a.y, k: w.s / a.s, r: w.r, f: w.f } }; store.put(it).catch(() => {}); }

// ---------- Vẽ ----------
const tf = w => `translate(${w.x} ${w.y}) rotate(${w.r}) scale(${w.s * w.f} ${w.s})`;
function draw() {
  const g = Layers.of(st).map(({ w, v, img }) => `<image data-w="${esc(w.id)}" href="${esc(img)}" x="${-v.m.W / 2}" y="${-v.m.H / 2}" width="${v.m.W}" height="${v.m.H}" transform="${tf(w)}"/>`).join('');
  $('room').innerHTML = SCENES[st.scene].draw() + bodySVG(st.g) + g + '<g id="hd"></g>';
  $('stage').style.background = SCENES[st.scene].wall;
  handles(); side(); keep();
}
function handles() {
  const w = st.wear.find(w => w.id === sel), it = w && byId(sel), h = $('hd'), t = $('tools');
  t.hidden = !it; if (!it) { if (h) h.innerHTML = ''; return; }
  const m = worn(it).m, ax = (w.f > 0 ? m.x0 : m.W - m.x1) - m.W / 2, bx = (w.f > 0 ? m.x1 : m.W - m.x0) - m.W / 2, s = w.s;
  h.innerHTML = `<g transform="translate(${w.x} ${w.y}) rotate(${w.r})"><rect x="${ax * s - 5}" y="${(m.y0 - m.H / 2) * s - 5}" width="${(bx - ax) * s + 10}" height="${(m.y1 - m.y0) * s + 10}" rx="8" fill="none" stroke="#fff" stroke-width="5"/><rect x="${ax * s - 5}" y="${(m.y0 - m.H / 2) * s - 5}" width="${(bx - ax) * s + 10}" height="${(m.y1 - m.y0) * s + 10}" rx="8" fill="none" stroke="#4b1024" stroke-width="2" stroke-dasharray="7 6"/>
  <g id="grip" transform="translate(${bx * s + 5} ${(m.y1 - m.H / 2) * s + 5})" style="cursor:nwse-resize"><circle r="26" fill="transparent"/><circle r="14" fill="#ffc62b" stroke="#4b1024" stroke-width="2.5"/><path d="M-5-5L5 5M-5-1V-5H-1M5 1V5H1" fill="none" stroke="#4b1024" stroke-width="2.2"/></g></g>`;
  if (t.dataset.id !== sel + it.cat + !!it.flat) { t.dataset.id = sel + it.cat + !!it.flat; t.innerHTML = '<b></b>' + [...(WARP[it.cat] && !it.flat ? [['wide', 'Rộng'], ['slim', 'Ôm'], ['long', 'Dài'], ['short', 'Ngắn']] : [['small', 'Nhỏ'], ['big', 'To']]), ['up', 'Lên lớp'], ['down', 'Xuống lớp'], ['flip', 'Lật'], ['fit', 'Tự khớp lại'], ...(WARP[it.cat] ? [['flat', it.flat ? 'Ôm theo người' : 'Để phẳng']] : []), ['off', 'Cởi']].map(([a, n]) => `<button data-a="${a}">${n}</button>`).join(''); }
  t.firstChild.textContent = it.name;
}
function side() {
  const on = new Set(st.wear.map(w => w.id)), worn = st.wear.map(w => byId(w.id)).filter(Boolean);
  const t = worn.reduce((a, i) => a + (i.price || 0), 0);
  $('sum').innerHTML = worn.length ? `<b>${money(t)}</b>${worn.length} món trên người` : '<b>0đ</b>Kéo đồ từ tủ vào đây';
  $('undo').disabled = !past.length;
  document.querySelectorAll('#sex button').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === st.g)); $('scene').value = st.scene;
  document.querySelectorAll('.it').forEach(e => { const y = on.has(e.dataset.id); e.classList.toggle('on', y); e.firstElementChild.setAttribute('aria-pressed', y); });
}
function rack() {
  $('cats').innerHTML = [['', 'Tất cả'], ...Object.entries(CATS)].map(([k, n]) => `<button data-c="${k}" aria-pressed="${k === cat}">${n}</button>`).join('');
  const v = items.filter(i => !cat || i.cat === cat);
  $('rack').innerHTML = v.map(i => `<div class="it" data-id="${esc(i.id)}"><button class="w" title="${esc(i.name)}"><img alt="" src="${esc(i.img)}" draggable="false"><span>${esc(i.name)}</span><small>${i.price ? money(i.price) : 'Chưa có giá'}${i.sample ? ' (mẫu)' : ''}</small></button><button class="e" aria-label="Sửa ${esc(i.name)}">⋯</button></div>`).join('') || `<p class="none">${items.length ? 'Chưa có món nào thuộc loại này.' : 'Tủ đang trống. Bấm “Thêm đồ Shopee” để bắt đầu.'}</p>`;
  side();
}
function lookList() {
  $('looks').innerHTML = looks.map(l => `<div class="lk" data-id="${esc(l.id)}"><button aria-label="Mặc ${esc(l.name)}"><img alt="" src="${esc(l.pic)}"></button><input value="${esc(l.name)}" aria-label="Tên set" maxlength="40"><div><span>${money(l.wear.reduce((a, w) => a + (byId(w.id)?.price || 0), 0))}</span><button data-d>Xoá</button></div></div>`).join('') || '<p class="none">Chưa lưu set nào. Phối xong thì bấm “Lưu set” để đặt các set cạnh nhau mà so.</p>';
}
function tab(n) { const a = n === 1; $('t1').setAttribute('aria-selected', a); $('t2').setAttribute('aria-selected', !a); $('rack').hidden = $('cats').hidden = $('rail').hidden = !a; $('looks').hidden = a; }

// ---------- Kéo từ tủ lên người ----------
let drag = null;
const toRoom = (x, y) => { const p = new DOMPoint(x, y).matrixTransform($('room').getScreenCTM().inverse()); return { x: p.x, y: p.y }; };
$('rack').addEventListener('pointerdown', e => { const b = e.target.closest('.w'); if (!b || e.button) return; drag = { id: b.parentElement.dataset.id, x: e.clientX, y: e.clientY, b, p: e.pointerId }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.p) return;
  if (!drag.g) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8) return; const g = new Image(); g.id = 'ghost'; g.src = byId(drag.id).img; g.alt = ''; document.body.append(g); drag.g = g; }
  drag.g.style.left = e.clientX + 'px'; drag.g.style.top = e.clientY + 'px';
});
const endDrag = (e, ok) => {
  if (!drag || e.pointerId !== drag.p) return; const d = drag; drag = null;
  if (!d.g) return; d.g.remove(); d.b.dataset.skip = 1; setTimeout(() => delete d.b.dataset.skip, 60);
  const r = $('room').getBoundingClientRect();
  if (ok && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) wear(d.id, toRoom(e.clientX, e.clientY));
};
addEventListener('pointerup', e => endDrag(e, true)); addEventListener('pointercancel', e => endDrag(e, false));
$('rack').addEventListener('click', e => {
  const i = e.target.closest('.it'); if (!i) return;
  if (e.target.closest('.e')) return openEditor({ edit: byId(i.dataset.id) });
  const b = e.target.closest('.w'); if (!b || b.dataset.skip) return;
  st.wear.some(w => w.id === i.dataset.id) ? takeOff(i.dataset.id) : wear(i.dataset.id);
});
$('rack').addEventListener('dragstart', e => e.preventDefault());

// ---------- Chỉnh đồ ngay trên người ----------
// chỉ bắt trúng chỗ có vải, bấm vào phần trong suốt thì xuyên xuống món dưới
function hit(p) {
  for (let i = st.wear.length - 1; i >= 0; i--) {
    const w = st.wear[i], it = byId(w.id), m = it?.m && worn(it).m; if (!m) continue;
    const a = -w.r * Math.PI / 180, dx = p.x - w.x, dy = p.y - w.y;
    const u = ((dx * Math.cos(a) - dy * Math.sin(a)) / (w.s * w.f) + m.W / 2) * m.k | 0, v = ((dx * Math.sin(a) + dy * Math.cos(a)) / w.s + m.H / 2) * m.k | 0;
    if (u >= 0 && v >= 0 && u < m.w && v < m.h && m.a[v * m.w + u]) return w;
  }
}
const pts = new Map(); let mv = null;
const live = w => { document.querySelector(`[data-w="${CSS.escape(w.id)}"]`)?.setAttribute('transform', tf(w)); handles(); };
$('room').addEventListener('pointerdown', e => {
  const p = toRoom(e.clientX, e.clientY); pts.set(e.pointerId, p); $('room').setPointerCapture(e.pointerId);
  if (pts.size === 2 && sel) { const w = st.wear.find(w => w.id === sel), [a, b] = [...pts.values()]; if (w) mv = { w, k: 'pinch', o: { ...w }, d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), was: mv?.was || copy(st) }; return; }
  if (e.target.closest('#grip')) { const w = st.wear.find(w => w.id === sel); mv = { w, k: 'grip', o: { ...w }, d: Math.hypot(p.x - w.x, p.y - w.y), a: Math.atan2(p.y - w.y, p.x - w.x), was: copy(st) }; return; }
  const w = hit(p); sel = w?.id || null; mv = w ? { w, k: 'move', o: { ...w }, p, was: copy(st) } : null; handles();
});
$('room').addEventListener('pointermove', e => {
  if (!pts.has(e.pointerId)) return; const p = toRoom(e.clientX, e.clientY); pts.set(e.pointerId, p); if (!mv) return;
  const { w, o } = mv; let d, a;
  if (mv.k === 'move') { if (!mv.go && Math.hypot(p.x - mv.p.x, p.y - mv.p.y) < 3) return; w.x = clamp(o.x + p.x - mv.p.x, -80, 680); w.y = clamp(o.y + p.y - mv.p.y, -40, 840); }
  else {
    if (mv.k === 'pinch') { const [q, r] = [...pts.values()]; if (!r) return; d = Math.hypot(q.x - r.x, q.y - r.y); a = Math.atan2(r.y - q.y, r.x - q.x); }
    else { d = Math.hypot(p.x - w.x, p.y - w.y); a = Math.atan2(p.y - w.y, p.x - w.x); }
    w.s = clamp(o.s * d / mv.d, o.s * .2, o.s * 5); let r = o.r + (a - mv.a) * 180 / Math.PI; r = ((r + 540) % 360) - 180; w.r = Math.abs(r) < 5 ? 0 : r;
  }
  mv.go = 1; live(w);
});
const drop = e => { pts.delete(e.pointerId); if (!mv) return; if (mv.go) { past.push(mv.was); remember(mv.w); draw(); } mv = null; };
$('room').addEventListener('pointerup', drop); $('room').addEventListener('pointercancel', drop);
function act(a) {
  const i = st.wear.findIndex(w => w.id === sel), w = st.wear[i]; if (!w) return;
  if (a === 'off') return takeOff(sel);
  mark();
  const adj = { wide: ['w', 1.06], slim: ['w', .94], long: ['l', 1.07], short: ['l', .93] }[a], it0 = byId(sel);
  if (adj) { it0.adj = { w: 1, l: 1, ...it0.adj }; it0.adj[adj[0]] = clamp(it0.adj[adj[0]] * adj[1], .55, 2); it0.v = {}; Object.assign(w, autoFit(it0)); store.put(it0).catch(() => {}); return draw(); }
  if (a === 'flat') { it0.flat = !it0.flat; it0.v = {}; it0.fit = {}; Object.assign(w, autoFit(it0)); store.put(it0).catch(() => {}); return draw(); }
  if (a === 'small') w.s *= .95; if (a === 'big') w.s *= 1.05; if (a === 'flip') w.f *= -1;
  if (a === 'left') w.x -= 3; if (a === 'right') w.x += 3; if (a === 'top') w.y -= 3; if (a === 'bot') w.y += 3;
  if (a === 'up' && i < st.wear.length - 1) st.wear.splice(i + 1, 0, st.wear.splice(i, 1)[0]);
  if (a === 'down' && i > 0) st.wear.splice(i - 1, 0, st.wear.splice(i, 1)[0]);
  if (a === 'fit') { const it = byId(sel); it.fit = {}; it.adj = undefined; it.v = {}; Object.assign(w, autoFit(it)); store.put(it).catch(() => {}); }
  else if (a !== 'up' && a !== 'down') remember(w);
  draw();
}
$('tools').addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); });
$('room').addEventListener('keydown', e => { const a = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'top', ArrowDown: 'bot', '+': 'big', '=': 'big', '-': 'small', Delete: 'off', Backspace: 'off' }[e.key]; if (a && sel) { e.preventDefault(); act(a); } });
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.target.matches('input') && !document.querySelector('dialog[open]')) { e.preventDefault(); undo(); } });

// ---------- Nút bấm ----------
$('scene').innerHTML = Object.entries(SCENES).map(([k, s]) => `<option value="${k}">${s.name}</option>`).join('');
$('scene').onchange = e => { mark(); st.scene = e.target.value; draw(); };
$('sex').onclick = e => { const g = e.target.dataset.g; if (!g || g === st.g) return; mark(); st.g = g; st.wear = st.wear.map(w => ({ id: w.id, ...autoFit(byId(w.id)) })); draw(); };
$('undo').onclick = undo;
$('mix').onclick = () => {
  const r = c => { const v = items.filter(i => i.cat === c && i.m); return v[Math.random() * v.length | 0]; };
  const d = r('dress'), full = d && (!r('top') || Math.random() < .3), pickd = full ? [d] : [r('bottom'), r('top')];
  if (Math.random() < .35 && !full) pickd.push(r('outer')); pickd.push(r('shoes')); if (Math.random() < .5) pickd.push(r('acc'));
  const v = pickd.filter(Boolean); if (!v.length) return toast('Tủ chưa có đồ để phối.');
  mark(); st.wear = []; sel = null; v.forEach(i => putOn(i.id)); draw();
};
$('cats').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { cat = b.dataset.c; rack(); } };
$('t1').onclick = () => tab(1); $('t2').onclick = () => { tab(2); lookList(); };

// ---------- Xuất ảnh, lưu set ----------
async function photo(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), k = h / 800;
  const base = await loadImg('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 600 800">${SCENES[st.scene].draw()}</svg>`));
  x.drawImage(base, 0, 0, w, h); x.setTransform(k, 0, 0, k, 0, 0); x.drawImage(ART[st.g].im, 0, 0, 600, 800);
  for (const { w: v, v: q, el } of Layers.of(st)) { x.setTransform(k, 0, 0, k, 0, 0); x.translate(v.x, v.y); x.rotate(v.r * Math.PI / 180); x.scale(v.s * v.f, v.s); x.drawImage(el, -q.m.W / 2, -q.m.H / 2, q.m.W, q.m.H); }
  return c;
}
$('save').onclick = async () => {
  if (!st.wear.length) return toast('Mặc ít nhất một món rồi hãy lưu.');
  const c = await photo(300, 400);
  let n = looks.length + 1; while (looks.some(l => l.name === 'Set ' + n)) n++;
  looks.unshift({ id: 'set' + Date.now(), name: 'Set ' + n, pic: c.toDataURL('image/jpeg', .85), g: st.g, scene: st.scene, wear: copy(st.wear) });
  saveLooks(); tab(2); lookList(); toast('Đã lưu set.');
};
const saveLooks = () => store.set('looks', looks).catch(() => toast('Trình duyệt không cho lưu. Hãy tải bản sao.'));
$('looks').addEventListener('click', e => {
  const id = e.target.closest('.lk')?.dataset.id, l = looks.find(l => l.id === id); if (!l || e.target.matches('input')) return;
  if (e.target.closest('[data-d]')) { looks = looks.filter(q => q !== l); saveLooks(); return lookList(); }
  if (!e.target.closest('button')) return;
  const w = l.wear.filter(w => byId(w.id)); mark(); st = { g: l.g, scene: l.scene, wear: copy(w) }; sel = null; draw(); if (w.length < l.wear.length) toast('Có món trong set này đã bị xoá khỏi tủ.');
});
$('looks').addEventListener('change', e => { const l = looks.find(l => l.id === e.target.closest('.lk')?.dataset.id); if (l) { l.name = e.target.value.trim() || l.name; saveLooks(); } });

async function saveFile(name, blob) {
  if (window.claude?.use) { const d = await claude.use('downloads'); if (d) { try { await d.save({ filename: name, data: blob }); } catch { toast('Chưa tải được file. Bạn thử bấm lại nhé.'); } return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
const blobOf = (c, t = 'image/png') => new Promise(ok => c.toBlob(ok, t));

// ---------- AI mặc thử ----------
function prompt() {
  const v = st.wear.map(w => byId(w.id)).filter(Boolean);
  const list = v.map(i => `- ${i.name} (${CATS[i.cat].toLowerCase()})`).join('\n');
  if ($('who').value === 'man') return `Ảnh đính kèm là bảng đồ: bên trái là ma-nơ-canh đang phối thử, bên phải là ảnh chụp thật của từng món.
Hãy tạo một ảnh chụp chân thực, toàn thân, của ma-nơ-canh trắng trong cửa hàng thời trang đang mặc các món sau:
${list}
Yêu cầu:
- Giữ đúng màu, hoạ tiết, chữ in, chất vải, cổ áo và độ dài của từng món. Không thêm món nào khác.
- Vải ôm và rủ tự nhiên theo người, có nếp gấp và bóng đổ thật, tay áo ôm đúng cánh tay.
- Ma-nơ-canh đứng thẳng, nhìn từ phía trước, ánh sáng studio, nền sáng đơn giản. Không thêm chữ.`;
  return `Ảnh 1 là tôi. Ảnh 2 là bảng đồ: bên trái là cách phối, bên phải là từng món chụp riêng.
Hãy tạo một ảnh chụp toàn thân chân thực của đúng người trong ảnh 1 đang mặc các món sau:
${list}
Yêu cầu:
- Giữ nguyên khuôn mặt, kiểu tóc, vóc dáng và màu da của tôi.
- Giữ đúng màu, hoạ tiết, chất vải, cổ áo và độ dài của từng món như trong ảnh 2. Không thêm món nào khác.
- Vải rủ tự nhiên theo dáng người, ánh sáng ban ngày, nền phố Tết Việt Nam đơn giản.
- Không vẽ ma-nơ-canh, không thêm chữ.`;
}
$('ai').onclick = async () => {
  if (!st.wear.length) return toast('Phối một set trước, rồi AI mới có đồ để mặc thử.');
  const c = $('sheet'), x = c.getContext('2d'), v = st.wear.map(w => byId(w.id)).filter(i => i?.el);
  const p = await photo(675, 900); x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 900); x.drawImage(p, 60, 0, 555, 900, 0, 0, 555, 900);
  const n = v.length, cols = n > 3 ? 2 : 1, rows = Math.ceil(n / cols), cw = 645 / cols, ch = 900 / rows;
  v.forEach((i, j) => { const X = 555 + (j % cols) * cw, Y = (j / cols | 0) * ch, m = i.m, bw = m.x1 - m.x0, bh = m.y1 - m.y0, s = Math.min((cw - 40) / bw, (ch - 70) / bh); x.drawImage(i.el, m.x0, m.y0, bw, bh, X + (cw - bw * s) / 2, Y + 14 + (ch - 70 - bh * s) / 2, bw * s, bh * s); x.fillStyle = '#35101d'; x.font = '500 22px "Be Vietnam Pro",sans-serif'; x.textAlign = 'center'; x.fillText(i.name, X + cw / 2, Y + ch - 22, cw - 24); });
  $('ad').showModal(); tryOn.open();
};
$('who').onchange = () => $('how').textContent = $('who').value === 'me' ? 'đính kèm ảnh toàn thân của bạn trước, bảng đồ sau, rồi dán câu lệnh.' : 'đính kèm bảng đồ rồi dán câu lệnh.';
$('dl').onclick = async () => saveFile('bang-do.png', await blobOf($('sheet')));
$('cp').onclick = async () => { try { await navigator.clipboard.writeText(prompt()); toast('Đã chép câu lệnh. Dán vào Gemini là được.'); } catch { toast('Trình duyệt chặn chép tự động. Hãy mở app ở tab riêng rồi thử lại.'); } };

// ---------- Sao lưu ----------
$('more').onclick = () => $('bk').showModal();
$('ex').onclick = () => saveFile('tu-do.json', new Blob([JSON.stringify({ app: 'phong-phoi-do', v: 2, warp: Refit.NOW, items: items.map(({ m, el, v, ...o }) => o), looks })], { type: 'application/json' }));
$('im').onclick = () => $('ii').click();
const okImg = s => s === 'assets/ao-thun-that.webp' || typeof s === 'string' && /^data:image\/(png|jpe?g|webp|gif|svg\+xml)[;,]/.test(s);
$('ii').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (d.app !== 'phong-phoi-do' || !Array.isArray(d.items)) throw 0; let n = 0; const old = d.v !== 2, had = new Set([...items, ...looks].map(i => i.id));
    for (const o of d.items) { if (!okImg(o.img) || !CATS[o.cat] || typeof o.id !== 'string' || byId(o.id)) continue; const it = { id: o.id, name: String(o.name || 'Món đồ'), price: +o.price || 0, cat: o.cat, link: safeLink(o.link), img: o.img, fit: old ? {} : cleanFit(o.fit), adj: o.adj && { w: clamp(+o.adj.w || 1, .55, 2), l: clamp(+o.adj.l || 1, .55, 2) }, sample: !!o.sample, flat: !!o.flat }; try { await measure(it); } catch { continue; } items.push(it); await store.put(it); n++; }
    for (const l of d.looks || []) if (okImg(l.pic) && Array.isArray(l.wear) && BODY[l.g] && SCENES[l.scene] && !looks.some(q => q.id === l.id)) looks.push({ id: String(l.id), name: String(l.name), pic: l.pic, g: l.g, scene: l.scene, wear: l.wear.map(w => ({ id: String(w.id), ...num(w) })) });
    if (d.warp !== Refit.NOW) await Refit.run(items.filter(i => !had.has(i.id)), looks.filter(k => !had.has(k.id)));
    saveLooks(); rack(); lookList(); $('bk').close(); toast(`Đã nạp thêm ${n} món.`);
  } catch { toast('File này không phải bản sao của Phòng phối đồ.'); }
};
const num = w => ({ x: +w.x || 300, y: +w.y || 400, s: +w.s || .5, r: +w.r || 0, f: w.f < 0 ? -1 : 1 });
const cleanFit = f => Object.fromEntries(['f', 'm'].filter(g => f?.[g]).map(g => [g, { x: +f[g].x || 0, y: +f[g].y || 0, k: +f[g].k || 1, r: +f[g].r || 0, f: f[g].f < 0 ? -1 : 1 }]));
const safeLink = u => { try { const l = new URL(u); return l.protocol === 'https:' ? l.href : ''; } catch { return ''; } };
$('ds').onclick = async () => { const s = items.filter(i => i.sample); items = items.filter(i => !i.sample); st.wear = st.wear.filter(w => byId(w.id)); past = []; sel = null; rack(); draw(); $('bk').close(); await Promise.all(s.map(i => store.del(i.id))).catch(() => {}); toast('Đã bỏ đồ mẫu.'); };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());

// Cách ướm áo tay dài và áo có mũ đã đổi: món nào bị ảnh hưởng thì bỏ vị trí cũ, khớp lại một lần
class Refit {
  static NOW = 3;
  static async run(list, outfits) {
    const hit = new Map(list.filter(i => (i.cat === 'top' || i.cat === 'outer') && worn(i, 'f').reshaped).map(i => [i.id, i]));
    for (const i of hit.values()) if (i.fit && Object.keys(i.fit).length) { i.fit = {}; await store.put(i).catch(() => {}); }
    for (const k of outfits) k.wear = k.wear.map(w => hit.has(w.id) ? { id: w.id, ...autoFit(hit.get(w.id), k.g) } : w);
  }
}

// ---------- Khởi động ----------
(async () => {
  let saved, seeded, s, l, ver, fitted;
  try { [saved, seeded, s, l, ver, fitted] = await Promise.all([store.items(), store.get('seeded'), store.get('state'), store.get('looks'), store.get('ver'), store.get('warp')]); } catch {}
  await loadArt();
  const had = (saved || []).filter(i => i.sample).map(i => i.id), mine = (saved || []).filter(i => !i.sample);
  items = !seeded ? [...copy(SAMPLES), ...mine] : ver === 2 ? saved || [] : [...mine, ...(had.length ? copy(SAMPLES) : [])];
  looks = l || [];
  // bản cũ lưu vị trí theo ma-nơ-canh vẽ tay, nên bỏ vị trí cũ và khớp lại từ đầu
  if (ver !== 2) items.forEach(i => { i.fit = {}; });
  items = (await Promise.all(items.map(i => measure(i).catch(() => null)))).filter(Boolean);
  if (!seeded || ver !== 2) { try { for (const id of had) await store.del(id); for (const i of items) await store.put(i); await store.set('seeded', 1); await store.set('ver', 2); } catch {} }
  if (s && BODY[s.g] && SCENES[s.scene]) { st = s; st.wear = st.wear.filter(w => byId(w.id)); if (ver !== 2) st.wear.forEach(w => Object.assign(w, autoFit(byId(w.id)))); }
  if (ver !== 2) { looks.forEach(k => { k.wear = k.wear.filter(w => byId(w.id)).map(w => ({ id: w.id, ...autoFit(byId(w.id), k.g) })); }); store.set('looks', looks).catch(() => {}); }
  if (fitted !== Refit.NOW) { if (saved?.length) await Refit.run(items, [...looks, ...(s ? [st] : [])]); if (looks.length) store.set('looks', looks).catch(() => {}); store.set('warp', Refit.NOW).catch(() => {}); }
  if (!s) ['tee', 'mau5', 'mau6'].forEach(id => putOn(id));
  rack(); draw(); document.body.dataset.ready = 1;
})();
