// 名著数据的校验规则，供 check.mjs 和 check-works.mjs 共用。
// 字段说明见 src/34-works-a.js 文件头。
export const REGIONS = ['cn', 'we', 'wa', 'in', 'ot'];
export const GENRES = ['lit', 'his', 'phi', 'rel', 'pol', 'soc', 'sci', 'mil'];

const need = (w, k, tag, flag) => { if (typeof w[k] !== 'string' || !w[k].trim()) flag(`${tag}: 缺少字段 ${k}`); return typeof w[k] === 'string' ? w[k] : ''; };

export function validateWorks(list, { evIds, eraOf }, flag) {
  const seen = new Map();
  list.forEach(w => {
    const tag = `著作《${w && w.t}》`;
    if (!w || typeof w !== 'object') { flag('名著导读：有一项不是对象'); return; }
    ['t', 'a', 'y', 's', 'bg', 'ct', 'rd', 'im', 'tip'].forEach(k => need(w, k, tag, flag));
    if (!eraOf(w.k)) flag(`${tag}: 排序年份 k=${w.k} 不在任何时代的范围内，或不是数字`);
    const byK = eraOf(w.k);
    if (byK && byK !== w.e) flag(`${tag}: 时代代码 e=${w.e} 与排序年份 k=${w.k}（应属 ${byK}）不一致`);
    if (!REGIONS.includes(w.r)) flag(`${tag}: 地区代码 r=${w.r} 无效（可选 ${REGIONS.join(' / ')}）`);
    if (!GENRES.includes(w.g)) flag(`${tag}: 体裁代码 g=${w.g} 无效（可选 ${GENRES.join(' / ')}）`);
    if (w.t && w.t.length > 14) flag(`${tag}: 书名超过 14 个字`);
    if (seen.has(w.t)) flag(`${tag}: 书名重复（与 ${seen.get(w.t)} 重复）`);
    seen.set(w.t, tag);
    if (!Array.isArray(w.ex) || w.ex.length < 2 || w.ex.length > 3) flag(`${tag}: ex 应为 2—3 段名句的数组`);
    (Array.isArray(w.ex) ? w.ex : []).forEach((q, i) => {
      const t2 = `${tag} 第 ${i + 1} 段名句`;
      if (!q || typeof q !== 'object') { flag(`${t2}: 不是对象`); return; }
      need(q, 'q', t2, flag); need(q, 'src', t2, flag);
      ['o', 'tr'].forEach(k => { if (q[k] !== undefined && (typeof q[k] !== 'string' || !q[k].trim())) flag(`${t2}: ${k} 若提供必须是非空字符串，否则请删掉`); });
    });
    if (w.ev !== null && w.ev !== undefined && !evIds.has(w.ev)) flag(`${tag}: 关联事件 ${w.ev} 不存在`);
    const texts = [w.t, w.orig || '', w.a, w.y, w.s, w.bg, w.ct, w.rd, w.im, w.tip, ...(Array.isArray(w.ex) ? w.ex.flatMap(q => [q.q || '', q.o || '', q.tr || '', q.src || '']) : [])];
    texts.forEach(s => {
      if (/['`\\]/.test(s)) flag(`${tag}: 含有半角引号、反斜杠或反引号（外文撇号请用 ’）`);
      if (/<|>/.test(s)) flag(`${tag}: 含有尖括号`);
      if (/\bTODO\b|待补|FIXME/.test(s)) flag(`${tag}: 含有未完成的标记`);
      if (/[\uFFFD]/.test(s)) flag(`${tag}: 含有乱码字符`);
    });
  });
}

// 按时代范围判断某个年份属于哪个时代（边界年份两可时返回先匹配到的）
export function eraChecker(ERAS) {
  const list = ERAS.filter(e => !e.log);
  return k => (typeof k !== 'number' || !Number.isFinite(k)) ? null : (list.find(e => k >= e.start && k <= e.end) || {}).id || null;
}
