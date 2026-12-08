// 把 Natural Earth 陆地轮廓压缩成页面用的紧凑字符串。
// 用法: node tools/build-map.mjs <输入.geojson> <输出.js>
import fs from 'node:fs';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('用法: node tools/build-map.mjs <输入.geojson> <输出.js>');
  process.exit(1);
}

// 等距圆柱投影，纬度截取 85°N—60°S，去掉两极的空白
const W = 1000;
const LAT_MAX = 85;
const LAT_MIN = -60;
const H = (W * (LAT_MAX - LAT_MIN)) / 360;
const EPS = 0.55; // 简化容差（以地图坐标为单位）
const MIN_AREA = 1.6; // 丢弃过小的岛屿

const proj = (lon, lat) => [(lon + 180) / 360 * W, (LAT_MAX - lat) / 360 * W];

function dp(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let d;
      if (len2 === 0) d = Math.hypot(px - ax, py - ay);
      else {
        let t = ((px - ax) * dx + (py - ay) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps && idx > 0) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

function simplifyRing(pts) {
  // 闭合环：以首个点和离它最远的点为锚，分两段简化
  let far = 0, farD = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]);
    if (d > farD) { farD = d; far = i; }
  }
  if (far === 0) return [pts[0]];
  const s1 = dp(pts.slice(0, far + 1), EPS);
  const s2 = dp(pts.slice(far).concat([pts[0]]), EPS);
  return s1.concat(s2.slice(1, -1));
}

function area(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

const gj = JSON.parse(fs.readFileSync(inPath, 'utf8'));
const out = [];
let rawPts = 0, dropped = 0, split = 0;

function pushRing(lons, lats) {
  let pts = lons.map((lon, i) => proj(lon, lats[i]));
  rawPts += pts.length;
  pts = simplifyRing(pts).map(([x, y]) => [Math.round(x), Math.round(y)]);
  // 去掉取整后重合的相邻点
  pts = pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return i === pts.length - 1 || p[0] !== q[0] || p[1] !== q[1];
  });
  if (pts.length < 4 || area(pts) < MIN_AREA) { dropped++; return; }
  let s = `${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    s += ` ${pts[i][0] - pts[i - 1][0]} ${pts[i][1] - pts[i - 1][1]}`;
  }
  out.push(s);
}

for (const f of gj.features) {
  const g = f.geometry;
  if (!g) continue;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const poly of polys) {
    for (const ring of poly) {
      const lats = ring.map((p) => p[1]);
      if (Math.max(...lats) < LAT_MIN) continue; // 南极洲在截取范围之外
      const lons = ring.map((p) => p[0]);
      const crosses = Math.max(...lons) > 150 && Math.min(...lons) < -150;
      if (!crosses) { pushRing(lons, lats); continue; }
      // 跨 180° 经线的环：各画一份贴在左右两侧
      split++;
      pushRing(lons.map((l) => (l < 0 ? l + 360 : l)), lats);
      pushRing(lons.map((l) => (l > 0 ? l - 360 : l)), lats);
    }
  }
}

const body = out.join('|');
const result = `// 世界陆地轮廓（等距圆柱投影，经度 -180..180 → x 0..1000，纬度 85..-60 → y 0..${H.toFixed(2)}）
// 数据来源: Natural Earth 1:110m land (-public domain)，经简化与增量编码
const LAND = { w: ${W}, h: ${+H.toFixed(2)}, data: '${body}' };\n`;
fs.writeFileSync(outPath, result, 'utf8');
const nPts = out.reduce((n, r) => n + (r.split(' ').length / 2 - 1), 0);
console.log(`rings=${out.length} points=${nPts} (raw ${rawPts}, dropped ${dropped}, split ${split}) bytes=${result.length}`);
