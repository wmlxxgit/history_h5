// 把 src/ 下的文件按文件名顺序合并成单个 HTML。
// 用法: node tools/build.mjs [输出文件名]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const dir = 'src';
const outName = process.argv[2] || '世界历史科普.html';
const files = fs.readdirSync(dir).sort();

let out = '';
let jsBuf = [];
const flushJs = () => {
  if (!jsBuf.length) return;
  const code = jsBuf.join('\n');
  new vm.Script(code, { filename: 'bundle.js' }); // 只检查语法，不执行
  out += `<script>\n${code}\n</script>\n`;
  jsBuf = [];
};
for (const f of files) {
  const s = fs.readFileSync(path.join(dir, f), 'utf8');
  if (f.endsWith('.js')) { jsBuf.push(s); continue; }
  flushJs();
  if (f.endsWith('.css')) out += `<style>\n${s}\n</style>\n`;
  else out += s + '\n';
}
flushJs();
fs.writeFileSync(outName, out, 'utf8');

const bytes = Buffer.byteLength(out, 'utf8');
console.log(`已生成 ${outName}（${(bytes / 1024).toFixed(1)} KB），共合并 ${files.length} 个文件`);
