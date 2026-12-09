// 把 src/ 下的文件按文件名顺序合并成单个 HTML。
// 用法: node tools/build.mjs [输出文件名]
// 不指定输出文件名时，同时生成 世界历史科普.html（本地双击打开）和 index.html（网站入口），两者内容相同。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const dir = 'src';
const outName = process.argv[2] || '世界历史科普.html';
const outNames = process.argv[2] ? [outName] : [outName, 'index.html'];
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
for (const name of outNames) fs.writeFileSync(name, out, 'utf8');

const bytes = Buffer.byteLength(out, 'utf8');
console.log(`已生成 ${outNames.join('、')}（${(bytes / 1024).toFixed(1)} KB），共合并 ${files.length} 个文件`);
