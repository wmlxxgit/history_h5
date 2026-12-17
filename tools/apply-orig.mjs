// 给已有的名著数据补外文原文：node tools/apply-orig.mjs <patch.json> [...]
// 查看还缺哪些原文（给子智能体出题用）：node tools/apply-orig.mjs --brief [书名,书名…]
//
// patch.json 的格式（书名、段号必须与现有数据一致）：
//   {
//     "罪与罚": {
//       "0": { "o": "外文原文", "q": "可选：对齐原文后改过的译文", "src": "可选：改过的出处" },
//       "2": { "o": "…" },
//       "_ol": "可选：原文行的标签，如 阿卡德文转写"
//     }
//   }
// 只补 o（或替换指定的译文、出处），其余内容一律不动；改完自动比对改动前后的数据，确认没有误改。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { validateWorks, eraChecker } from './works-validate.mjs';

const dir = 'src';
const args = process.argv.slice(2);
if (!args.length) { console.log('用法：node tools/apply-orig.mjs <patch.json> [...]  或  node tools/apply-orig.mjs --brief [书名,书名…]'); process.exit(1); }

// ---------- 读取各分组文件 ----------
function loadFiles() {
  return fs.readdirSync(dir).filter(f => /^3[4-8]-works-.*\.js$/.test(f)).sort().map(f => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    const name = (text.match(/\b(WORKS_[A-Z]+)\s*=\s*\[/) || [])[1];
    if (!name) throw new Error(`${f}: 找不到 WORKS_ 数组`);
    const ctx = {}; vm.createContext(ctx);
    vm.runInContext(text + `\nthis.__a=${name};`, ctx);
    return { f, name, text, works: ctx.__a };
  });
}
function context() {
  const code = fs.readdirSync(dir).filter(f => /data/.test(f) && f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(code + '\nthis.__e=ERAS;', ctx);
  const timeOf = e => e.ago ? -e.ago : e.y, evIds = new Map();
  ctx.__e.forEach(era => era.events.slice().sort((a, b) => timeOf(a) - timeOf(b)).forEach((ev, i) => evIds.set(`${era.id}-${i + 1}`, ev.t)));
  return { evIds, eraOf: eraChecker(ctx.__e) };
}

if (args[0] === '--brief') {
  const want = args[1] ? args[1].split(',') : null;
  const out = [];
  loadFiles().forEach(fl => fl.works.forEach(w => {
    if (w.r === 'cn' || (want && !want.includes(w.t))) return;
    const miss = w.ex.map((q, i) => ({ i, q: q.q, src: q.src })).filter((_, i) => !w.ex[i].o);
    if (!miss.length) return;
    out.push({ file: fl.f, t: w.t, a: w.a, orig: w.orig || '', ex: w.ex.length, missing: miss, have: w.ex.map((q, i) => ({ i, o: q.o })).filter(x => x.o) });
  }));
  out.forEach(x => console.log(JSON.stringify(x)));
  console.error(`共 ${out.length} 部、${out.reduce((n, x) => n + x.missing.length, 0)} 段缺原文`);
  process.exit(0);
}

// ---------- 定位：标出字符串和注释，得到等长的掩码（位置不变） ----------
function mask(text) {
  const out = text.split(''), strings = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "'") { // 字符串里不允许出现半角单引号和反斜杠（校验规则保证），到下一个单引号为止
      const e = text.indexOf("'", i + 1); if (e < 0) throw new Error('有字符串没有闭合');
      strings.push({ start: i + 1, end: e, value: text.slice(i + 1, e) });
      for (let k = i + 1; k < e; k++) out[k] = '·';
      i = e + 1;
    } else if (c === '/' && text[i + 1] === '/') {
      const e = text.indexOf('\n', i), stop = e < 0 ? text.length : e;
      for (let k = i; k < stop; k++) out[k] = ' ';
      i = stop;
    } else if (c === '/' && text[i + 1] === '*') {
      const p = text.indexOf('*/', i + 2), stop = p < 0 ? text.length : p + 2;
      for (let k = i; k < stop; k++) if (out[k] !== '\n') out[k] = ' ';
      i = stop;
    } else i++;
  }
  return { masked: out.join(''), strings };
}
const keyOf = (m, a, tok) => { const mm = m.masked.slice(a, tok.start - 1).match(/([A-Za-z_]+)\s*:\s*$/); return mm ? mm[1] : ''; }; // tok.start 是引号里面的第一个字符，所以要退一格
const fieldTok = (m, a, b, key) => m.strings.find(x => x.start > a && x.end < b && keyOf(m, a, x) === key);
function findWork(m, title) {
  const hits = m.strings.filter(s => s.value === title && keyOf(m, Math.max(0, s.start - 80), s) === 't');
  if (hits.length !== 1) throw new Error(`书名「${title}」找到 ${hits.length} 处（应恰好 1 处）`);
  const s = hits[0], before = m.masked.slice(0, s.start - 1).replace(/\s+$/, ''); // 退一格越过书名前的引号
  if (!before.endsWith('{t:')) throw new Error(`书名「${title}」前面不是对象的开头`);
  const objStart = before.length - 3, exPos = m.masked.indexOf('ex:[', s.end);
  if (exPos < 0) throw new Error(`书名「${title}」找不到 ex 数组`);
  const objs = []; let depth = 1;
  for (let i = exPos + 4; i < m.masked.length && depth > 0; i++) { // exPos + 4 是 [ 的后面一个字符
    const c = m.masked[i];
    if (c === '{') { if (depth === 1) objs.push({ start: i }); depth++; }
    else if (c === '}') { depth--; if (depth === 1) objs[objs.length - 1].end = i; }
    else if (c === '[') depth++;
    else if (c === ']') depth--;
  }
  return { objStart, objs };
}
// 原文写进 JS 字符串前的整理：去掉方向控制字符，换行并成 " / "，撇号统一成 ’
function clean(s, what) {
  if (typeof s !== 'string' || !s.trim()) throw new Error(`${what} 不是非空字符串`);
  let t = s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\r/g, '').trim();
  t = t.replace(/[ \t]*\n\s*/g, ' / ').replace(/[ \t]{2,}/g, ' ').replace(/'/g, '’');
  if (/[\\`<>]/.test(t)) throw new Error(`${what} 含反斜杠、反引号或尖括号`);
  return t;
}

const files = loadFiles(), byFile = new Map(files.map(f => [f.f, f])), titleMap = new Map();
files.forEach(fl => fl.works.forEach((w, i) => titleMap.set(w.t, { fl, i })));
const rules = context();
// 校验规则里有一条「外国著作每段都要有原文」，补完之前别的书本来就会报；所以只看这次改动有没有带来新的问题
const oldProbs = new Map();
files.forEach(fl => { const p = []; validateWorks(fl.works, rules, x => p.push(x)); oldProbs.set(fl.f, p); });

// ---------- 读 patch ----------
const fix = new Map(); // 书名 -> { ol, quotes: Map(段号 -> {o,q,src}) }
const problems = [], errs = [];
for (const p of args) {
  let data;
  try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { errs.push(`${p}: 不是合法的 JSON（${e.message}）`); continue; }
  for (const [title, ent] of Object.entries(data)) {
    if (typeof ent !== 'object' || !ent) { errs.push(`「${title}」的值不是对象`); continue; }
    const loc = titleMap.get(title);
    if (!loc) { errs.push(`「${title}」：数据里没有这部书（书名要完全一致）`); continue; }
    const w = loc.fl.works[loc.i], one = { title, ol: '', quotes: new Map() };
    for (const [k, v] of Object.entries(ent)) {
      if (k === '_ol') { try { one.ol = clean(v, `「${title}」的 _ol`); } catch (e) { errs.push(e.message); } continue; }
      const idx = +k;
      if (!(Number.isInteger(idx) && idx >= 0 && idx < w.ex.length)) { errs.push(`「${title}」：段号 ${k} 不存在（这部书只有 ${w.ex.length} 段名句）`); continue; }
      try {
        if (typeof v === 'string') { if (!v.trim()) throw new Error('原文是空的'); one.quotes.set(idx, { o: clean(v, `「${title}」第 ${idx + 1} 段的 o`) }); }
        else {
          if (typeof v.o !== 'string' || !v.o.trim()) throw new Error(`「${title}」第 ${idx + 1} 段缺少 o（补原文必须给 o；只给译文或出处不会被采用）`);
          const q = { o: clean(v.o, `「${title}」第 ${idx + 1} 段的 o`) };
          if (v.q !== undefined) { if (typeof v.q !== 'string' || !v.q.trim()) throw new Error(`「${title}」第 ${idx + 1} 段的 q 是空的`); q.q = clean(v.q, `「${title}」第 ${idx + 1} 段的 q`); }
          if (v.src !== undefined) { if (typeof v.src !== 'string' || !v.src.trim()) throw new Error(`「${title}」第 ${idx + 1} 段的 src 是空的`); q.src = clean(v.src, `「${title}」第 ${idx + 1} 段的 src`); }
          one.quotes.set(idx, q);
        }
      } catch (e) { errs.push(e.message); }
    }
    if (one.ol || one.quotes.size) { const old = fix.get(title); if (old) { old.quotes = new Map([...old.quotes, ...one.quotes]); old.ol = old.ol || one.ol; } else fix.set(title, one); }
  }
}

// ---------- 逐文件改写 ----------
const before = new Map(files.map(fl => [fl.f, JSON.parse(JSON.stringify(fl.works))]));
let done = 0, replaced = 0;
for (const { title, ol, quotes } of fix.values()) {
  const loc = titleMap.get(title), fl = loc.fl;
  let m; try { m = mask(fl.text); } catch (e) { errs.push(`${fl.f}: ${e.message}`); continue; }
  let wpos; try { wpos = findWork(m, title); } catch (e) { errs.push(e.message); continue; }
  const edits = [];
  if (ol) edits.push({ start: wpos.objStart + 1, end: wpos.objStart + 1, text: `ol:'${ol}',` });
  for (const [idx, q] of quotes) {
    const ob = wpos.objs[idx];
    if (!ob || ob.end === undefined) { errs.push(`「${title}」第 ${idx + 1} 段：定位失败`); continue; }
    const oTok = fieldTok(m, ob.start, ob.end, 'o');
    if (q.o !== undefined) edits.push(oTok ? { start: oTok.start, end: oTok.end, text: q.o } : { start: ob.start + 1, end: ob.start + 1, text: `o:'${q.o}',` });
    const qTok = fieldTok(m, ob.start, ob.end, 'q'), sTok = fieldTok(m, ob.start, ob.end, 'src');
    if (q.q !== undefined) { if (qTok) edits.push({ start: qTok.start, end: qTok.end, text: q.q }); else errs.push(`「${title}」第 ${idx + 1} 段：这一段没有 q 字段，无法替换译文`); }
    if (q.src !== undefined) { if (sTok) edits.push({ start: sTok.start, end: sTok.end, text: q.src }); else edits.push({ start: ob.start + 1, end: ob.start + 1, text: `src:'${q.src}',` }); }
    if ((q.q !== undefined || q.src !== undefined) && !oTok && q.o === undefined) errs.push(`「${title}」第 ${idx + 1} 段：只改译文不改原文没有意义，已跳过译文`);
  }
  if (!edits.length) continue;
  let text = fl.text;
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    if (/['\\`<>]/.test(e.text) && e.text.startsWith(`o:'`) === false && !/^ol:'/.test(e.text) && !/^src:'/.test(e.text)) { errs.push(`「${title}」：替换内容含特殊字符，整部书未改`); text = null; break; }
    text = text.slice(0, e.start) + e.text + text.slice(e.end);
  }
  if (text === null) continue;
  fl.text = text; done += quotes.size; replaced += [...quotes.values()].filter(q => q.q !== undefined).length;
  fl.ok = fl.ok || { n: 0, q: 0 }; // 同一个文件里可能有多部书，逐部累加
  fl.ok.n += quotes.size; fl.ok.q += [...quotes.values()].filter(q => q.q !== undefined).length;
}
let written = 0;
for (const fl of byFile.values()) {
  if (!fl.ok) continue;
  // 先在内存里求值、校验，再写盘
  const ctx = {}; vm.createContext(ctx);
  try { vm.runInContext(fl.text + `\nthis.__a=${fl.name};`, ctx); } catch (e) { errs.push(`${fl.f}: 改完后语法有误，没有写盘（${e.message}）`); done -= fl.ok.n; replaced -= fl.ok.q; continue; }
  const probs = [];
  validateWorks(ctx.__a, rules, x => probs.push(x));
  const was = new Set(oldProbs.get(fl.f));
  const fresh = probs.filter(x => !was.has(x));
  // 对比：除这次补的 o / q / src（以及 ol）之外，任何字段都不能变
  ctx.__a.forEach((w, i) => {
    const old = JSON.parse(JSON.stringify(before.get(fl.f)[i])), now = JSON.parse(JSON.stringify(w));
    const mine = fix.get(w.t) && titleMap.get(w.t).fl === fl ? fix.get(w.t) : null;
    if (mine && mine.ol) { delete old.ol; delete now.ol; }
    if (old.ex.length !== now.ex.length) probs.push(`${fl.f}《${w.t}》：名句段数变了`);
    old.ex.forEach((q, j) => {
      const f = mine && mine.quotes.get(j);
      if (f) { ['o', 'q', 'src'].forEach(k => { if (f[k] !== undefined) { delete q[k]; delete now.ex[j][k]; } }); }
    });
    if (JSON.stringify(old) !== JSON.stringify(now)) fresh.push(`${fl.f}《${w.t}》：补原文之外的内容被改动了`);
  });
  if (fresh.length) { errs.push(...fresh, `${fl.f}: 这一文件有问题，没有写盘`); done -= fl.ok.n; replaced -= fl.ok.q; continue; }
  fs.writeFileSync(path.join(dir, fl.f), fl.text); written++;
  console.log(`${fl.f}: 补了 ${fl.ok.n} 段原文${fl.ok.q ? `，其中 ${fl.ok.q} 段更新了译文` : ''}`);
}

console.log(`\n改动了 ${written} 个文件，补上原文 ${done} 段${replaced ? `（其中 ${replaced} 段同时更新了译文）` : ''}`);
if (errs.length) { console.log(`\n有 ${errs.length} 处没有采用：`); errs.forEach(e => console.log(' - ' + e)); process.exitCode = 1; }
else console.log('没有发现问题。');
