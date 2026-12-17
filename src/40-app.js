/* ================= 通用工具 ================= */
(function(){
'use strict';
const doc=document, root=doc.documentElement;
root.classList.add('js');
const $=(s,r)=> (r||doc).querySelector(s);
const $$=(s,r)=> Array.from((r||doc).querySelectorAll(s));
const reduceMotion=window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// ---------- 事件扁平化 ----------
const timeOf=e=> e.ago ? -e.ago : e.y;
const trim=n=> (Math.round(n*10)/10).toString().replace(/\.0$/,'');
const yl=(y,a)=> (a?'约':'')+(y<0?'前'+(-y):y)+'年';
function yearLabel(ev){
  if(ev.ago) return '约'+trim(ev.ago/10000)+'万年前';
  let s=yl(ev.y,ev.a);
  if(ev.y2!==undefined && ev.y2!==ev.y) s+='—'+yl(ev.y2,false);
  return s;
}
const EVENTS=[], byId={}, ERA={};
ERAS.forEach(era=>{
  ERA[era.id]=era;
  era.events.slice().sort((a,b)=>timeOf(a)-timeOf(b)).forEach((ev,i)=>{
    ev.era=era.id; ev.id=era.id+'-'+(i+1); ev.label=yearLabel(ev);
    EVENTS.push(ev); byId[ev.id]=ev;
  });
});
const center=ev=> ev.y2!==undefined ? (ev.y+ev.y2)/2 : ev.y;

// ---------- 主题 ----------
const themeColor=$('#theme-color');
function syncThemeColor(){ if(themeColor) themeColor.setAttribute('content', root.getAttribute('data-theme')==='dark'?'#151310':'#f4eee2'); } // 让手机浏览器的地址栏配色与页面一致
$('#theme-btn').addEventListener('click',()=>{
  const next=root.getAttribute('data-theme')==='dark'?'light':'dark';
  root.setAttribute('data-theme',next);
  try{ localStorage.setItem('wh-theme',next); }catch(e){}
  syncThemeColor();
});
syncThemeColor();

// ---------- 顶部进度条与导航状态 ----------
const nav=$('#nav'), progress=$('#progress');
let ticking=false;
function onScroll(){
  nav.classList.toggle('scrolled', scrollY>10);
  const h=doc.documentElement.scrollHeight-innerHeight;
  progress.style.width=(h>0? Math.min(100, scrollY/h*100):0)+'%';
  ticking=false;
}
addEventListener('scroll',()=>{ if(!ticking){ requestAnimationFrame(onScroll); ticking=true; } },{passive:true});
onScroll();

const navLinks=$('#nav-links'), links=$$('a',navLinks);
const spy=new IntersectionObserver(entries=>{
  entries.forEach(en=>{
    if(!en.isIntersecting) return;
    links.forEach(l=>{
      const on=l.getAttribute('href')==='#'+en.target.id;
      l.classList.toggle('active',on);
      if(on && navLinks.scrollWidth>navLinks.clientWidth){
        try{ navLinks.scrollTo({left:l.offsetLeft-(navLinks.clientWidth-l.offsetWidth)/2, behavior:reduceMotion?'auto':'smooth'}); }catch(e){}
      }
    });
  });
},{rootMargin:'-45% 0px -50% 0px'});
links.forEach(l=>{ const t=$(l.getAttribute('href')); if(t) spy.observe(t); });

// ---------- 进场动画（浏览器不支持时直接全部显示） ----------
let ro=null;
if('IntersectionObserver' in window){
  ro=new IntersectionObserver(es=>es.forEach(en=>{
    if(en.isIntersecting){ en.target.classList.add('in'); ro.unobserve(en.target); }
  }),{rootMargin:'0px 0px -6% 0px', threshold:0.04});
}
const reveal=el=>{ if(ro) ro.observe(el); else el.classList.add('in'); };
$$('.reveal').forEach(reveal);

// ---------- 陆地轮廓 ----------
function landPath(){
  let d='';
  LAND.data.split('|').forEach(r=>{
    const n=r.split(' ').map(Number);
    let x=n[0], y=n[1], s='M'+x+' '+y;
    for(let i=2;i<n.length;i+=2){ x+=n[i]; y+=n[i+1]; s+='l'+n[i]+' '+n[i+1]; }
    d+=s+'z';
  });
  return d;
}
const LAND_D=landPath();
$('#hero-bg').innerHTML='<svg viewBox="0 0 '+LAND.w+' '+LAND.h+'" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="'+LAND_D+'"/></svg>';

// ---------- 首屏：数字与“一小时”圆环 ----------
const statEv=$('#stat-ev'); statEv.dataset.count=EVENTS.length;
$$('#hero-stats b').forEach(b=>{ const to=+b.dataset.count;
  if(reduceMotion){ b.textContent=to; return; }
  const t0=performance.now();
  (function tick(t){ const p=Math.min(1,(t-t0)/1100), e=1-Math.pow(1-p,3); b.textContent=Math.round(to*e); if(p<1) requestAnimationFrame(tick); })(t0);
});
(function(){
  const TOTAL=5225, since=y=> y<=0 ? 3200+y : 3199+y, R=132, C=2*Math.PI*R;
  let acc=0, svg='';
  ERAS.filter(e=>e.id!=='pre').forEach(era=>{
    const len=(since(era.end)-since(era.start))/TOTAL*C, gap=2.5;
    svg+='<circle cx="160" cy="160" r="'+R+'" style="stroke:var(--c-'+era.id+')" stroke-dasharray="'+(len-gap).toFixed(1)+' '+(C-len+gap).toFixed(1)+'" stroke-dashoffset="'+(-acc-gap/2).toFixed(1)+'"/>';
    acc+=len;
  });
  const KEYS=[[-551,'孔子诞生'],[476,'西罗马帝国灭亡'],[1492,'哥伦布抵达美洲'],[1914,'第一次世界大战'],[1969,'互联网的前身诞生'],[2026,'现在']];
  let legend='';
  KEYS.forEach(k=>{
    const f=since(k[0])/TOTAL, a=f*2*Math.PI;
    svg+='<line x1="'+(160+Math.cos(a)*110).toFixed(1)+'" y1="'+(160+Math.sin(a)*110).toFixed(1)+'" x2="'+(160+Math.cos(a)*122).toFixed(1)+'" y2="'+(160+Math.sin(a)*122).toFixed(1)+'"/>';
    const s=Math.round(f*3600), mm=String(Math.floor(s/60)).padStart(2,'0'), ss=String(s%60).padStart(2,'0');
    legend+='<li><i></i><span>'+k[1]+'</span><b>'+mm+':'+ss+'</b></li>';
  });
  $('#ring-svg').innerHTML=svg;
  $('#ring-legend').innerHTML=legend;
})();

// ---------- 世纪换算器 ----------
(function(){
  const inp=$('#conv-in'), out=$('#conv-out'), seg=$('#conv-era');
  let sign=-1;
  function calc(){
    const y=parseInt(inp.value,10);
    if(!y || y<1 || y>9999){ out.innerHTML='<b class="conv-big err">请输入 1 到 9999 之间的整数。注意：没有“公元 0 年”。</b>'; return; }
    const bce=sign<0, c=Math.ceil(y/100), pos=bce ? c*100-y+1 : y-(c-1)*100;
    const third=pos<=33?'初期':pos<=66?'中期':'末期';
    let dLabel, dRange;
    if(bce){ const d=Math.floor((y-1)/10)*10; dLabel='公元前'+d+'年代'; dRange='前'+(d+9)+'—前'+d+'年'; }
    else{ const d=Math.floor(y/10)*10; dLabel=d+'年代'; dRange=d+'—'+(d+9)+'年'; }
    const ago=bce ? 2025+y : 2026-y;
    const agoTxt=ago>=0 ? '约 '+ago.toLocaleString('zh-CN')+' 年前' : '距今还有 '+(-ago).toLocaleString('zh-CN')+' 年';
    out.innerHTML='<b class="conv-big">'+(bce?'公元前 ':'')+c+' 世纪<em>'+third+'</em></b>'+
      '<div class="conv-meta"><span>年代：<b>'+dLabel+'</b>（'+dRange+'）</span><span>距今：<b>'+agoTxt+'</b></span></div>'+
      '<div class="cbar" aria-hidden="true"><i style="left:'+pos+'%"></i><span>初期</span><span>中期</span><span>末期</span></div>';
  }
  function setSign(s){ sign=s; $$('button',seg).forEach(x=>x.classList.toggle('on',+x.dataset.sign===s)); }
  seg.addEventListener('click',e=>{ const b=e.target.closest('button'); if(b){ setSign(+b.dataset.sign); calc(); } });
  inp.addEventListener('input',calc);
  $$('.conv-eg button').forEach(b=>b.addEventListener('click',()=>{ const v=+b.dataset.y; setSign(v<0?-1:1); inp.value=Math.abs(v); calc(); }));
  calc();
})();

/* ================= 时间线 ================= */
(function(){
  const wrap=$('#tl-wrap'), track=$('#tl-track'), detail=$('#detail'), backdrop=$('#backdrop'),
        bar=$('#tl-progress'), thumb=$('i',bar), count=$('#tl-count'), search=$('#tl-search'),
        clearBtn=$('#search-clear'), wide=matchMedia('(min-width:1100px)'), shell=$('#tl-shell');
  const SPAN={anc:130, mid:70, em:30, ind:10, con:7};
  let P, pos={}, eraOffset={}, current=null, region=null, query='', narrow=null;

  // 时代概览卡片
  $('#ev-count').textContent=EVENTS.length;
  $('#era-cards').innerHTML=ERAS.map(era=>'<button class="era-card" type="button" data-era="'+era.id+'" style="--c:var(--c-'+era.id+')"><b>'+esc(era.name)+'</b><small>'+esc(era.range)+'</small><span>'+esc(era.tagline)+'</span><i>'+era.events.length+' 个事件</i></button>').join('');

  // 地区筛选
  const chipsBox=$('#region-chips');
  const regionCount={}; EVENTS.forEach(e=>{ regionCount[e.r]=(regionCount[e.r]||0)+1; });
  function renderChips(){
    chipsBox.innerHTML='<button class="chip'+(region===null?' on':'')+'" type="button" data-r="">全部地区</button>'+
      REGIONS.map(r=>'<button class="chip'+(region===r[0]?' on':'')+'" type="button" data-r="'+r[0]+'">'+r[1]+'</button>').join('');
  }
  chipsBox.addEventListener('click',e=>{
    const b=e.target.closest('.chip'); if(!b) return;
    region=b.dataset.r||null; renderChips(); applyFilter();
    const first=EVENTS.find(ev=>ev._ok); if(region && first) scrollToEvent(first.id, true);
  });

  // 时间比例位置
  function tPos(era,ev){
    let t;
    if(era.log){ const s=Math.log(era.startAgo), e=Math.log(era.endAgo), ago=ev.ago||2025-ev.y; t=(s-Math.log(Math.max(ago,era.endAgo)))/(s-e); }
    else t=(ev.y-era.start)/(era.end-era.start);
    return Math.min(1,Math.max(0,t));
  }

  function build(){
    const isNarrow=innerWidth<640;
    P=isNarrow ? {padL:74,timeW:460,minGap:86,laneH:58,lw:128,head:46,lab:63}
              : {padL:96,timeW:760,minGap:104,laneH:64,lw:162,head:52,lab:60};
    const axisY=P.head+P.lab+P.laneH+13, H=axisY+9+P.lab+2*P.laneH+14;
    track.style.setProperty('--tl-h',H+'px');
    track.style.setProperty('--axis-y',axisY+'px');
    track.style.setProperty('--lw',P.lw+'px');
    pos={}; eraOffset={};
    let offset=0;
    const frag=doc.createDocumentFragment();
    ERAS.forEach(era=>{
      const sec=doc.createElement('section');
      sec.className='era'; sec.dataset.era=era.id;
      sec.innerHTML='<div class="era-head"><b>'+esc(era.name)+'</b><span>'+esc(era.range)+'</span></div><div class="axis"></div>';
      let prev=-1e9;
      eraOffset[era.id]=offset;
      era.events.forEach((ev,j)=>{
        let x=P.padL+tPos(era,ev)*P.timeW;
        x=Math.max(x, prev+P.minGap); prev=x;
        pos[ev.id]=offset+x;
        const up=j%2===0, lane=((j>>1)%2===0)?1:2, off=(lane-1)*P.laneH;
        const b=doc.createElement('button');
        b.type='button'; b.className='ev '+(up?'up':'dn'); b.dataset.id=ev.id;
        b.style.left=x+'px'; b.style.setProperty('--off',off+'px'); b.style.setProperty('--stem',(off+7)+'px');
        b.setAttribute('aria-label',ev.label+' '+ev.t);
        b.innerHTML='<span class="stem"></span><span class="dot"></span><span class="lb"><span class="yr">'+esc(ev.label)+'</span><span class="tt">'+esc(ev.t)+'</span></span>';
        sec.appendChild(b);
      });
      sec.style.width=Math.ceil(prev+P.lw/2+P.padL*0.9)+'px';
      frag.appendChild(sec);
      offset+=parseFloat(sec.style.width);
    });
    track.innerHTML=''; track.appendChild(frag);
    narrow=isNarrow;
    applyFilter();
    updateThumb(); updateFades();
  }

  // 筛选与搜索
  function applyFilter(){
    const q=query.trim().toLowerCase();
    let n=0, first=null;
    EVENTS.forEach(ev=>{
      const ok=(!region||ev.r===region) && (!q || (ev.t+' '+ev.s+' '+ev.p+' '+ev.label).toLowerCase().indexOf(q)>=0);
      ev._ok=ok; if(ok){ n++; if(!first) first=ev; }
      const el=track.querySelector('.ev[data-id="'+ev.id+'"]');
      if(el) el.classList.toggle('dim',!ok);
    });
    const filtering=!!(region||q);
    count.innerHTML=filtering
      ? '找到 <b>'+n+'</b> 个事件'+(region?' · '+esc(REGION_NAME[region]):'')+(q?' · “'+esc(query.trim())+'”':'')
      : '共 <b>'+EVENTS.length+'</b> 个事件，按时间顺序排列';
    if(filtering && n>0) count.innerHTML+=' <button class="text-btn" type="button" data-act="first">跳到第一个结果</button>';
    if(filtering) count.innerHTML+=' <button class="text-btn" type="button" data-act="clear">清除筛选</button>';
    else count.innerHTML+=' <button class="text-btn" type="button" data-act="random">随便看一个</button>';
    clearBtn.classList.toggle('show',!!query);
  }
  count.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]'); if(!b) return;
    if(b.dataset.act==='first'){ const f=EVENTS.find(ev=>ev._ok); if(f) select(f.id,{scroll:true}); }
    else if(b.dataset.act==='clear'){ region=null; query=''; search.value=''; renderChips(); applyFilter(); }
    else if(b.dataset.act==='random'){ select(EVENTS[Math.floor(Math.random()*EVENTS.length)].id); }
  });
  let timer;
  search.addEventListener('input',()=>{ clearTimeout(timer); timer=setTimeout(()=>{ query=search.value; applyFilter(); },140); });
  search.addEventListener('keydown',e=>{ if(e.key==='Enter'){ const f=EVENTS.find(ev=>ev._ok); if(f) select(f.id,{scroll:true}); } });
  clearBtn.addEventListener('click',()=>{ search.value=''; query=''; applyFilter(); search.focus(); });

  // 详情
  function relatives(ev){
    let arr;
    if(ev.ago){ arr=EVENTS.filter(e=>e!==ev && e.ago && Math.abs(Math.log(e.ago/ev.ago))<=Math.log(1.5))
        .sort((a,b)=>Math.abs(Math.log(a.ago/ev.ago))-Math.abs(Math.log(b.ago/ev.ago))); }
    else{ const T=SPAN[ev.era]||60, c=center(ev);
      arr=EVENTS.filter(e=>e!==ev && !e.ago && Math.abs(center(e)-c)<=T*1.6).sort((a,b)=>Math.abs(center(a)-c)-Math.abs(center(b)-c)); }
    return arr.slice(0,5);
  }
  function renderEmpty(){
    detail.innerHTML='<div class="d-empty"><div class="seal">史</div><h3>选一个时刻，开始漫游</h3><p>点击时间线上的任意圆点，这里会展开它的来龙去脉。不知道从哪里开始？</p><button class="btn accent sm" type="button" data-act="random">🎲 随便看一个</button></div>';
  }
  function renderDetail(ev){
    const era=ERA[ev.era], rel=relatives(ev), idx=EVENTS.indexOf(ev), bks=WORKS.filter(x=>x.ev===ev.id);
    detail.innerHTML='<div class="d-inner" style="--era-c:var(--c-'+era.id+')">'+
      '<button class="d-close" type="button" aria-label="关闭详情">×</button>'+
      '<div class="era-tag">'+esc(era.name)+'</div><h3 class="d-date">'+esc(ev.label)+'</h3><span class="d-place">'+esc(ev.p)+'</span>'+
      '<h2 class="d-title">'+esc(ev.t)+'</h2><p class="d-lead">'+esc(ev.s)+'</p>'+
      '<div class="d-body">'+ev.d.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>'+
      '<div class="d-why"><b>为什么重要</b><p>'+esc(ev.w)+'</p></div>'+
      (rel.length?'<div class="d-rel"><h4>同一时期的世界</h4><ul>'+rel.map(r=>'<li><button type="button" data-go="'+r.id+'"><b>'+esc(r.label)+'</b><span><i class="rc" style="--rc:var(--c-'+r.era+')"></i>'+esc(r.t)+'</span></button></li>').join('')+'</ul></div>':'')+
      (bks.length?'<div class="d-rel"><h4>写进了历史的书</h4><ul>'+bks.map(w=>'<li><button type="button" data-work="'+w._i+'"><b>《'+esc(w.t)+'》</b><span><i class="rc" style="--rc:var(--c-'+w.e+')"></i>'+esc(w.a)+'</span></button></li>').join('')+'</ul></div>':'')+
      '<div class="d-nav"><button class="btn ghost sm" type="button" data-nav="-1"'+(idx===0?' disabled':'')+'>← 较早</button><span>'+(idx+1)+' / '+EVENTS.length+'</span><button class="btn ghost sm" type="button" data-nav="1"'+(idx===EVENTS.length-1?' disabled':'')+'>较晚 →</button></div>'+
      '</div>';
    detail.scrollTop=0;
    const scroller=$('.d-inner',detail); if(scroller) scroller.scrollTop=0;
  }
  function select(id,o){
    o=o||{}; current=id;
    const ev=byId[id]; if(!ev) return;
    $$('.ev.sel',track).forEach(n=>n.classList.remove('sel'));
    const el=track.querySelector('.ev[data-id="'+id+'"]'); if(el) el.classList.add('sel');
    renderDetail(ev);
    if(!wide.matches){ detail.classList.add('open'); backdrop.classList.add('on'); lock(); }
    if(o.scroll!==false) scrollToEvent(id, !!o.force);
  }
  function scrollToEvent(id, force){
    const x=pos[id]; if(x===undefined) return;
    const vw=wrap.clientWidth, left=wrap.scrollLeft;
    if(!force && x>left+50 && x<left+vw-50) return;
    const target=Math.min(Math.max(x-vw*0.35,0), wrap.scrollWidth-vw);
    wrap.scrollTo({left:target, behavior:(reduceMotion||force)?'auto':'smooth'});
  }
  function close(){ detail.classList.remove('open'); backdrop.classList.remove('on'); unlock(); }
  // 手机端抽屉打开时锁住背景页面：把 body 设为 fixed 并记住滚动位置，关闭后还原。
  // （iPhone 上单靠 overflow:hidden 锁不住滚动）
  let lockY=0, locked=false;
  function lock(){
    if(locked) return;
    locked=true; lockY=scrollY;
    doc.body.style.top=(-lockY)+'px'; doc.body.classList.add('locked');
  }
  function unlock(){
    if(!locked) return;
    locked=false;
    doc.body.classList.remove('locked'); doc.body.style.top='';
    const sb=root.style.scrollBehavior; root.style.scrollBehavior='auto'; scrollTo(0,lockY); root.style.scrollBehavior=sb;
  }
  // 手机端：在抽屉顶部继续往下拉，即可关闭抽屉
  let tY=null;
  detail.addEventListener('touchstart',e=>{
    if(wide.matches||!detail.classList.contains('open')) return;
    const scroller=$('.d-inner',detail);
    tY=(scroller&&scroller.scrollTop<=0) ? e.touches[0].clientY : null;
  },{passive:true});
  detail.addEventListener('touchmove',e=>{
    if(tY===null) return;
    const dy=e.touches[0].clientY-tY;
    if(dy>8){ detail.classList.add('dragging'); detail.style.transform='translateY('+Math.min(dy,200)+'px)'; }
    else{ detail.style.transform=''; detail.classList.remove('dragging'); }
  },{passive:true});
  function endTouch(e){
    if(tY===null) return;
    const dy=e.changedTouches[0].clientY-tY; tY=null;
    detail.style.transform=''; detail.classList.remove('dragging');
    if(dy>90) close();
  }
  detail.addEventListener('touchend',endTouch);
  detail.addEventListener('touchcancel',endTouch);
  function go(d){
    if(!current) return;
    const i=EVENTS.indexOf(byId[current]), j=Math.min(EVENTS.length-1,Math.max(0,i+d));
    if(j!==i) select(EVENTS[j].id);
  }
  function random(){ select(EVENTS[Math.floor(Math.random()*EVENTS.length)].id); }
  // 供页面其他栏目（如名著导读）调用：跳到并展开某个事件
  doc.addEventListener('wh:select',e=>{ if(e.detail&&byId[e.detail.id]) select(e.detail.id,{scroll:true,force:true}); });

  track.addEventListener('click',e=>{ const b=e.target.closest('.ev'); if(b) select(b.dataset.id,{scroll:false}); });
  detail.addEventListener('click',e=>{
    if(e.target.closest('.d-close')){ close(); return; }
    const g=e.target.closest('[data-go]'); if(g){ select(g.dataset.go); return; }
    // 跳到名著导读里对应的那本书
    const bk=e.target.closest('[data-work]'); if(bk){ close(); doc.dispatchEvent(new CustomEvent('wh:work',{detail:{i:+bk.dataset.work}})); return; }
    if(e.target.closest('[data-act="random"]')){ random(); return; }
    const nv=e.target.closest('[data-nav]'); if(nv && !nv.disabled) go(+nv.dataset.nav);
  });
  backdrop.addEventListener('click',close);
  $('#era-cards').addEventListener('click',e=>{
    const b=e.target.closest('.era-card'); if(!b) return;
    wrap.scrollTo({left:eraOffset[b.dataset.era]||0, behavior:reduceMotion?'auto':'smooth'});
  });
  doc.addEventListener('keydown',e=>{
    if(!current) return;
    const tag=(e.target.tagName||'').toLowerCase();
    if(tag==='input'||tag==='textarea'||e.target.isContentEditable) return;
    if(!wide.matches && !detail.classList.contains('open')) return;
    if(e.key==='Escape' && !wide.matches){ close(); return; }
    if(e.key==='ArrowLeft'){ go(-1); e.preventDefault(); }
    else if(e.key==='ArrowRight'){ go(1); e.preventDefault(); }
  });

  // 鼠标拖动平移（触屏使用原生滚动）
  let down=false, sx=0, sl=0, moved=false;
  wrap.addEventListener('pointerdown',e=>{ if(e.pointerType!=='mouse'||e.button!==0) return; down=true; moved=false; sx=e.clientX; sl=wrap.scrollLeft; });
  wrap.addEventListener('pointermove',e=>{
    if(!down) return;
    const dx=e.clientX-sx;
    if(Math.abs(dx)>4){ moved=true; wrap.classList.add('drag'); try{ wrap.setPointerCapture(e.pointerId); }catch(err){} }
    if(moved) wrap.scrollLeft=sl-dx;
  });
  ['pointerup','pointercancel'].forEach(t=>wrap.addEventListener(t,()=>{ down=false; wrap.classList.remove('drag'); }));
  wrap.addEventListener('click',e=>{ if(moved){ e.preventDefault(); e.stopPropagation(); moved=false; } },true);

  // 底部缩略进度条与两端渐隐
  function updateThumb(){
    const sw=wrap.scrollWidth, vw=wrap.clientWidth, sl=wrap.scrollLeft;
    thumb.style.left=(sw? sl/sw*100:0)+'%'; thumb.style.width=(sw? vw/sw*100:100)+'%';
  }
  function updateFades(){
    const max=wrap.scrollWidth-wrap.clientWidth;
    shell.classList.toggle('at-start', wrap.scrollLeft<=2);
    shell.classList.toggle('at-end', wrap.scrollLeft>=max-2);
  }
  wrap.addEventListener('scroll',()=>{ updateThumb(); updateFades(); },{passive:true});
  function jump(e){
    const r=bar.getBoundingClientRect(), f=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width));
    wrap.scrollTo({left:f*wrap.scrollWidth-wrap.clientWidth/2});
  }
  bar.addEventListener('pointerdown',e=>{
    e.preventDefault(); jump(e);
    const mv=ev=>jump(ev), up=()=>{ removeEventListener('pointermove',mv); removeEventListener('pointerup',up); };
    addEventListener('pointermove',mv); addEventListener('pointerup',up);
  });

  wide.addEventListener('change',()=>{ close(); if(current) renderDetail(byId[current]); });

  let rt;
  function onResize(){
    clearTimeout(rt);
    rt=setTimeout(()=>{
      const isNarrow=innerWidth<640;
      if(isNarrow!==narrow){ const ratio=wrap.scrollLeft/Math.max(1,wrap.scrollWidth); build(); wrap.scrollLeft=ratio*wrap.scrollWidth; updateFades(); }
      else{ updateThumb(); updateFades(); }
    },160);
  }
  addEventListener('resize',onResize);
  // 旋转屏幕等场景下，媒体查询的变化比 resize 事件更可靠
  matchMedia('(max-width: 639.98px)').addEventListener('change',onResize);

  renderChips(); build(); renderEmpty();
})();

/* ================= 同时代的人 ================= */
(function(){
  const fmt=y=> y<0 ? '前'+(-y) : y;
  $('#peer-grid').innerHTML=PEERS.map((p,i)=>{
    const b=Math.min.apply(null,p.people.map(x=>x.b)), d=Math.max.apply(null,p.people.map(x=>x.d)), span=d-b;
    return '<article class="card peer reveal"><h3>'+esc(p.t)+'</h3><div class="peer-bars">'+p.people.map((x,k)=>
      '<div class="person"><b>'+esc(x.n)+'</b><div class="ptrack"><div class="pbar'+(k%2?' alt':'')+'" style="left:'+((x.b-b)/span*100).toFixed(1)+'%;width:'+((x.d-x.b)/span*100).toFixed(1)+'%"></div></div><em>'+fmt(x.b)+'—'+fmt(x.d)+'</em></div>').join('')+
      '</div><p class="peer-note">'+esc(p.note)+'</p></article>';
  }).join('');
  $$('#peer-grid .reveal').forEach(reveal);
})();

/* ================= 文明地图 ================= */
(function(){
  const svg=$('#map-svg'), box=$('#map-box'), card=$('#map-card'), tabs=$('#layer-tabs'), cap=$('#map-cap'), shell=$('#map-shell'), mchips=$('#mk-chips'), hint=$('#map-hint');
  const W=LAND.w, H=LAND.h, X=lon=>(lon+180)/360*W, Y=lat=>(85-lat)/360*W;
  let layerId=MAP_LAYERS[0].id, sel=null;

  // 经纬网 + 陆地
  let g='<g class="grat">';
  [0,23.4,-23.4,66.5,-66.5].forEach(lat=>{ g+='<line x1="0" y1="'+Y(lat).toFixed(1)+'" x2="'+1000+'" y2="'+Y(lat).toFixed(1)+'"/>'; });
  for(let lon=-150;lon<=150;lon+=30){ g+='<line x1="'+X(lon).toFixed(1)+'" y1="0" x2="'+X(lon).toFixed(1)+'" y2="'+H.toFixed(1)+'"/>'; }
  g+='</g>';
  svg.innerHTML='<path class="land" fill-rule="evenodd" d="'+LAND_D+'"/>'+g+'<g id="map-routes"></g>';
  const routesG=$('#map-routes');
  const mkBox=doc.createElement('div'); box.appendChild(mkBox);

  function curve(pts){
    const p=pts.map(q=>[X(q[0]),Y(q[1])]);
    if(p.length<3) return 'M'+p.map(q=>q[0]+' '+q[1]).join(' L');
    let d='M'+p[0][0].toFixed(1)+' '+p[0][1].toFixed(1);
    for(let i=0;i<p.length-1;i++){
      const p0=p[i-1]||p[i], p1=p[i], p2=p[i+1], p3=p[i+2]||p2;
      const c1=[p1[0]+(p2[0]-p0[0])/6, p1[1]+(p2[1]-p0[1])/6], c2=[p2[0]-(p3[0]-p1[0])/6, p2[1]-(p3[1]-p1[1])/6];
      d+=' C'+c1[0].toFixed(1)+' '+c1[1].toFixed(1)+' '+c2[0].toFixed(1)+' '+c2[1].toFixed(1)+' '+p2[0].toFixed(1)+' '+p2[1].toFixed(1);
    }
    return d;
  }
  const layer=()=>MAP_LAYERS.find(l=>l.id===layerId);
  // 窄屏下地图比可视区宽，需要横向滑动
  const scroller=()=>box.parentElement;
  const scrollable=()=>{ const sc=scroller(); return sc.scrollWidth>sc.clientWidth+4; };
  function centerOn(x,smooth){
    const sc=scroller(); if(!scrollable()) return;
    const target=Math.min(Math.max(x/W*sc.scrollWidth-sc.clientWidth/2,0),sc.scrollWidth-sc.clientWidth);
    sc.scrollTo({left:target,behavior:(reduceMotion||!smooth)?'auto':'smooth'});
  }
  function updateMapFades(){
    const sc=scroller(), can=scrollable();
    shell.classList.toggle('scrollable',can); mchips.hidden=!can; hint.hidden=!can;
    shell.classList.toggle('at-start',sc.scrollLeft<=2);
    shell.classList.toggle('at-end',sc.scrollLeft>=sc.scrollWidth-sc.clientWidth-2);
  }
  // 选中一个地点：地图上的圆点和下面的地名按钮共用
  function pick(i,center){
    const L=layer(), b=mkBox.children[i]; if(!b) return;
    $$('.mk',mkBox).forEach(x=>x.classList.toggle('on',x===b));
    $$('.chip',mchips).forEach(x=>x.classList.toggle('on',+x.dataset.i===i));
    renderCard(L.markers[i]);
    if(center) centerOn(X(L.markers[i].lon),true);
  }
  function renderCard(m){
    const L=layer(), it=m||L.intro;
    card.innerHTML='<p class="mc-kicker">'+esc(L.name)+'</p><h3>'+esc(it.n||it.title)+'</h3><span class="mc-sub">'+esc(it.s||it.sub)+'</span><p>'+esc(it.d||it.p)+'</p>'+
      '<ul>'+(it.b||[]).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+
      (m?'':'<p class="note">点击地图上的标记，查看每个地点的故事。</p>');
  }
  function render(){
    const L=layer();
    cap.textContent=L.cap;
    $$('button',tabs).forEach(b=>{ const on=b.dataset.layer===layerId; b.classList.toggle('on',on); b.setAttribute('aria-selected',on); });
    routesG.innerHTML=L.routes.map(r=>'<path class="route" style="stroke:'+r.color+'" vector-effect="non-scaling-stroke" d="'+curve(r.pts)+'"/>').join('');
    mkBox.innerHTML=L.markers.map((m,i)=>'<button class="mk '+m.a+'" type="button" style="left:'+(X(m.lon)/W*100).toFixed(3)+'%;top:'+(Y(m.lat)/H*100).toFixed(3)+'%;--mc:'+L.color+'" data-i="'+i+'" aria-label="'+esc(m.n)+'"><i></i><span>'+esc(m.n)+'</span></button>').join('');
    mchips.innerHTML=L.markers.map((m,i)=>'<button class="chip" type="button" data-i="'+i+'">'+esc(m.n)+'</button>').join('');
    sel=null; renderCard(null);
    // 窄屏下地图可横向滑动：把视图对准标记最集中的区域
    if(scrollable()) centerOn(L.markers.reduce((s,m)=>s+X(m.lon),0)/L.markers.length,false);
    updateMapFades();
  }
  tabs.innerHTML=MAP_LAYERS.map(l=>'<button class="tab" type="button" role="tab" data-layer="'+l.id+'"><i style="--tc:'+l.color+'"></i>'+esc(l.name)+'</button>').join('');
  tabs.addEventListener('click',e=>{ const b=e.target.closest('.tab'); if(b && b.dataset.layer!==layerId){ layerId=b.dataset.layer; render(); } });
  mkBox.addEventListener('click',e=>{ const b=e.target.closest('.mk'); if(b) pick(+b.dataset.i,false); });
  mchips.addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(b) pick(+b.dataset.i,true); });
  scroller().addEventListener('scroll',updateMapFades,{passive:true});
  let wasScrollable=scrollable();
  addEventListener('resize',()=>{ // 从宽屏缩到窄屏时，同样把地图对准标记所在区域
    if(scrollable()&&!wasScrollable){ const L=layer(); centerOn(L.markers.reduce((s,m)=>s+X(m.lon),0)/L.markers.length,false); }
    wasScrollable=scrollable(); updateMapFades();
  },{passive:true});
  new IntersectionObserver((es,ob)=>{ if(es[0].isIntersecting){ mkBox.classList.add('in'); ob.disconnect(); } },{threshold:0.2}).observe(box);
  render();
})();

/* ================= 概念 / 迷思 / 书单 / 建议 ================= */
$('#term-count').textContent=TERMS.length;
$('#term-grid').innerHTML=TERMS.map(t=>'<article class="term" style="--c:var(--c-'+t.e+')"><h3>'+esc(t.t)+'</h3><p>'+esc(t.d)+'</p><small>主要属于：'+esc(ERA[t.e].name)+'</small></article>').join('');

$('#myth-list').innerHTML=MYTHS.map((m,i)=>'<details class="myth"'+(i===0?' open':'')+'><summary><span class="x">误</span><span>'+esc(m.m)+'</span><span class="chev" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></summary><div class="body"><p><span class="truth">事实：</span>'+esc(m.d)+'</p></div></details>').join('');

$('#books').innerHTML=BOOKS.map(b=>'<article class="card book"><h3>《'+esc(b.t)+'》</h3><span class="au">'+esc(b.a)+'</span><p>'+esc(b.d)+'</p></article>').join('');
$('#tips').innerHTML=TIPS.map(t=>'<li><div><b>'+esc(t.t)+'</b>'+esc(t.d)+'</div></li>').join('');

/* ================= 名著导读 ================= */
(function(){
  const grid=$('#work-grid'), chips=$('#work-chips'), regions=$('#work-regions'), genres=$('#work-genres'), search=$('#work-search'), clearBtn=$('#work-clear'), status=$('#work-status'), more=$('#work-more'), moreBtn=$('#work-more-btn');
  const list=WORKS.slice().sort((a,b)=>a.k-b.k);
  const PAGE=24; // 两百来张卡片一次铺开太长，先显示一批，其余点按钮再显示
  let era='', region='', genre='', query='', shown=PAGE;
  const count=(key,val)=>list.filter(w=>w[key]===val).length;
  const chev='<span class="chev" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>';
  // 一段名句：外国著作是「外文原文 + 中文译文」对照（o 在上、q 在下，多行原文用 " / " 分隔）；
  // 中国古籍是「原文 + 白话意译」（q 在上、tr 在下）。ol 是原文行的标签（如「阿卡德文转写」），默认写「原文」
  const quote=(q,cls,ol)=>'<blockquote class="quote'+(cls?' '+cls:'')+'">'+
    (q.o?'<p class="o" dir="auto"><bdi>'+esc(ol||'原文')+'</bdi>'+esc(q.o).split(' / ').join('<br>')+'</p>':'')+
    '<p>'+(q.o?'<bdi>译文</bdi>':'')+esc(q.q)+'</p>'+
    (q.tr?'<span class="tr">'+esc(q.tr)+'</span>':'')+
    '<cite>—— '+esc(q.src)+'</cite></blockquote>';
  $('#work-count').textContent=list.length;
  list.forEach((w,i)=>{
    w._hay=[w.t,w.orig||'',w.a,w.s,w.bg,w.ct,w.rd,w.im,w.tip,...w.ex.map(q=>q.o||'')].join(' ').toLowerCase();
    w._min=Math.max(2,Math.round([w.bg,w.ct,w.rd,w.im,w.tip].join('').length/350));
  });
  grid.innerHTML=list.map((w,i)=>
    '<article class="work" data-era="'+w.e+'" data-region="'+w.r+'" data-i="'+i+'" style="--c:var(--c-'+w.e+')">'+
      '<div class="work-h"><div class="work-meta"><span class="era-tag">'+esc(ERA[w.e].name)+'</span><span>'+esc(w.y)+'</span>'+(WORK_GENRES[w.g]?'<span class="genre">'+esc(WORK_GENRES[w.g])+'</span>':'')+'</div>'+
      // 书名里已带《》（如同名著作加作者区分）就原样显示，不再套一层书名号
      '<h3>'+(w.t.indexOf('《')>=0?esc(w.t):'《'+esc(w.t)+'》')+'</h3>'+(w.orig?'<span class="orig">'+esc(w.orig)+'</span>':'')+
      '<p class="au">'+esc(w.a)+'</p></div>'+
      quote(w.ex[0],'',w.ol)+
      '<p class="s">'+esc(w.s)+'</p>'+
      '<details><summary><span>详细解读<small><span class="secs">成书背景 · 内容结构 · 名段解读 · 影响评价 · 阅读建议 · </span>约 '+w._min+' 分钟</small></span>'+chev+'</summary>'+
        '<div class="d"><div class="dq">'+
          '<h4>更多名句</h4>'+w.ex.slice(1).map(q=>quote(q,'sm',w.ol)).join('')+
        '</div><div class="ds">'+
          '<h4>成书背景</h4><p>'+esc(w.bg)+'</p>'+
          '<h4>内容与结构</h4><p>'+esc(w.ct)+'</p>'+
          '<h4>名段解读</h4><p>'+esc(w.rd)+'</p>'+
          '<h4>影响与评价</h4><p>'+esc(w.im)+'</p>'+
          '<h4>阅读建议</h4><p>'+esc(w.tip)+'</p>'+
        '</div></div></details>'+
      (w.ev?'<div class="work-f"><button class="text-btn" type="button" data-ev="'+w.ev+'">在时间线中查看：'+esc(byId[w.ev].t)+' →</button></div>':'<div class="work-f"></div>')+
    '</article>').join('');
  const eras=[]; list.forEach(w=>{ if(eras.indexOf(w.e)<0) eras.push(w.e); });
  chips.innerHTML='<button class="chip on" type="button" data-e="" aria-pressed="true">全部 '+list.length+' 部</button>'+
    eras.map(e=>'<button class="chip" type="button" data-e="'+e+'" aria-pressed="false">'+esc(ERA[e].name)+' <span>'+count('e',e)+'</span></button>').join('');
  regions.innerHTML=WORK_REGIONS.filter(r=>count('r',r[0])).map(r=>'<button class="chip" type="button" data-r="'+r[0]+'" aria-pressed="false">'+esc(r[1])+' <span>'+count('r',r[0])+'</span></button>').join('');
  genres.innerHTML=Object.keys(WORK_GENRES).filter(g=>count('g',g)).map(g=>'<button class="chip" type="button" data-g="'+g+'" aria-pressed="false">'+esc(WORK_GENRES[g])+' <span>'+count('g',g)+'</span></button>').join('');
  function apply(){
    const hit=list.filter(w=>(!era||w.e===era)&&(!region||w.r===region)&&(!genre||w.g===genre)&&(!query||w._hay.indexOf(query)>=0));
    const n=Math.min(shown,hit.length), ids=new Set(hit.slice(0,n).map(w=>list.indexOf(w)));
    $$('.work',grid).forEach(c=>{ c.hidden=!ids.has(+c.dataset.i); });
    $$('.chip',chips).forEach(b=>{ const on=(b.dataset.e||'')===era; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
    $$('.chip',regions).forEach(b=>{ const on=b.dataset.r===region; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
    $$('.chip',genres).forEach(b=>{ const on=b.dataset.g===genre; b.classList.toggle('on',on); b.setAttribute('aria-pressed',on); });
    if(!hit.length) status.textContent='没有找到相符的著作，换个关键词，或再点一次已选中的筛选取消它。';
    else{
      status.innerHTML=(hit.length===list.length?'共 <b>'+list.length+'</b> 部':'筛选出 <b>'+hit.length+'</b> 部')+(hit.length>n?'，已显示 '+n+' 部':'');
    }
    more.hidden=hit.length<=n;
    if(!more.hidden) moreBtn.textContent='再显示 '+Math.min(PAGE,hit.length-n)+' 部（还有 '+(hit.length-n)+' 部）';
    clearBtn.classList.toggle('show',!!query);
  }
  // 展开的卡片占满一整行，内容分两栏（见样式）；toggle 事件不冒泡，所以在捕获阶段监听
  grid.addEventListener('toggle',e=>{
    const d=e.target; if(!d||d.tagName!=='DETAILS') return;
    const card=d.closest('.work'), open=d.open;
    card.classList.toggle('open',open);
    // 展开时先让布局稳定（占满整行），再滚到视野顶部；折叠时滚回卡片头部
    const target=()=>(open?d:card);
    const go=()=>target().scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'});
    if(open){ requestAnimationFrame(go); setTimeout(go,180); } else go();
  },true);
  // 再点一次已选中的筛选，等于取消筛选
  chips.addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b) return; const v=b.dataset.e||''; era=(v&&era===v)?'':v; shown=PAGE; apply(); });
  regions.addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b) return; const v=b.dataset.r; region=(region===v)?'':v; shown=PAGE; apply(); });
  genres.addEventListener('click',e=>{ const b=e.target.closest('.chip'); if(!b) return; const v=b.dataset.g; genre=(genre===v)?'':v; shown=PAGE; apply(); });
  search.addEventListener('input',()=>{ query=search.value.trim().toLowerCase(); shown=PAGE; apply(); });
  clearBtn.addEventListener('click',()=>{ search.value=''; query=''; shown=PAGE; apply(); search.focus(); });
  moreBtn.addEventListener('click',()=>{ shown+=PAGE; apply(); });
  // 从时间线的事件详情跳过来：清掉筛选，展开并滚到对应的那张卡片
  doc.addEventListener('wh:work',e=>{
    const i=+(e.detail&&e.detail.i), card=grid.children[i]; if(!card) return;
    era=''; region=''; genre=''; query=''; search.value=''; shown=Math.max(shown,Math.ceil((i+1)/PAGE)*PAGE); apply();
    const go=()=>card.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'}); // 先滚到卡片，展开后 toggle 监听再对齐到小节
    const d=card.querySelector('details');
    if(d.open){ go(); setTimeout(()=>d.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'}),100); }
    else{ go(); d.open=true; }
  });
  apply();
  const sheetMode=matchMedia('(max-width:1099.98px)');
  // 立即滚到时间线（behavior:'auto' 仍会沿用 html 的 smooth，这里临时关掉）
  function jumpNow(){
    const sb=root.style.scrollBehavior; root.style.scrollBehavior='auto';
    $('#timeline').scrollIntoView(); root.style.scrollBehavior=sb;
  }
  grid.addEventListener('click',e=>{
    const b=e.target.closest('[data-ev]'); if(!b) return;
    // 窄屏下详情是底部抽屉，打开时页面会被锁住，所以先把页面滚到时间线，再打开抽屉
    if(sheetMode.matches) jumpNow();
    doc.dispatchEvent(new CustomEvent('wh:select',{detail:{id:b.dataset.ev}}));
    if(!sheetMode.matches) $('#timeline').scrollIntoView({behavior:reduceMotion?'auto':'smooth'});
  });
})();

/* ================= 小测验 ================= */
(function(){
  const box=$('#quiz-box');
  let i=0, score=0, answered=false, orders=[], results=[];
  const shuffle=a=>{ for(let k=a.length-1;k>0;k--){ const r=Math.floor(Math.random()*(k+1)), t=a[k]; a[k]=a[r]; a[r]=t; } return a; };
  function start(){ i=0; score=0; results=[]; orders=QUIZ.map(()=>shuffle([0,1,2,3])); render(); }
  function render(){
    const q=QUIZ[i]; answered=false;
    box.innerHTML='<div class="q-top"><span>第 <b>'+(i+1)+'</b> / '+QUIZ.length+' 题 · 已答对 '+score+' 题</span><div class="q-dots">'+QUIZ.map((_,k)=>'<i class="'+(k<i?(results[k]?'ok':'no'):'')+(k===i?' cur':'')+'"></i>').join('')+'</div></div>'+
      '<p class="q-text">'+esc(q.q)+'</p><div class="q-opts">'+orders[i].map((oi,k)=>'<button class="opt" type="button" data-oi="'+oi+'"><kbd>'+'ABCD'[k]+'</kbd><span>'+esc(q.o[oi])+'</span></button>').join('')+'</div><div class="q-slot"></div>';
  }
  function finish(){
    const wrong=QUIZ.filter((_,k)=>!results[k]);
    const msg=score>=9?['历史达人','你已经掌握了世界史的基本脉络，可以放心去读更深入的书了。']
      : score>=6?['博览群书','框架已经搭起来了。回头看看答错的题涉及的时代，再补一补就更扎实了。']
      : score>=3?['初窥门径','不错的第一步！建议从时间线的“古代文明”重新走一遍，很多线索会串起来。']
      : ['刚刚出发','没关系，每个人都从这里开始。回到时间线，从第一个事件慢慢看起吧。'];
    box.innerHTML='<div class="q-result"><div class="q-score">'+score+'<small> / '+QUIZ.length+'</small></div><h3>'+msg[0]+'</h3><p>'+msg[1]+'</p></div>'+
      (wrong.length?'<div class="q-wrong"><p><b>回顾一下答错的题：</b></p><ol>'+wrong.map(q=>'<li>'+esc(q.q)+'<br><b style="color:var(--c-mid)">正确答案：'+esc(q.o[q.a])+'</b>　'+esc(q.e)+'</li>').join('')+'</ol></div>':'')+
      '<div style="text-align:center"><button class="btn" type="button" id="q-restart">再来一次</button></div>';
    box.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'nearest'});
  }
  box.addEventListener('click',e=>{
    const b=e.target.closest('.opt');
    if(b && !answered){
      answered=true;
      const oi=+b.dataset.oi, q=QUIZ[i], ok=oi===q.a;
      results[i]=ok; if(ok) score++;
      $$('.opt',box).forEach(o=>{ o.disabled=true; if(+o.dataset.oi===q.a) o.classList.add('ok'); else if(o===b) o.classList.add('no'); });
      const last=i===QUIZ.length-1;
      box.querySelector('.q-slot').innerHTML='<div class="q-fb"><b>'+(ok?'回答正确。':'回答错了。')+'</b> '+esc(q.e)+'</div><div class="q-next"><button class="btn sm'+(last?' accent':'')+'" type="button" data-next="'+(last?'end':'next')+'">'+(last?'查看成绩':'下一题 →')+'</button></div>';
      const dots=$$('.q-dots i',box); dots[i].className=ok?'ok':'no';
      return;
    }
    const n=e.target.closest('[data-next]');
    if(n){ if(n.dataset.next==='next'){ i++; render(); } else finish(); return; }
    if(e.target.closest('#q-restart')) start();
  });
  start();
})();
})();
