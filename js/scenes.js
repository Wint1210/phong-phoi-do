// Công cụ vẽ đường cong và ba bối cảnh. Khung 600 × 800, vẽ tràn ra ngoài để lấp màn hình rộng.
const n1 = v => Math.round(v * 10) / 10;
// Đường cong mượt đi qua các điểm
function curve(p, first = 'M') {
  let d = first + n1(p[0][0]) + ' ' + n1(p[0][1]);
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += 'C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(n1).join(' ');
  }
  return d;
}
const R = p => p.map(([x, y]) => [300 + x, y]), L = p => p.map(([x, y]) => [300 - x, y]);
const half = p => curve(R(p)) + curve(L(p).reverse(), 'L') + 'Z';                      // hình đối xứng
const legs = (o, i) => curve(R(o)) + curve(R(i), 'L') + curve(L(i).reverse(), 'L') + curve(L(o).reverse(), 'L') + 'Z';
const pair = p => curve(R(p)) + 'Z' + curve(L(p)) + 'Z';

const flower = (x, y, r, c, m) => `<g transform="translate(${x} ${y})" fill="${c}">${[0, 72, 144, 216, 288].map(a => `<ellipse rx="${r * .5}" ry="${r * .62}" cy="${-r * .62}" transform="rotate(${a})"/>`).join('')}<circle r="${r * .32}" fill="${m}"/></g>`;
const wide = (y, h, f) => `<rect x="-1500" y="${y}" width="3600" height="${h}" fill="${f}"/>`;
const grad = (id, a, b, c = '') => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/>${c && `<stop offset=".55" stop-color="${c}"/>`}<stop offset="1" stop-color="${b}"/></linearGradient>`;
const glow = (id, c, o = 1) => `<radialGradient id="${id}"><stop stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const podium = (a, b, c) => `<ellipse cx="300" cy="792" rx="250" ry="34" fill="#2a0d17" opacity=".22"/><path d="M96 752V776A204 30 0 0 0 504 776V752Z" fill="${b}"/><ellipse cx="300" cy="752" rx="204" ry="30" fill="${a}"/><ellipse cx="300" cy="752" rx="204" ry="30" fill="none" stroke="${c}" stroke-width="1.5"/><ellipse cx="300" cy="756" rx="82" ry="11" fill="url(#foot)"/>`;
const drape = (x, w, flip) => { let d = ''; for (let i = 0; i < 9; i++) d += `<rect x="${x + i * w / 9}" y="-1000" width="${w / 9 + 1}" height="1716" fill="url(#cur)"/>`; return `<g${flip ? ' transform="translate(600 0) scale(-1 1)"' : ''}>${d}</g>`; };
const SCENES = {
  phong: { name: 'Phòng thử', wall: '#e9c4c6', draw: () => `<defs>${grad('wl', '#f3dcda', '#dba9b0')}${grad('fl', '#b9808a', '#8f5763')}${glow('lit', '#fff', .85)}${glow('foot', '#2a0d17', .5)}<linearGradient id="cur"><stop stop-color="#5d1730"/><stop offset=".45" stop-color="#8c2c4b"/><stop offset="1" stop-color="#4b1024"/></linearGradient></defs>
    ${wide(-1000, 1716, 'url(#wl)')}<ellipse cx="300" cy="330" rx="420" ry="520" fill="url(#lit)"/>${drape(-700, 640)}${drape(-700, 640, 1)}${wide(716, 1200, 'url(#fl)')}${wide(706, 10, '#f7e6e4')}${podium('#fbf1ee', '#d9b9b8', '#fff')}` },
  tet: { name: 'Phố Tết', wall: '#8e1626', draw: () => `<defs>${grad('wl', '#7d1022', '#c4362f', '#a41d2b')}${grad('fl', '#6b1a1c', '#3f0d14')}${glow('bk', '#ffd166', .75)}${glow('pk', '#ff9db0', .8)}${glow('lit', '#ffcf8a', .6)}${glow('foot', '#1c0508', .6)}</defs>
    ${wide(-1000, 1716, 'url(#wl)')}<ellipse cx="300" cy="360" rx="430" ry="500" fill="url(#lit)"/>${[[60,90,60],[150,210,34],[20,330,46],[-90,180,80],[-220,80,60],[-160,380,50],[-330,280,70],[520,110,48],[590,260,64],[700,120,84],[760,340,52],[880,220,66],[470,30,30],[980,90,60],[-420,120,54]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#bk)"/>`).join('')}${[[560,420,60],[640,470,80],[720,430,70],[40,480,70],[-50,520,90],[-140,470,64],[830,500,90],[-260,520,90]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#pk)"/>`).join('')}
    ${wide(716, 1200, 'url(#fl)')}${podium('#e8b04a', '#9c6420', '#ffe2a0')}` },
  tron: { name: 'Nền trơn', wall: '#eceaeb', draw: () => `<defs>${grad('wl', '#f6f5f5', '#dcd8da')}${glow('foot', '#2a0d17', .42)}${glow('lit', '#fff', 1)}</defs>${wide(-1000, 1800, 'url(#wl)')}${wide(716, 1200, '#d5d0d2')}<ellipse cx="300" cy="716" rx="900" ry="90" fill="#d9d5d7"/><ellipse cx="300" cy="330" rx="420" ry="480" fill="url(#lit)"/><ellipse cx="300" cy="758" rx="120" ry="15" fill="url(#foot)"/>` },
};
const bodySVG = g => `<image href="assets/${g}.webp" width="600" height="800"/>`;
