// 用维基文库核对名著的外文原文：node tools/verify-orig.mjs [书名,书名…] [最低覆盖率] [--fresh]
// 例：node tools/verify-orig.mjs 罪与罚,小王子      node tools/verify-orig.mjs "" 0.85
//
// 做法：每段原文取开头、结尾各一个短语去维基文库做短语检索。检索摘要里就能看到短语开头的，算核实；
// 否则把命中页面的正文取回来，看原文里有多少「连续五个词」（日文是连续六个字）能在正文中找到（覆盖率 cov）。
//   cov = 1     能在维基文库的某个页面里原样找到
//   cov < 最低值 多半是凭印象写的、有出入，或者这本书不在维基文库上（20 世纪的书常见）
//   cov = -1    这次没核对成（被限流或断网）
// 转写的古代文本（阿卡德文、埃及文、巴利文等）没有可检索的原文库，直接跳过。
// 维基文库对匿名高频请求会限流，所以请求放得很慢；核对结果按原文缓存，重跑时只核对新的原文。
// 结果写到 tools/_orig/verify.json；页面正文和核对结果缓存在 tools/_orig/_cache/。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const UA = 'Mozilla/5.0 (compatible; history-page-quote-check/1.0; educational use)';
const outDir = 'tools/_orig', cacheDir = path.join(outDir, '_cache');
fs.mkdirSync(cacheDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const PACE = 3200; // 两次请求至少隔多久（毫秒）
let lastReq = 0, reqCount = 0;

// 书名 → 维基文库语言代码（拉丁字母写的语言之间看不出区别，只能按书名列出来；可以给多个候选）
const LANG = {
  圣经: ['he', 'el'], 古兰经: 'ar', 一千零一夜: 'ar', 历史绪论: 'ar', 医典: 'ar', 光学书: 'ar', 宫间街: 'ar', '伊本·白图泰游记': 'ar',
  塔木德: 'he', 人类简史: 'he', 列王纪: 'fa', 玛斯纳维: 'fa', 蔷薇园: 'fa', 阿克巴则例: 'fa', 我的名字叫红: 'tr',
  薄伽梵歌: 'sa', 罗摩衍那: 'sa', 沙恭达罗: 'sa', 政事论: 'sa', 五卷书: 'sa', 瑜伽经: 'sa', 罗摩功行录: 'hi',
  源氏物语: 'ja', 文明论概略: 'ja', 万叶集: 'ja', 枕草子: 'ja', 平家物语: 'ja', 奥州小道: 'ja', 心: 'ja', 雪国: 'ja', 金云翘传: 'vi',
  荷马史诗: 'el', 历史: 'el', 几何原本: 'el', 俄狄浦斯王: 'el', 伯罗奔尼撒战争史: 'el', 理想国: 'el', 伊索寓言: 'el', 美狄亚: 'el',
  尼各马可伦理学: 'el', 名人传: 'el', 天文学大成: ['el', 'la'], 沉思录: ['el', 'la'],
  埃涅阿斯纪: 'la', 忏悔录: 'la', 哲学的慰藉: 'la', 大宪章: 'la', 神学大全: 'la', 天体运行论: 'la', 自然哲学的数学原理: 'la', 乌托邦: 'la',
  物性论: 'la', '奥维德《变形记》': 'la', 民法大全: 'la', 新工具: ['la', 'en'], 伦理学: ['la', 'nl'],
  '马可·波罗行纪': ['fr', 'it', 'la'], 罗兰之歌: 'fr', 谈谈方法: 'fr', 社会契约论: 'fr', 小王子: 'fr', 第二性: 'fr', 红与黑: 'fr', 论美国的民主: 'fr',
  昆虫记: 'fr', 西西弗神话: 'fr', 松迪亚塔史诗: 'fr',
  神曲: 'it', 君主论: 'it', 堂吉诃德: 'es', 百年孤独: 'es', 法昆多: 'es', 虚构集: 'es', 卢济塔尼亚人之歌: 'pt',
  罪与罚: 'ru', 战争与和平: 'ru', 卡拉马佐夫兄弟: 'ru', 大师与玛格丽特: 'ru',
  共产党宣言: ['de', 'en'], 梦的解析: 'de', 查拉图斯特拉如是说: 'de', 纯粹理性批判: 'de', 浮士德: 'de', 新教伦理与资本主义精神: 'de',
  相对论浅说: 'de', 变形记: 'de', 昨日的世界: 'de',
  安妮日记: 'nl', 卡勒瓦拉: 'fi', 玩偶之家: 'no',
  哈姆雷特: 'en', 独立宣言: 'en', 物种起源: 'en', 坎特伯雷故事: 'en', 利维坦: 'en', 政府论: 'en', 鲁滨逊漂流记: 'en', 汤姆叔叔的小屋: 'en',
  '就业、利息和货币通论': 'en', 科学革命的结构: 'en', '枪炮、病菌与钢铁': 'en', 全球通史: 'en', 一九八四: 'en', 寂静的春天: 'en', 印度自治: 'en',
  先知: 'en', 瓦解: 'en', 吉檀迦利: 'en', 失乐园: 'en', 格列佛游记: 'en', 罗马帝国衰亡史: 'en', 常识: 'en', 联邦党人文集: 'en', 傲慢与偏见: 'en',
  '简·爱': 'en', 瓦尔登湖: 'en', 双城记: 'en', 黑人的灵魂: 'en', 了不起的盖茨比: 'en', 菊与刀: 'en', 老人与海: 'en', 美丽新世界: 'en',
  历史研究: 'en', 时间简史: 'en', 印度的发现: 'en', 午夜之子: 'en', 消除思想的殖民化: 'en',
  '高卢战记': 'la',
  '变形记': 'la',
  '圣本笃会规': 'la',
  '贝奥武甫': 'en',
  '罗兰之歌': 'fr',
  '尼伯龙根之歌': 'de',
  '十日谈': 'it',
  '歌集': 'it',
  '伊索寓言': 'el',
  '失乐园': 'en',
  '格列佛游记': 'en',
  '常识': 'en',
  '抒情歌谣集': 'en',
  '新爱洛伊丝': 'fr',
  '联邦党人文集': 'en',
  '罗马帝国衰亡史': 'en',
  '论美国的民主': 'fr',
  '傲慢与偏见': 'en',
  '战争论': 'de',
  '瓦尔登湖': 'en',
  '红与黑': 'fr',
  '昆虫记': 'fr',
  '卡拉马佐夫兄弟': 'ru',
  '安娜·卡列尼娜': 'ru',
  '草叶集': 'en',
  '情感的教育': 'fr',
  '悲剧的诞生': 'de',
  '黑人的灵魂': 'en',
  '荒原': 'en',
  '尤利西斯': 'en',
  '审判': 'de',
  '了不起的盖茨比': 'en',
  '喧哗与骚动': 'en',
  '一间自己的房间': 'en',
  '美丽新世界': 'en',
  '西西弗神话': 'fr',
  '昨日的世界': 'de',
  '老人与海': 'en',
  '时间简史': 'en',
  '五卷书': 'sa',
  '政事论': 'sa',
  '瑜伽经': 'sa',
  '罗摩功行录': 'hi',
  '印度的发现': 'en',
  '午夜之子': 'en',
  '希瓦迦·辛塔玛尼': 'ta',
  '万叶集': 'ja',
  '枕草子': 'ja',
  '平家物语': 'ja',
  '奥州小道': 'ja',
  '金云翘传': 'vi',
  '卢济塔尼亚人之歌': 'pt',
  '法昆多': 'es',
  '心': 'ja',
  // 只有转写、没有可检索原文库的
  汉谟拉比法典: null, 吉尔伽美什史诗: null, 亡灵书: null, 法句经: null, 阿维斯陀: null, '埃努玛·埃利什': null, 福乐智慧: null, 迷途指津: null,
  诗体埃达: null, 波波尔·乌: null, 阿难陀修道院: null,
};

// 归一化：去掉重音、音符、标点，统一小写，便于跨版本比对
const norm = s => (s || '').normalize('NFC')
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[\u0591-\u05BD\u05BF\u05C1-\u05C5\u05C7]/g, '')
  .normalize('NFD').replace(/[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]/g, '').normalize('NFC')
  .replace(/ё/g, 'е').replace(/ς/g, 'σ').toLowerCase();
const normSpaced = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const normJa = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, '');
const stripTags = h => (h || '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (_, x) => String.fromCodePoint(+x))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

async function getJson(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const wait = PACE - (Date.now() - lastReq);
    if (wait > 0) await sleep(wait);
    lastReq = Date.now(); reqCount++;
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: c.signal }); clearTimeout(t);
      const text = await r.text();
      if (/too many requests|ratelimit/i.test(text.slice(0, 300))) { if (process.env.VDEBUG) console.error('  被限流了，等 90 秒再试'); await sleep(90000); i--; continue; }
      if (r.ok) return JSON.parse(text);
    } catch (e) { if (process.env.VDEBUG) console.error('  ERR', e.name, e.message); }
    await sleep(4000 * (i + 1));
  }
  return null;
}
async function pageText(lang, pageid) {
  const f = path.join(cacheDir, `${lang}_${pageid}.txt`);
  if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const j = await getJson(`https://${lang}.wikisource.org/w/api.php?action=parse&pageid=${pageid}&prop=text&format=json&formatversion=2&disableeditsection=1&disabletoc=1&redirects=1`);
  const txt = j && j.parse && j.parse.text ? stripTags(j.parse.text) : '';
  if (txt) fs.writeFileSync(f, txt);
  return txt;
}
// 短语检索；返回 null 表示这次请求没成功
async function search(lang, phrase) {
  const j = await getJson(`https://${lang}.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent('"' + phrase + '"')}&srlimit=5&srprop=snippet&format=json&formatversion=2`);
  if (!j || !j.query) return null;
  return (j.query.search || []).map(x => ({ pageid: x.pageid, title: x.title, snippet: stripTags(x.snippet) }));
}

async function check(lang, o) {
  const ja = lang === 'ja';
  let shingles;
  if (ja) {
    const s = normJa(o), k = Math.min(6, s.length); shingles = [];
    for (let i = 0; i + k <= s.length; i++) shingles.push(s.slice(i, i + k));
    if (!shingles.length) shingles = [s];
  } else {
    const w = normSpaced(o).split(' ').filter(Boolean), k = 5;
    shingles = w.length < k ? [w.join(' ')] : w.slice(0, w.length - k + 1).map((_, i) => w.slice(i, i + k).join(' '));
  }
  const body = txt => (ja ? normJa(txt) : normSpaced(txt));
  const cov = txt => { if (!txt) return 0; const b = body(txt); let n = 0; shingles.forEach(s => { if (b.includes(s)) n++; }); return n / shingles.length; };
  const words = ja ? null : normSpaced(o).split(' ').filter(Boolean);
  // 检索用的短语：撇号要留在词里（ch’intrate → ch'intrate），否则和维基文库的分词方式对不上
  const qwords = ja ? null : o.replace(/[’‘`´]/g, '\'').split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  const windows = ja ? [normJa(o).slice(0, 24), normJa(o).slice(-24)]
    : (qwords.length <= 10 ? [qwords.join(' ')] : [qwords.slice(0, 8).join(' '), qwords.slice(-8).join(' ')]);
  const head = ph => (ja ? ph.slice(0, 8) : ph.split(' ').slice(0, Math.min(4, ph.split(' ').length)).join(' '));
  let best = { cov: 0, page: '' }, seen = new Set(), failed = false;
  for (const ph of [...new Set(windows.filter(Boolean))]) {
    if (best.cov >= 0.98) break;
    const hits = await search(lang, ph);
    if (hits === null) { failed = true; break; }
    if (!hits.length) continue;
    if (!best.page) best.page = hits[0].title;
    // 短的原文：摘要里能看到短语开头就算核实（短语检索是按词序匹配的）
    const direct = hits.find(h => body(h.snippet).includes(head(ph)));
    if (direct && (!ja ? words.length <= 10 : true)) { best = { cov: 1, page: direct.title }; continue; }
    for (const h of hits.slice(0, 3)) {
      if (seen.has(h.pageid)) continue; seen.add(h.pageid);
      const c = cov(await pageText(lang, h.pageid));
      if (c > best.cov) best = { cov: c, page: h.title };
    }
  }
  return failed && !best.page ? null : best;
}

// ---------- 读数据 ----------
const code = fs.readdirSync('src').filter(f => /data|works/.test(f) && f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join('src', f), 'utf8')).join('\n');
const ctx = {}; vm.createContext(ctx); vm.runInContext(code + '\nthis.__w=WORKS;', ctx);
const argv = process.argv.slice(2).filter(a => a !== '--fresh');
const arg = argv[0] || '', min = +(argv[1] || 0.85);
const want = arg ? new Set(arg.split(',')) : null;
const works = ctx.__w.filter(w => w.r !== 'cn' && (!want || want.has(w.t)) && w.ex.some(q => q.o));
const cacheFile = path.join(cacheDir, 'results.json');
const cache = process.argv.includes('--fresh') || !fs.existsSync(cacheFile) ? {} : JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
const keyOf = (lang, o) => crypto.createHash('sha1').update(lang + '|' + o).digest('hex').slice(0, 16);
const report = [];
let ok = 0, low = 0, skip = 0, none = 0, t0 = Date.now();
for (const w of works) {
  const list = LANG[w.t] ? [].concat(LANG[w.t]) : [];
  const rows = [];
  for (let i = 0; i < w.ex.length; i++) {
    const o = w.ex[i].o; if (!o) continue;
    if (!list.length) { skip++; report.push({ t: w.t, i, lang: '', cov: null, page: '', o }); rows.push(`  跳过 #${i}（没有可检索的原文库）`); continue; }
    let best = null, used = '';
    for (const lang of list) {
      const k = keyOf(lang, o);
      if (cache[k] === undefined) { const r = await check(lang, o); cache[k] = r ? { cov: r.cov, page: r.page } : null; fs.writeFileSync(cacheFile, JSON.stringify(cache), 'utf8'); }
      if (!cache[k]) continue;
      if (!best || cache[k].cov > best.cov) best = cache[k];
      used = lang;
      if (best.cov >= min) break;
    }
    const cov = best ? +best.cov.toFixed(2) : -1;
    report.push({ t: w.t, i, lang: used, cov, page: best ? best.page : '', o });
    if (cov >= min) { ok++; rows.push(`  ✓ #${i} ${cov.toFixed(2)} ${used} · ${best.page}`); }
    else if (cov < 0) { none++; rows.push(`  ? #${i} 这次没核对成（限流或断网）  ← ${o.slice(0, 70)}`); }
    else { low++; rows.push(`  ✗ #${i} ${cov.toFixed(2)} ${used}${best.page ? ' · ' + best.page : ' · 没有检索到'}  ← ${o.slice(0, 70)}`); }
  }
  if (rows.length) { console.log(`《${w.t}》`); rows.forEach(r => console.log(r)); }
}
fs.writeFileSync(path.join(outDir, 'verify.json'), JSON.stringify(report, null, 1), 'utf8');
console.log(`\n核对 ${ok + low + none} 段（发出 ${reqCount} 次请求，用时 ${Math.round((Date.now() - t0) / 1000)} 秒）：核实 ${ok} 段，低于 ${min} 的 ${low} 段，没核对成 ${none} 段；另有 ${skip} 段无法检索。明细见 ${outDir}/verify.json`);
