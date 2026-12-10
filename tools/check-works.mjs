// 校验名著数据文件：node tools/check-works.mjs [文件名 ...]
// 不带参数时检查 src/ 下所有名著文件（含合并后的 WORKS）；带参数时只检查指定的文件，如
//   node tools/check-works.mjs src/35-works-b.js
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { validateWorks, eraChecker } from './works-validate.mjs';

const dir = 'src';
const isData = f => /data/.test(f) && f.endsWith('.js');
const isWorks = f => /works/.test(f) && f.endsWith('.js');
const given = process.argv.slice(2).map(f => path.basename(f));
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && (isData(f) || (given.length ? given.includes(f) : isWorks(f)))).sort();
const code = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const ctx = {};
vm.createContext(ctx);
// const 声明不会挂在全局对象上，所以逐个用标识符取
const pick = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'].map(g => `(typeof WORKS_${g}!=="undefined"?["WORKS_${g}",WORKS_${g}]:null)`).join(',');
vm.runInContext(code + `\nthis.__x={ERAS:(typeof ERAS!=="undefined"?ERAS:[]),WORKS:(typeof WORKS!=="undefined"?WORKS:null),arrays:[${pick}].filter(Boolean)};`, ctx);
const { ERAS, arrays } = ctx.__x;

const timeOf = e => e.ago ? -e.ago : e.y;
const evIds = new Map();
ERAS.forEach(era => era.events.slice().sort((a, b) => timeOf(a) - timeOf(b)).forEach((ev, i) => evIds.set(`${era.id}-${i + 1}`, ev.t)));

// 指定文件时只看该文件里的 WORKS_ 数组；否则看合并后的 WORKS
const lists = given.length ? arrays : [['WORKS', ctx.__x.WORKS]];
const problems = [];
const flag = m => problems.push(m);
const eraOf = eraChecker(ERAS);
let total = 0, chars = 0;
for (const [name, list] of lists) {
  if (!Array.isArray(list)) { flag(`${name} 不是数组（或文件语法有误）`); continue; }
  validateWorks(list, { evIds, eraOf }, flag);
  list.forEach(w => { if (w && typeof w === 'object') { total++; chars += [w.s, w.bg, w.ct, w.rd, w.im, w.tip, ...(w.ex || []).map(q => q.q + (q.tr || ''))].join('').length; } });
  console.log(`${name}: ${list.length} 部`);
}
console.log(`共 ${total} 部，平均每部正文约 ${total ? Math.round(chars / total) : 0} 字`);
if (problems.length) { console.log(`\n发现 ${problems.length} 个问题：`); problems.forEach(p => console.log(' - ' + p)); process.exitCode = 1; }
else console.log('名著数据检查通过，没有发现问题。');
