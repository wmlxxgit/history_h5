// 名著导读 · 合并各组数据（各组文件：src/3x-works-*.js），按成书年份排序
const WORK_REGIONS=[['cn','中国'],['we','西方'],['wa','西亚 · 北非'],['in','印度 · 南亚'],['ot','其他地区']];
const WORK_GENRES={lit:'文学',his:'史学',phi:'哲学',rel:'宗教',pol:'政治 · 法律',soc:'社会 · 经济',sci:'科学',mil:'军事',ref:'典籍 · 工具书'};
const WORKS=[].concat(WORKS_A,WORKS_B,WORKS_C,WORKS_D,WORKS_E,WORKS_F||[],WORKS_G,WORKS_H,WORKS_I,
  WORKS_J||[],WORKS_K||[],WORKS_L||[],WORKS_M||[],WORKS_N||[],WORKS_O||[],WORKS_P||[],WORKS_Q||[],WORKS_R||[]).sort((a,b)=>a.k-b.k);
WORKS.forEach((w,i)=>{ w._i=i; }); // 在名著导读里的序号，时间线详情用它来跳转
