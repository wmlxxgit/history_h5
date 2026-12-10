// 内容数据的完整性检查：node tools/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { validateWorks, eraChecker } from './works-validate.mjs';

const dir = 'src';
const code = fs.readdirSync(dir).filter(f => /data|works/.test(f) && f.endsWith('.js')).sort()
  .map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(code + '\nthis.__x={ERAS,REGIONS,TERMS,MYTHS,QUIZ,BOOKS,TIPS,PEERS,MAP_LAYERS,WORKS,WORK_REGIONS,WORK_GENRES};', ctx);
const { ERAS, REGIONS, TERMS, MYTHS, QUIZ, BOOKS, TIPS, PEERS, MAP_LAYERS, WORKS, WORK_REGIONS, WORK_GENRES } = ctx.__x;

const problems = [];
const flag = m => problems.push(m);
const regions = new Set(REGIONS.map(r => r[0]));
const eraIds = new Set(ERAS.map(e => e.id));
const timeOf = e => e.ago ? -e.ago : e.y;
const titles = new Map();
let total = 0;

ERAS.forEach(era => {
  let prev = -Infinity;
  era.events.forEach((ev, i) => {
    total++;
    const tag = `${era.id}-${i + 1} ${ev.t}`;
    for (const k of ['t', 'p', 'r', 's', 'w']) if (typeof ev[k] !== 'string' || !ev[k].trim()) flag(`${tag}: 缺少字段 ${k}`);
    if (!regions.has(ev.r)) flag(`${tag}: 地区代码无效 ${ev.r}`);
    if (!Array.isArray(ev.d) || !ev.d.length) flag(`${tag}: 缺少正文`);
    ev.d.forEach((p, j) => { if (typeof p !== 'string' || p.length < 20) flag(`${tag}: 第 ${j + 1} 段正文过短`); });
    if (timeOf(ev) < prev) flag(`${tag}: 未按时间先后排列`);
    prev = timeOf(ev);
    if (era.log) {
      if (!ev.ago && !ev.y) flag(`${tag}: 史前事件缺少 ago 或 y`);
    } else {
      if (ev.ago) flag(`${tag}: 不应使用 ago`);
      if (ev.y < era.start) flag(`${tag}: 年份 ${ev.y} 早于时代起点 ${era.start}（事件按开始年份归入时代）`);
    }
    if (titles.has(ev.t)) flag(`${tag}: 标题重复（${titles.get(ev.t)}）`);
    titles.set(ev.t, tag);
    if (ev.t.length > 12) flag(`${tag}: 标题超过 12 个字（时间线上会折成多行）`);
    const all = [ev.t, ev.s, ev.w, ...ev.d].join('');
    if (/['`\\]/.test(all)) flag(`${tag}: 含有特殊字符（半角引号 / 反斜杠）`);
    if (/<|>/.test(all)) flag(`${tag}: 含有尖括号`);
  });
});

TERMS.forEach(t => { if (!eraIds.has(t.e)) flag(`概念 ${t.t}: 时代代码无效`); });
QUIZ.forEach((q, i) => {
  if (q.o.length !== 4) flag(`测验第 ${i + 1} 题：选项不是 4 个`);
  if (!(q.a >= 0 && q.a < 4)) flag(`测验第 ${i + 1} 题：答案索引无效`);
  if (new Set(q.o).size !== 4) flag(`测验第 ${i + 1} 题：选项重复`);
});
PEERS.forEach(p => p.people.forEach(x => { if (x.d <= x.b) flag(`同时代 ${x.n}：生卒年有误`); }));
MAP_LAYERS.forEach(L => {
  L.markers.forEach(m => {
    if (m.lon < -180 || m.lon > 180 || m.lat < -60 || m.lat > 85) flag(`地图标记 ${m.n}: 经纬度超出范围`);
    if (!['r', 'l', 't', 'b'].includes(m.a)) flag(`地图标记 ${m.n}: 标签方位无效`);
  });
});

// 名著导读：规则见 works-validate.mjs；关联事件 id 必须真实存在（id 的生成规则与页面一致）
const evIds = new Map();
ERAS.forEach(era => era.events.slice().sort((a, b) => timeOf(a) - timeOf(b)).forEach((ev, i) => evIds.set(`${era.id}-${i + 1}`, ev.t)));
validateWorks(WORKS, { evIds, eraOf: eraChecker(ERAS) }, flag);
const linked = WORKS.filter(w => w.ev);

console.log(`时代 ${ERAS.length} 个，事件 ${total} 个，概念 ${TERMS.length}，迷思 ${MYTHS.length}，名著 ${WORKS.length}，测验 ${QUIZ.length} 题，书单 ${BOOKS.length}，建议 ${TIPS.length}`);
console.log(ERAS.map(e => `${e.name}(${e.events.length})`).join(' · '));
if (WORKS.length) {
  const by = (key, names) => Object.entries(WORKS.reduce((m, w) => { m[w[key]] = (m[w[key]] || 0) + 1; return m; }, {})).map(([k, n]) => `${names[k] || k} ${n}`).join(' · ');
  console.log('名著分布：' + by('e', Object.fromEntries(ERAS.map(e => [e.id, e.name]))) + ' ｜ ' + by('r', Object.fromEntries(WORK_REGIONS)) + ' ｜ ' + by('g', WORK_GENRES));
  console.log(`名著关联到时间线事件的：${linked.length} 部`);
}
if (problems.length) { console.log(`\n发现 ${problems.length} 个问题：`); problems.forEach(p => console.log(' - ' + p)); process.exitCode = 1; }
else console.log('检查通过，没有发现问题。');
