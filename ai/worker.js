// Hai mô hình AI chạy ngay trên máy người dùng, không gửi ảnh đi đâu.
//  cloth: nhận ra vùng áo / quần, chân váy / đầm trên ảnh (kể cả khi người mẫu đang mặc)
//  bg:    tách vật thể khỏi nền, dùng cho giày, túi, phụ kiện
// Worker kiểu cũ (không phải module) để chạy được cả trong khung cách ly; khi mở qua blob, trang đặt sẵn self.BASE.
const BASE = self.BASE || self.location.href, at = f => new URL(f, BASE).href;
let ort;
const engine = import(at('ort.js')).then(m => { ort = m; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = { mjs: at('ort-glue.js'), wasm: at('ort.wasm') }; });
engine.catch(() => {});
const SIZE = {'ort.wasm': 12666427, 'cloth-1.bin': 22137800, 'cloth-2.bin': 22137800, 'isnet-1.bin': 25165824, 'isnet-2.bin': 19176612};
const MODEL = { cloth: { files: ['cloth-1.bin', 'cloth-2.bin'], n: 512, mean: 127.5, std: 127.5 }, bg: { files: ['isnet-1.bin', 'isnet-2.bin'], n: 1024, mean: 128, std: 256 } };
const ready = {}; let wasm;

async function load(kind) {
  const files = [...(wasm ? [] : ['ort.wasm']), ...MODEL[kind].files], total = files.reduce((a, f) => a + SIZE[f], 0);
  let got = 0;
  const parts = await Promise.all(files.map(async f => {
    const r = await fetch(at(f)); if (!r.ok) throw new Error('Không tải được ' + f);
    const p = [], rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; p.push(value); got += value.length; postMessage({ progress: Math.min(1, got / total) }); }
    return new Blob(p).arrayBuffer();
  }));
  if (!wasm) { wasm = parts.shift(); ort.env.wasm.wasmBinary = wasm; }
  const m = new Uint8Array(parts[0].byteLength + parts[1].byteLength); m.set(new Uint8Array(parts[0])); m.set(new Uint8Array(parts[1]), parts[0].byteLength);
  return ort.InferenceSession.create(m, { executionProviders: ['wasm'], enableMemPattern: false, enableCpuMemArena: false });
}

onmessage = async ({ data }) => { // { kind, rgba } với ảnh vuông đúng cỡ của mô hình
  const { kind, rgba: p } = data, { n, mean, std } = MODEL[kind], N = n * n;
  try {
    await engine;
    // mỗi lúc chỉ giữ một mô hình để đỡ tốn RAM
    for (const k in ready) if (k !== kind) { const s = await ready[k].catch(() => null); await s?.release(); delete ready[k]; }
    ready[kind] ||= load(kind);
    let s; try { s = await ready[kind]; } catch (e) { delete ready[kind]; throw e; }
    postMessage({ stage: 'run' });
    const x = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) x[c * N + i] = (p[i * 4 + c] - mean) / std;
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, n, n]) }), y = out[s.outputNames[0]].data;
    if (kind === 'bg') { const mask = new Uint8ClampedArray(N); for (let i = 0; i < N; i++) mask[i] = y[i] * 255; return postMessage({ kind, n, mask }, [mask.buffer]); }
    const m = [1, 2, 3].map(() => new Uint8ClampedArray(N)), area = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const e = [Math.exp(y[i]), Math.exp(y[N + i]), Math.exp(y[2 * N + i]), Math.exp(y[3 * N + i])], t = e[0] + e[1] + e[2] + e[3];
      for (let c = 0; c < 3; c++) { const v = e[c + 1] / t; m[c][i] = v * 255; if (v > .5) area[c]++; }
    }
    postMessage({ kind, n, parts: { top: m[0], bottom: m[1], dress: m[2] }, area: { top: area[0] / N, bottom: area[1] / N, dress: area[2] / N } });
  } catch (e) { postMessage({ error: String(e && e.message || e) }); }
};
