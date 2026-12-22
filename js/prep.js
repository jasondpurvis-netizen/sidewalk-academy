/* ---------- Prep list ----------
   A prep list is the hardest thing to teach because it is not a list, it is a judgement:
   how much will tomorrow use, how much is already here, and how big is a batch. This page
   does that sum from the restaurant's own sales and then shows its working on every line,
   so a leader learns the reasoning instead of copying a number.

   What is stored, all in day_items and all with NO date on the row, because Today and the
   Calendar read by date and none of this belongs on either:
     prepcfg    one row   what gets prepped, how big a batch is, how long it keeps
     prepsales  per month title '2026-12', detail {"2026-12-01":{_items:210,cc_plain:72,...}}
     prepcount  per count what somebody counted, and when. Only ever added to, so two people
                counting at once cannot wipe each other out.
     prepmade   per batch what was made, and when. */

/* ===== The sums. Nothing in this block touches the page or the database. ===== */
const PREP_WEEKS=6, PREP_TEST_DAYS=84, PREP_COVER=0.9;

function prepShift(iso,n){ const d=new Date(iso+'T12:00:00'); d.setDate(d.getDate()+n); return isoDate(d); }
function prepDow(iso){ return new Date(iso+'T12:00:00').getDay(); }
function prepOpen(H,iso){ return !!(H[iso] && H[iso]._items>0); }
const _prepHol={}; // asked thousands of times per list, and the answer never changes
function prepHoliday(iso){ const y=iso.slice(0,4);
  if(!_prepHol[y]){ const m={}; try{ usHolidays(+y).forEach(h=>{ m[h.date]=h; }); }catch(e){} _prepHol[y]=m; }
  return _prepHol[y][iso]||null; }
function prepUse(H,iso,item){ const r=H[iso]||{}; let t=0; (item.drivers||[]).forEach(k=>{ t+=(+r[k]||0); }); return Math.max(0,t); }
function prepTrim(vals){ const v=vals.slice().sort((a,b)=>a-b); const u=v.length>=5?v.slice(1,-1):v; return u.length?u.reduce((a,b)=>a+b,0)/u.length:0; }

/* The same weekday over the last six ordinary weeks. Holidays are left out: last
   Thanksgiving week says nothing about a normal Wednesday. */
function prepPast(H,iso,item,upto){
  const out=[]; let d=prepShift(iso,-7);
  for(let i=0;i<20 && out.length<PREP_WEEKS;i++, d=prepShift(d,-7)){
    if(upto && d>upto) continue;
    if(prepOpen(H,d) && !prepHoliday(d)) out.push({iso:d, amt:item?prepUse(H,d,item):H[d]._items});
  }
  return out;
}
/* What the same holiday did last year, against the ordinary weeks before it. No sales on
   the day last year means the doors were shut. */
function prepHolidayFactor(H,iso){
  const h=prepHoliday(iso); if(!h) return null;
  const y=(+iso.slice(0,4))-1; let last=null;
  try{ last=usHolidays(y).find(x=>x.name===h.name); }catch(e){}
  if(!last) return null;
  if(!prepOpen(H,last.date)){
    const known=prepOpen(H,prepShift(last.date,-1))||prepOpen(H,prepShift(last.date,1));
    return (known||h.closed)?{name:h.name,x:0}:null;
  }
  const base=prepTrim(prepPast(H,last.date,null).map(p=>p.amt));
  return base>0?{name:h.name,x:H[last.date]._items/base}:null;
}
/* One day of one item. Seasonal things (pumpkin in October) have no useful Tuesdays yet, so
   when the last fortnight is running at double or half the usual, the fortnight wins. */
function prepDay(H,iso,item,upto){
  const past=prepPast(H,iso,item,upto); let amt=prepTrim(past.map(p=>p.amt)); let how='weekday';
  const end=upto||PREP_LAST(H); let use=0,exp=0,n=0;
  for(let i=0;i<14;i++){ const d=prepShift(end,-i); if(!prepOpen(H,d)||prepHoliday(d)) continue;
    const p=prepPast(H,d,item); if(p.length<3) continue;
    use+=prepUse(H,d,item); exp+=prepTrim(p.map(x=>x.amt)); n++; }
  if(n>=6 && Math.max(use,exp)>=n*2 && (exp===0 || use/exp>=2 || use/exp<=0.5)){
    const busy=prepTrim(prepPast(H,iso,null,upto).map(p=>p.amt)); let all=0,c=0;
    for(let i=0;i<14;i++){ const d=prepShift(end,-i); if(prepOpen(H,d)&&!prepHoliday(d)){ all+=H[d]._items; c++; } }
    amt=(use/n)*(c&&all?busy/(all/c):1); how='recent';
  }
  const hf=prepHolidayFactor(H,iso);
  if(hf) amt*=hf.x;
  return {iso, amt, past, how, holiday:hf};
}
function PREP_LAST(H){ let m=''; for(const k in H) if(k>m && H[k]._items>0) m=k; return m; }
function prepSpan(H,iso,days,item,upto){ const out=[]; for(let i=0;i<days;i++) out.push(prepDay(H,prepShift(iso,i),item,upto)); return out; }

/* The cushion: the extra that would have been enough nine times in ten over the last twelve
   weeks, for a stretch of this many days. Capped, because on something that sells twice a
   day the arithmetic asks for a silly amount. */
function prepCushion(H,item,days){
  const end=PREP_LAST(H), r=[];
  for(let i=days;i<PREP_TEST_DAYS;i++){
    const from=prepShift(end,-i); let f=0,a=0,ok=true;
    for(let k=0;k<days;k++){ const d=prepShift(from,k); if(prepHoliday(d)||!prepOpen(H,d)){ ok=false; break; }
      const p=prepPast(H,d,item,prepShift(from,-1)); if(p.length<4){ ok=false; break; }
      f+=prepTrim(p.map(x=>x.amt)); a+=prepUse(H,d,item); }
    if(ok&&f>0) r.push(a/f);
  }
  if(r.length<10) return 0.25;
  r.sort((a,b)=>a-b);
  return Math.min(1, Math.max(0.05, r[Math.min(r.length-1,Math.floor(PREP_COVER*r.length))]-1));
}
/* What is left right now: the last count, plus anything made since, less what has probably
   sold since -- real sales where they are in, the forecast where they are not. A count is
   taken at close, so the day it was taken has already been used. */
function prepLeft(H,item,counts,made,iso){
  const c=counts.filter(x=>x.item===item.id && x.date<iso).sort((a,b)=>a.date<b.date?1:(a.date>b.date?-1:b.n-a.n))[0];
  if(!c) return null;
  let q=c.qty; const last=PREP_LAST(H);
  made.forEach(m=>{ if(m.item===item.id && m.date>c.date && m.date<iso) q+=m.qty; });
  for(let d=prepShift(c.date,1), i=0; d<iso && i<60; d=prepShift(d,1), i++) q-= d<=last ? prepUse(H,d,item) : prepDay(H,d,item).amt;
  return {qty:Math.max(0,q), counted:c.date, exact:c.date===prepShift(iso,-1), by:c.by||''};
}
/* A Friday that is Christmas is not a cream cheese day, so it is skipped and the batch before
   it has to last longer. */
function prepClosed(H,iso){ const f=prepHolidayFactor(H,iso); return !!(f&&f.x===0); }
function prepIsBatchDay(H,cfg,iso){ return (cfg.batchDays||[]).indexOf(prepDow(iso))>=0 && !prepClosed(H,iso); }
function prepNextBatchDay(H,cfg,iso){ for(let i=1;i<=10;i++) if(prepIsBatchDay(H,cfg,prepShift(iso,i))) return i; return 7; }

/* The decision, for one line on one day. */
function prepLine(H,cfg,item,iso,left){
  /* On a cream cheese day the question is "will it reach the next one?", and if not, make
     enough to be worth the mixer. Any other day it is only "will it get through today?",
     and if not, make just enough to reach the next cream cheese day. */
  const isBatch=item.type==='batch'; const batchDay=isBatch&&prepIsBatchDay(H,cfg,iso);
  const toNext=isBatch?prepNextBatchDay(H,cfg,iso):1;
  const lowDays=batchDay?toNext:1;
  const fillDays=isBatch?(batchDay?Math.max(toNext,+item.fill||1):toNext):Math.max(1,+item.fill||1);
  const cush=prepCushion(H,item,Math.min(lowDays,7)), cushFull=fillDays===lowDays?cush:prepCushion(H,item,Math.min(fillDays,7));
  const span=prepSpan(H,iso,fillDays,item);
  const sum=n=>span.slice(0,n).reduce((a,x)=>a+x.amt,0);
  const need=sum(lowDays)*(1+cush), full=Math.max(need,sum(fillDays)*(1+cushFull));
  const have=left?left.qty:0, step=+item.batch||1;
  let make=0;
  /* Nobody has counted it. Assuming none would tell a new leader to make a hundred pounds
     of something the walk-in is full of, so it asks for the count instead. */
  const uncounted=isBatch&&!left;
  if(have<need&&!uncounted) make=Math.max(0,Math.ceil((full-have)/step-0.02)*step);
  /* Never make more than will be used before it goes off. One batch is the floor: you
     cannot mix a third of one, so the line says so instead of pretending. */
  const perDay=fillDays?sum(fillDays)/fillDays:0; const keep=+item.keeps||0; let tooMuch=false;
  if(isBatch&&make>0&&keep&&perDay>0){ while(make>step && (have+make)/perDay>keep) make-=step; tooMuch=(have+make)/perDay>keep; }
  let daysLeft=0,run=have; for(let i=0;i<21;i++){ const x=i<span.length?span[i].amt:perDay; if(run<x) { daysLeft+=x>0?run/x:0; break; } run-=x; daysLeft++; }
  return {item,iso,uncounted,batchDay,lowDays,fillDays,cush,cushFull,span,need,full,have,left,make,perDay,daysLeft,tooMuch};
}
/* The whole list. Flavours are made out of the plain base, so what they need is added to
   the plain line before it is rounded up to whole batches. */
function prepPlan(H,cfg,counts,made,iso){
  const lines=(cfg.items||[]).map(it=>prepLine(H,cfg,it,iso,prepLeft(H,it,counts,made,iso)));
  lines.forEach(L=>{
    const kids=lines.filter(k=>k.item.madeFrom===L.item.id && k.make>0); if(!kids.length) return;
    L.forFlavours=kids.reduce((a,k)=>a+k.make,0);
    if(L.uncounted) return;   // nobody has counted the base yet: do not tell them to make a full batch on a guess
    const step=+L.item.batch||1; const base=L.have<L.need?L.full:L.need;
    L.make=Math.max(0,Math.ceil((base+L.forFlavours-L.have)/step-0.02)*step);
  });
  return lines;
}
/* ===== end of the sums ===== */

function prepAmt(q,item){
  if(item.show==='lb'){ const lb=Math.round(q/16*4)/4; return lb+' lb'; }
  const n=Math.ceil(q); return n+' '+(item.unit||'');
}
function prepDayName(iso,o){ return new Date(iso+'T12:00:00').toLocaleDateString(undefined,o||{weekday:'long'}); }

async function prepLoad(){
  const [rc,rs,rk,rm]=await Promise.all([
    sb.from('day_items').select('id,detail').eq('kind','prepcfg').order('id',{ascending:false}).limit(1),
    sb.from('day_items').select('id,title,detail').eq('kind','prepsales').order('title'),
    sb.from('day_items').select('id,title,detail').eq('kind','prepcount').order('id',{ascending:false}).limit(400),
    sb.from('day_items').select('id,title,detail').eq('kind','prepmade').order('id',{ascending:false}).limit(400)
  ]);
  const bad=[rc,rs,rk,rm].find(r=>r&&r.error); if(bad) throw bad.error;
  const J=x=>{ try{ return typeof x==='string'?JSON.parse(x||'{}'):(x||{}); }catch(e){ return {}; } };
  const H={}; (rs.data||[]).forEach(r=>Object.assign(H,J(r.detail)));
  const log=rows=>(rows.data||[]).map(r=>{ const d=J(r.detail); return {n:r.id,item:r.title,date:d.date,qty:+d.qty||0,by:d.by}; });
  return {cfg:(rc.data&&rc.data[0])?J(rc.data[0].detail):null, H, counts:log(rk), made:log(rm)};
}

async function vPrep(v){
  if(!canSee('prep')){ go('home'); return; }
  setTitle('Prep list','What to make, and why');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const P=window._prep=await prepLoad();
  prepDraw(v);
}
function prepDraw(v){
  v=v||document.getElementById('view'); const P=window._prep; if(!v||!P) return;
  const today=isoDate(new Date()), tom=prepShift(today,1);
  const iso=state.ctx.day===today?today:tom;
  const last=PREP_LAST(P.H);
  if(!P.cfg||!last){
    v.innerHTML=`<div class="card" style="padding:26px 24px;max-width:560px">
      <div style="font-size:18px;font-weight:600;letter-spacing:-.02em;margin-bottom:6px">Nothing to work from yet</div>
      <div class="faint" style="font-size:15px;line-height:1.55;margin-bottom:16px">The prep list reads your own sales and works out what to make. It needs that sales history first.</div>
      ${prepImportHTML()}</div>`; return;
  }
  const lines=prepPlan(P.H,P.cfg,P.counts,P.made,iso); P.lines=lines;
  const stale=Math.round((new Date(today+'T12:00:00')-new Date(last+'T12:00:00'))/86400000);
  const batchDay=prepIsBatchDay(P.H,P.cfg,iso);
  const hf=prepHolidayFactor(P.H,iso);
  let h=`<div class="row" style="gap:8px;margin-bottom:14px;flex-wrap:wrap;align-items:center">
    <button class="btn${iso===tom?' pri':''}" style="width:auto" onclick="prepPick('${tom}')">Tomorrow</button>
    <button class="btn${iso===today?' pri':''}" style="width:auto" onclick="prepPick('${today}')">Today</button>
    <span style="font-weight:600;font-size:15.5px;margin-left:4px">${esc(prepDayName(iso,{weekday:'long',month:'long',day:'numeric'}))}</span>
    ${batchDay?'<span class="earned"><i class="ti ti-bowl-spoon"></i> Cream cheese day</span>':''}
  </div>`;
  const note=(html,amber)=>`<div class="card" style="padding:12px 16px;margin-bottom:12px;font-size:14px;line-height:1.5;${amber?'background:var(--amber-soft);border-color:var(--amber)':'background:var(--brand-soft);border-color:var(--brand-line)'}">${html}</div>`;
  if(hf&&hf.x===0) h+=note(`<b>${esc(hf.name)}.</b> You were closed last year, so nothing is needed. If you are opening this year, prep by hand.`,true);
  else if(hf) h+=note(`<b>${esc(hf.name)}.</b> Last year it ran ${Math.round(Math.abs(hf.x-1)*100)}% ${hf.x>=1?'busier':'slower'} than a normal ${esc(prepDayName(iso))}, so every line below is adjusted to match.`,true);
  if(stale>9) h+=note(`<b>The sales behind this stop on ${esc(prepDayName(last,{month:'long',day:'numeric'}))}.</b> That is ${stale} days ago. Bring in newer sales before you lean on it.`,true);
  h+=`<div id="prepCater"></div>`;
  const groups=[['batch','Cream cheese',batchDay?'Count these, then make what it says. It has to last until '+prepDayName(prepShift(iso,prepNextBatchDay(P.H,P.cfg,iso)),{weekday:'long',month:'short',day:'numeric'})+'.':'Not a cream cheese day. These only speak up if one will not make it through.'],
                ['slice','Slice for the day','Count what is left at close. Slice the difference.'],
                ['pull','Pull and have ready','No need to count. This is what the day should use.']];
  groups.forEach(g=>{ const L=lines.filter(x=>x.item.type===g[0]); if(!L.length) return;
    L.sort((a,b)=>(b.make>0)-(a.make>0));
    h+=`<div class="sec" style="margin-top:18px">${g[1]}</div><div class="faint" style="font-size:13px;margin:-4px 0 9px">${esc(g[2])}</div><div class="card">`+L.map(x=>prepRow(x)).join('')+`</div>`; });
  if(myRank()>=3) h+=`<details class="card" style="padding:14px 16px;margin-top:18px"><summary style="cursor:pointer;font-weight:600;font-size:14px">Batch sizes and how long things keep</summary>${prepSetupHTML(P.cfg)}</details>`;
  if(myRank()>=4) h+=`<details class="card" style="padding:14px 16px;margin-top:10px"><summary style="cursor:pointer;font-weight:600;font-size:14px">Bring in newer sales</summary><div style="margin-top:10px">${prepImportHTML()}</div></details>`;
  h+=`<div class="faint" style="font-size:12.5px;margin-top:14px;text-align:center">Built from your sales through ${esc(prepDayName(last,{month:'long',day:'numeric'}))}.</div>`;
  v.innerHTML=h;
  prepCatering(iso);
}
function prepRow(L){
  const it=L.item, pull=it.type==='pull'; const left=L.left; const key='pc_'+it.id;
  const verb=it.verb||(it.type==='slice'?'Slice':'Make');
  const act=pull?`Have ${esc(prepAmt(L.need,it))}`:(L.make>0?`${verb} ${esc(prepAmt(L.make,it))}`:(L.uncounted?'Count first':'You\u2019re good'));
  const on=pull||L.make>0;
  const unit=it.show==='lb'?'lb':(it.unit||'');
  const val=left&&left.exact?(it.show==='lb'?Math.round(left.qty/16*100)/100:Math.round(left.qty)):'';
  const ph=left?String(it.show==='lb'?Math.round(left.qty/16*4)/4:Math.round(left.qty)):'';
  const sub=pull?'':(left?(left.exact?`Counted${left.by?' by '+esc(left.by):''}`:`About ${esc(prepAmt(left.qty,it))} left, going by the count on ${esc(prepDayName(left.counted,{weekday:'short',month:'short',day:'numeric'}))}`):(L.uncounted?`Should have ${esc(prepAmt(L.need,it))} on hand`:'Not counted yet, so this assumes none'));
  const madeToday=(window._prep.made||[]).some(m=>m.item===it.id&&m.date===L.iso);
  return `<div style="padding:13px 15px;border-bottom:1px solid var(--line)">
    <div class="row" style="gap:12px;flex-wrap:wrap;align-items:center">
      <div style="flex:1;min-width:140px"><div style="font-weight:600;font-size:15px">${esc(it.name)}</div>${sub?`<div class="faint" style="font-size:12.5px">${sub}</div>`:''}</div>
      ${pull?'':`<label for="${key}" class="row" style="gap:6px;align-items:center;margin:0;font-size:12.5px;color:var(--muted)">On hand <input id="${key}" type="number" inputmode="decimal" min="0" step="any" value="${val}" placeholder="${ph}" onchange="prepCount('${it.id}',this)" style="width:72px;padding:8px;border:1px solid var(--line2);border-radius:8px;font-size:15px;text-align:right;background:var(--card);color:var(--ink)"/> ${esc(unit)}</label>`}
      <div style="min-width:112px;text-align:right;font-weight:700;font-size:15.5px;color:${on?'var(--brand)':(L.uncounted?'var(--amber)':'var(--green)')}">${act}</div>
      ${!pull&&L.make>0?`<button class="btn" style="width:auto;padding:7px 11px;font-size:13px" ${madeToday?'disabled':''} onclick="prepMade('${it.id}')">${madeToday?'\u2713 Done':'Done'}</button>`:''}
    </div>
    <details style="margin-top:6px"><summary style="cursor:pointer;font-size:13px;color:var(--brand);font-weight:560">Why this number</summary><div style="font-size:13.5px;line-height:1.6;margin-top:6px;max-width:64ch">${prepWhy(L)}</div></details>
  </div>`;
}
/* The teaching. Short sentences in the order a good leader thinks them. */
function prepWhy(L){
  const it=L.item, d=L.span[0], A=q=>esc(prepAmt(q,it)); const day=prepDayName(L.iso); const s=[];
  if(d.how==='recent') s.push(`The last two weeks look nothing like the weeks before them, so this goes by the last two weeks. That is about ${A(d.amt)} on a ${esc(day)}.`);
  else if(d.past.length) s.push(`<b>What a ${esc(day)} uses.</b> The last ${d.past.length}: ${d.past.map(p=>A(p.amt)).join(', ')}. ${d.past.length>=5?'Drop the busiest and the slowest and the rest average':'They average'} ${A(prepTrim(d.past.map(p=>p.amt)))}.`);
  if(d.holiday&&d.holiday.x>0) s.push(`<b>It\u2019s ${esc(d.holiday.name)}.</b> Adjusted to what it did last year, that becomes ${A(d.amt)}.`);
  const n=L.lowDays, base=L.span.slice(0,n).reduce((a,x)=>a+x.amt,0);
  if(n>1) s.push(`<b>How long it has to last.</b> ${n} days, until the next cream cheese day. That comes to ${A(base)}.${L.span.slice(1,n).filter(x=>x.holiday).map(x=>x.holiday.x>0?` ${esc(x.holiday.name)} is in there, counted at ${Math.round(x.holiday.x*100)}% of a normal day.`:` ${esc(x.holiday.name)} is in there, counted as closed.`).join('')}`);
  s.push(`<b>The cushion.</b> Add ${Math.round(L.cush*100)}% so a busy day doesn\u2019t run you out. ${n>1?'You need':'That makes'} ${A(L.need)}.`);
  if(it.type!=='pull'){
    s.push(`<b>What\u2019s here.</b> ${L.left?`${A(L.have)}, about ${L.daysLeft>=20?'three weeks':(Math.round(L.daysLeft*2)/2)+' day'+(L.daysLeft>=0.75&&L.daysLeft<1.25?'':'s')} worth.`:(L.uncounted?'Nobody has counted it yet. Type in what you have and it will tell you what to make.':'Nobody has counted it, so this assumes none.')}`);
    if(L.forFlavours) s.push(`<b>The flavors come out of this too.</b> They need ${A(L.forFlavours)} of plain.`);
    if(L.make>0&&it.type==='batch') s.push(`<b>Round to batches.</b> ${L.fillDays>n?`You\u2019re making it anyway, so make enough for ${L.fillDays} days: ${A(L.full)}. `:''}A batch is ${A(+it.batch)}, so ${Math.round(L.make/(+it.batch))} batch${Math.round(L.make/(+it.batch))===1?'':'es'}.`);
    if(L.make===0&&L.left) s.push('That covers it. Make none.');
    if(L.tooMuch) s.push(`<b>Watch this one.</b> Even one batch is more than you\u2019ll sell in the ${it.keeps} days it keeps. Make a smaller batch if you can.`);
  }
  return s.join('<br>');
}
/* Catering is typed in words, so the sum cannot read it. Put it in front of whoever is
   prepping rather than leave it out quietly. */
async function prepCatering(iso){
  const r=await sb.from('day_items').select('title,detail,on_date').eq('kind','catering').eq('done',false).gte('on_date',iso).lte('on_date',prepShift(iso,3)).order('on_date');
  const el=document.getElementById('prepCater'); if(!el||!r||!r.data||!r.data.length) return;
  el.innerHTML=`<div class="card" style="padding:12px 16px;margin-bottom:12px;background:var(--accent-soft);border-color:var(--accent-line);font-size:14px;line-height:1.55"><b>Catering is not in these numbers. Add it on top.</b><br>${r.data.map(x=>`${esc(prepDayName(x.on_date,{weekday:'short',month:'short',day:'numeric'}))}: ${esc(x.title)}`).join('<br>')}</div>`;
}
window.prepPick=function(iso){ state.ctx.day=iso; prepDraw(); };
window.prepCount=async function(id,el){
  const P=window._prep, it=P.cfg.items.find(x=>x.id===id); if(!it) return;
  const raw=String(el.value).trim(); if(raw==='') return;
  const n=Number(raw); if(!(n>=0)){ alert('Type how much is left, as a number.'); return; }
  const iso=state.ctx.day===isoDate(new Date())?isoDate(new Date()):prepShift(isoDate(new Date()),1);
  const rec={date:prepShift(iso,-1),qty:it.show==='lb'?n*16:n,by:((state.profile||{}).name||'').split(' ')[0]};
  el.disabled=true;
  const r=await sb.from('day_items').insert({kind:'prepcount',title:id,on_date:null,detail:JSON.stringify(rec),created_by:state.user.id}).select('id').single();
  if(r.error){ el.disabled=false; alert('That count was not saved.\n\n'+r.error.message); return; }
  P.counts.push({n:r.data.id,item:id,date:rec.date,qty:rec.qty,by:rec.by});
  /* Redrawing here threw away whatever was being typed in the next box. If somebody has
     already moved on to another count, wait until they leave it. */
  const _ae=document.activeElement;
  if(_ae && _ae!==el && _ae.tagName==='INPUT' && document.getElementById('view') && document.getElementById('view').contains(_ae)){ el.disabled=false; window._prepRedrawDue=true; _ae.addEventListener('blur',function(){ setTimeout(function(){ const a=document.activeElement; if(window._prepRedrawDue && !(a&&a.tagName==='INPUT'&&a!==document.body&&state.page==='prep'&&document.getElementById('view').contains(a))){ window._prepRedrawDue=false; if(state.page==='prep'){ const y=window.scrollY; prepDraw(); window.scrollTo(0,y); } } },350); },{once:true}); return; }
  const y=window.scrollY; prepDraw(); window.scrollTo(0,y);
};
window.prepMade=async function(id){
  const P=window._prep, L=(P.lines||[]).find(x=>x.item.id===id); if(!L||!L.make) return;
  if((P.made||[]).some(m=>m.item===id&&m.date===L.iso)) return;
  window._pmBusy=window._pmBusy||{}; if(window._pmBusy[id]) return; window._pmBusy[id]=true;
  const kept=L.make-(L.forFlavours||0); // plain that went into a flavour is not plain on the shelf
  const rec={date:L.iso,qty:Math.max(0,kept),by:((state.profile||{}).name||'').split(' ')[0]};
  const r=await sb.from('day_items').insert({kind:'prepmade',title:id,on_date:null,detail:JSON.stringify(rec),created_by:state.user.id}).select('id').single();
  window._pmBusy[id]=false;
  if(r.error){ alert('That was not saved.\n\n'+r.error.message); return; }
  P.made.push({n:r.data.id,item:id,date:rec.date,qty:rec.qty,by:rec.by});
  const y=window.scrollY; prepDraw(); window.scrollTo(0,y);
};
function prepSetupHTML(cfg){
  const D=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']; const ip=(id,val)=>`<input id="${id}" aria-label="${id}" type="number" min="0" step="any" value="${val==null?'':val}" style="width:64px;padding:6px;border:1px solid var(--line2);border-radius:8px;text-align:right;background:var(--card);color:var(--ink)"/>`;
  let h=`<div style="margin:12px 0 6px;font-size:14px;font-weight:600">Cream cheese days</div><div class="row" style="gap:12px;flex-wrap:wrap">`+D.map((d,i)=>`<label style="display:flex;gap:5px;align-items:center;margin:0;font-weight:400"><input type="checkbox" class="pbd" value="${i}" ${(cfg.batchDays||[]).indexOf(i)>=0?'checked':''}/> ${d}</label>`).join('')+`</div>`;
  h+=`<div style="overflow-x:auto;margin-top:12px"><table style="border-collapse:collapse;font-size:13.5px"><thead><tr style="color:var(--muted);text-align:left"><th style="padding:4px 12px 6px 0">Item</th><th style="padding:4px 12px 6px 0">One batch (lb)</th><th style="padding:4px 12px 6px 0">Make enough for (days)</th><th style="padding:4px 0 6px 0">Keeps (days)</th></tr></thead><tbody>`+
    cfg.items.filter(x=>x.type!=='pull').map(x=>`<tr><td style="padding:4px 12px 4px 0">${esc(x.name)}</td><td style="padding:4px 12px 4px 0">${x.type==='batch'?ip('pb_'+x.id,(+x.batch)/16):''}</td><td style="padding:4px 12px 4px 0">${ip('pf_'+x.id,x.fill)}</td><td style="padding:4px 0">${ip('pk_'+x.id,x.keeps)}</td></tr>`).join('')+`</tbody></table></div>
    <div class="row" style="margin-top:12px;gap:10px;align-items:center"><button class="btn pri" style="width:auto" onclick="prepSaveSetup()">Save</button><span id="prepSetMsg" class="muted" style="font-size:14px"></span></div>`;
  return h;
}
window.prepSaveSetup=async function(){
  const P=window._prep; const cfg=JSON.parse(JSON.stringify(P.cfg)); const num=id=>{ const e=document.getElementById(id); return e&&e.value!==''?Number(e.value):null; };
  cfg.batchDays=[...document.querySelectorAll('.pbd:checked')].map(c=>+c.value);
  if(!cfg.batchDays.length){ alert('Pick at least one cream cheese day.'); return; }
  cfg.items.forEach(x=>{ const b=num('pb_'+x.id), f=num('pf_'+x.id), k=num('pk_'+x.id); if(b>0) x.batch=b*16; if(f>0) x.fill=Math.round(f); if(k!=null) x.keeps=k; });
  const r=await window._replaceKind('prepcfg',{kind:'prepcfg',title:'prepcfg',on_date:null,detail:JSON.stringify(cfg),created_by:state.user.id});
  if(!r.ok){ alert(window._replaceMsg(r)); return; }
  P.cfg=cfg; prepDraw();
};
function prepImportHTML(){ return myRank()>=4?`<div class="faint" style="font-size:13px;margin-bottom:9px">Choose the prep sales file. Days already here are updated and nothing is removed.</div><input type="file" id="prepFile" accept=".json,application/json" onchange="prepImport(this)" style="font-size:14px"/><div id="prepImpMsg" class="muted" style="font-size:14px;margin-top:8px"></div>`:'<div class="faint" style="font-size:14px">Ask an owner to set it up.</div>'; }
window.prepImport=async function(inp){
  const f=inp.files&&inp.files[0]; if(!f) return; const say=t=>{ const m=document.getElementById('prepImpMsg'); if(m) m.textContent=t; };
  let d; try{ d=JSON.parse(await f.text()); }catch(e){ say('That file could not be read.'); return; }
  try{ const n=await prepStore(d); say(n+' days are in.'); setTimeout(()=>{ if(state.page==='prep') vPrep(document.getElementById('view')); },700); }
  catch(e){ say('That did not save. '+(e.message||'')); }
};
/* One row a month. Each month is read, merged and written back, so bringing in one new week
   cannot take away the three before it. */
window.prepStore=async function(d){
  if(!d||d.type!=='heard-prep'||!d.days) throw new Error('This is not a prep sales file.');
  const by={}; let n=0;
  Object.keys(d.days).forEach(k=>{ if(!/^\d{4}-\d\d-\d\d$/.test(k)) return; (by[k.slice(0,7)]=by[k.slice(0,7)]||{})[k]=d.days[k]; n++; });
  if(!n) throw new Error('There are no days in it.');
  const ex=await sb.from('day_items').select('id,title,detail').eq('kind','prepsales'); if(ex.error) throw ex.error;
  for(const m of Object.keys(by).sort()){
    const row=(ex.data||[]).find(x=>x.title===m);
    let r;
    if(row){ let old={}; try{ old=typeof row.detail==='string'?JSON.parse(row.detail||'{}'):(row.detail||{}); }catch(e){}
      r=await sb.from('day_items').update({detail:JSON.stringify(Object.assign(old,by[m]))}).eq('id',row.id); }
    else r=await sb.from('day_items').insert({kind:'prepsales',title:m,on_date:null,detail:JSON.stringify(by[m]),created_by:state.user.id});
    if(r.error) throw r.error;
  }
  if(d.cfg){ // never over the top of settings somebody has already changed here
    const c=await sb.from('day_items').select('id').eq('kind','prepcfg').limit(1); if(c.error) throw c.error;
    if(!(c.data||[]).length){ const r=await sb.from('day_items').insert({kind:'prepcfg',title:'prepcfg',on_date:null,detail:JSON.stringify(d.cfg),created_by:state.user.id}); if(r.error) throw r.error; }
  }
  return n;
};
