
async function vLists(v){
  if(!canSee('lists')){ go('home'); return; }
  setTitle('Supply lists','Running lists your team keeps — supplies, orders, whatever you need');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const isAdmin=(typeof myRank==='function')?myRank()>=3:false;
  const [rl,rit]=await Promise.all([ sb.from('day_items').select('*').eq('kind','list').order('created_at'), sb.from('day_items').select('*').eq('kind','listitem').order('created_at') ]);
  const lists=(rl.data||[]).map(x=>{ let d={}; try{d=JSON.parse(x.detail||'{}')}catch(e){} return {id:x.id,name:x.title||'List',icon:d.icon||'📋'}; });
  const items=(rit.data||[]).map(x=>{ let d={}; try{d=JSON.parse(x.detail||'{}')}catch(e){} return {id:x.id,text:x.title||'',list:d.list,by:d.by||'',created:d.created||''}; });
  const inp=''; /* look comes from the one field style; this only carries layout */
  let h=`<div class="card" style="padding:13px 16px;margin-bottom:16px;border-left:4px solid var(--brand)"><div style="font-size:14px;color:var(--ink);line-height:1.55">Make a running list for anything your team tracks &mdash; the <b>supply run</b>, an <b>Amazon</b> order, <b>guest recovery</b>, occasional supplies. Anyone can add to it; check items off as they&rsquo;re handled.</div></div>`;
  if(isAdmin) h+=`<div class="card" style="padding:14px 16px;margin-bottom:16px"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><input id="newListName" placeholder="New list name — e.g. Target run, Amazon, Recovery" onkeydown="if(event.key==='Enter')listCreate()" style="${inp};flex:1;min-width:180px"/><button class="btn pri" style="width:auto" onclick="listCreate()"><i class="ti ti-plus"></i> New list</button></div></div>`;
  if(!lists.length){ h+=`<div class="card" style="padding:24px;text-align:center"><div style="font-size:26px;margin-bottom:8px">📋</div><div class="faint">No lists yet.${isAdmin?' Create one above.':' A leader can create the first one.'}</div></div>`; v.innerHTML=h; return; }
  lists.forEach(L=>{ const its=items.filter(i=>String(i.list)===String(L.id));
    h+=`<div class="card" style="padding:0;overflow:hidden;margin-bottom:16px"><div style="padding:12px 16px;background:var(--brand-soft);display:flex;align-items:center;gap:9px"><span style="font-size:18px">${esc(L.icon)}</span><span style="font-weight:800;font-size:15.5px;color:var(--ink);flex:1;min-width:0">${esc(L.name)}</span><span class="faint" style="font-size:12.5px">${its.length} item${its.length===1?'':'s'}</span>${isAdmin?`<span onclick="listDelete('${L.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;margin-left:6px" title="Delete this list"><i class="ti ti-trash"></i></span>`:''}</div>`;
    h+=`<div style="padding:9px 12px"><div class="row" style="gap:8px"><input id="li_${L.id}" placeholder="Add an item…" onkeydown="if(event.key==='Enter')listAddItem('${L.id}')" style="${inp};flex:1"/><button class="btn" style="width:auto" onclick="listAddItem('${L.id}')">Add</button></div></div>`;
    if(its.length){ h+=`<div style="padding:0 4px 8px">`+its.map(i=>`<div class="lesson-row"><div onclick="listDone('${i.id}')" style="width:22px;height:22px;border:2px solid var(--line2);border-radius:8px;cursor:pointer;flex-shrink:0" title="Check off"></div><div style="flex:1;min-width:0"><div style="font-weight:500">${esc(i.text)}</div>${(i.by||i.created)?`<div class="faint" style="font-size:12.5px">${i.created?esc(new Date(i.created).toLocaleDateString(undefined,{month:'short',day:'numeric'})):''}${(i.by&&i.created)?' · ':''}${i.by?'added by '+esc(i.by.split(' ')[0]):''}</div>`:''}</div><span onclick="listDelItem('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px" title="Remove"><i class="ti ti-trash"></i></span></div>`).join('')+`</div>`; }
    else { h+=`<div style="padding:10px 16px 16px" class="faint" style="font-size:14px">Nothing on this list right now.</div>`; }
    h+=`</div>`;
  });
  v.innerHTML=h;
}
window.listCreate=async function(){ const nm=((document.getElementById('newListName')||{}).value||'').trim(); if(!nm){ alert('Name the list first.'); return; } const e=await sb.from('day_items').insert({kind:'list',on_date:null,title:nm.slice(0,60),detail:JSON.stringify({icon:'📋',created:new Date().toISOString()}),created_by:state.user.id}); if(e&&e.error){ alert('Could not create the list — '+e.error.message); return; } vLists(document.getElementById('view')); };
window.listAddItem=async function(listId){ const el=document.getElementById('li_'+listId); const t=((el&&el.value)||'').trim(); if(!t)return; const by=(state.profile&&state.profile.name)||''; if(el){ el.value=''; el.focus(); } /* clear instantly so it feels snappy, then save */ const e=await sb.from('day_items').insert({kind:'listitem',on_date:null,title:t.slice(0,140),done:false,detail:JSON.stringify({list:listId,by,created:new Date().toISOString()}),created_by:state.user.id}); if(e&&e.error){ alert('Could not add — '+e.error.message); return; } vLists(document.getElementById('view')); };
window.listDone=async function(id){ await sb.from('day_items').delete().eq('id',id); vLists(document.getElementById('view')); };
window.listDelItem=async function(id){ await sb.from('day_items').delete().eq('id',id); vLists(document.getElementById('view')); };
window.listDelete=async function(listId){ if(!confirm('Delete this whole list and everything on it?'))return; await sb.from('day_items').delete().eq('id',listId); const rit=await sb.from('day_items').select('id,detail').eq('kind','listitem'); const kill=(rit.data||[]).filter(x=>{ try{return String(JSON.parse(x.detail||'{}').list)===String(listId);}catch(e){return false;} }).map(x=>x.id); for(const kid of kill){ await sb.from('day_items').delete().eq('id',kid); } vLists(document.getElementById('view')); };

/* ---------- Customer Recovery: make-it-right log with a sign-off that records who closed it ---------- */
async function vRecovery(v){
  if(!canSee('recovery')){ go('home'); return; }
  setTitle('Guest recovery',"Make it right — guests we owe something, and who signed it off");
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const r=await sb.from('day_items').select('*').eq('kind','recovery').order('created_at',{ascending:false});
  const items=(r.data||[]).map(x=>{ let d={}; try{d=JSON.parse(x.detail||'{}')}catch(e){} return {id:x.id,done:!!x.done,d}; });
  const open=items.filter(i=>!i.done); const done=items.filter(i=>i.done);
  const inp='width:100%'; /* look comes from the one field style; this only carries layout */
  const _fd=s=>{ if(!s)return''; const d=new Date(s+'T00:00'); return isNaN(d)?esc(s):d.toLocaleDateString(undefined,{month:'short',day:'numeric'}); };
  /* Same rule as every other screen: what is outstanding first, the form behind a button. */
  let h=addBar('recAddCard','Log a recovery', (typeof open!=='undefined'&&open&&open.length)?`${open.length} open`:'', 'recGuest')
    + `<div id="recAddCard" class="card" style="padding:16px 18px;margin-bottom:16px;display:none"><div class="row" style="justify-content:space-between;align-items:flex-start"><div class="sec" style="margin:0 0 4px">Log a recovery</div><button onclick="toggleAdd('recAddCard',false)" style="border:none;background:transparent;font-size:26px;line-height:1;cursor:pointer;color:var(--muted)">&times;</button></div><div class="faint" style="font-size:12.5px;margin-bottom:12px">A guest had something go wrong and we're making it right. Write it down so it actually happens and nothing slips through.</div>`;
  h+=`<input id="recGuest" placeholder="Guest name" style="${inp};margin-bottom:10px"/>`;
  h+=`<div class="faint" style="font-size:12.5px;font-weight:700;margin-bottom:3px">Date of the incident</div><input id="recDate" type="date" value="${isoDate(new Date())}" style="${inp};margin-bottom:10px;max-width:200px"/>`;
  h+=`<textarea id="recWhat" placeholder="What happened?" style="${inp};min-height:70px;margin-bottom:10px;line-height:1.5"></textarea>`;
  h+=`<input id="recReplace" placeholder="What we're making right — e.g. free entrée next visit, replace the order" style="${inp};margin-bottom:12px"/>`;
  h+=`<button class="btn pri" style="width:auto;padding:10px 20px" onclick="recAdd()"><i class="ti ti-plus"></i> Add to the recovery list</button></div>`;
  h+=`<div class="sec">Open${open.length?' · '+open.length:''} <span class="faint" style="font-weight:400;font-size:12.5px">&mdash; guests we still owe</span></div>`;
  if(open.length||done.length) h+=`<div style="position:relative;margin-bottom:10px"><i class="ti ti-search" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);color:var(--brand);font-size:15.5px"></i><input id="recSearch" oninput="recFilter()" placeholder="Search a guest's name — find their offer fast" style="${inp};padding-left:34px"/></div>`;
  if(!open.length){ h+=`<div class="card" style="padding:20px;text-align:center"><div class="faint">Nothing open. When a guest needs to be made right, log it here so we don't forget.</div></div>`; }
  else { h+=`<div class="card" id="recOpenCard">`+open.map(i=>{ const d=i.d; return `<div class="recrow" data-name="${esc((d.guest||'').toLowerCase())}" style="padding:13px 16px;border-bottom:1px solid var(--line)"><div style="display:flex;align-items:flex-start;gap:11px"><div style="font-size:18px">🤝</div><div style="flex:1;min-width:0"><div style="font-weight:600">${esc(d.guest||'Guest')}${d.date?` <span class="faint" style="font-weight:400;font-size:12.5px">· ${_fd(d.date)}</span>`:''}</div>${d.what?`<div style="font-size:14px;color:var(--ink);margin-top:2px">${esc(d.what)}</div>`:''}${d.replacing?`<div class="faint" style="font-size:12.5px;margin-top:2px"><b style="color:var(--brand)">Making it right:</b> ${esc(d.replacing)}</div>`:''}${d.by?`<div class="faint" style="font-size:12.5px;margin-top:3px">logged by ${esc(d.by.split(' ')[0])}</div>`:''}</div></div><div class="row" style="gap:8px;margin-top:11px;flex-wrap:wrap"><button class="btn pri" style="width:auto;padding:9px 18px" onclick="recDone('${i.id}')"><i class="ti ti-check"></i> Mark done &amp; sign off</button><button class="btn" style="width:auto;padding:9px 14px;color:#A32D2D;border-color:#F0C9C9" onclick="recDel('${i.id}')"><i class="ti ti-trash"></i> Remove</button></div></div>`; }).join('')+`</div><div id="recNoMatch" class="faint" style="display:none;padding:16px;text-align:center">No open recovery matches that name.</div>`; }
  if(done.length){ h+=`<div class="sec" style="margin-top:18px">Closed out</div><div class="card">`+done.slice(0,20).map(i=>{ const d=i.d; return `<div class="lesson-row" style="opacity:.8"><div style="font-size:15.5px;color:var(--green)">✓</div><div style="flex:1;min-width:0"><div style="font-weight:500">${esc(d.guest||'Guest')}${d.date?` <span class="faint" style="font-weight:400;font-size:12.5px">· ${_fd(d.date)}</span>`:''}</div><div class="faint" style="font-size:12.5px;margin-top:1px">${d.replacing?esc(d.replacing):''}${(d.replacing&&d.done_by)?' · ':''}${d.done_by?'signed off by <b>'+esc(d.done_by.split(' ')[0])+'</b>':''}${d.done_at?' on '+new Date(d.done_at).toLocaleDateString():''}</div></div><span onclick="recDel('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:14px" title="Remove"><i class="ti ti-trash"></i></span></div>`; }).join('')+`</div>`; }
  v.innerHTML=h;
}
window.recAdd=async function(){ const guest=((document.getElementById('recGuest')||{}).value||'').trim(); if(!guest){ alert('Add the guest name first.'); return; } const date=(document.getElementById('recDate')||{}).value||''; const what=((document.getElementById('recWhat')||{}).value||'').trim(); const replacing=((document.getElementById('recReplace')||{}).value||'').trim(); const by=(state.profile&&state.profile.name)||''; const e=await sb.from('day_items').insert({kind:'recovery',on_date:null,title:guest.slice(0,80),done:false,detail:JSON.stringify({guest,date,what,replacing,by,created:new Date().toISOString()}),created_by:state.user.id}); if(e&&e.error){ alert('Could not save — '+e.error.message); return; } vRecovery(document.getElementById('view')); };
window.recDone=async function(id){ const by=(state.profile&&state.profile.name)||''; const r=await sb.from('day_items').select('detail').eq('id',id).maybeSingle(); let d={}; try{d=JSON.parse((r.data&&r.data.detail)||'{}');}catch(e){} d.done_by=by; d.done_at=new Date().toISOString(); const e=await sb.from('day_items').update({done:true,detail:JSON.stringify(d)}).eq('id',id); if(e&&e.error){ alert('Could not update — '+e.error.message); return; } vRecovery(document.getElementById('view')); };
window.recDel=async function(id){ if(!confirm('Remove this recovery record?'))return; await sb.from('day_items').delete().eq('id',id); vRecovery(document.getElementById('view')); };
window.recFilter=function(){ const q=((document.getElementById('recSearch')||{}).value||'').trim().toLowerCase(); let shown=0; document.querySelectorAll('#recOpenCard .recrow').forEach(el=>{ const nm=el.getAttribute('data-name')||''; const show=!q||nm.indexOf(q)>=0; el.style.display=show?'':'none'; if(show)shown++; }); const nm=document.getElementById('recNoMatch'); if(nm)nm.style.display=shown?'none':'block'; };
// The "what needs me today" glance: pulls the day's actionable items into one ranked list. Most urgent first (safety → shift lead → time-sensitive → tasks → nudges).
function buildTodayFocus(x){
  const rows=[]; const scroll=id=>`var e=document.getElementById('${id}');if(e)e.scrollIntoView({behavior:'smooth'})`;
  const safety=x.fixVis.filter(f=>f.d.safety); const nonSafety=x.fixVis.filter(f=>!f.d.safety);
  if(safety.length) rows.push({p:0,border:'#DC2626',emoji:'🚩',title:safety.length===1?'A safety fix needs attention':safety.length+' safety fixes need attention',sub:safety.map(f=>f.d.what).filter(Boolean).slice(0,2).join(' · '),act:"go('rm')",btn:'Open'});
  if(x.isOJR) rows.push({p:1,border:'#7C3AED',emoji:'👑',title:"You're running the shift today",sub:"You're the OJR — the shift is yours to lead.",act:null});
  else if(x.ojrItem&&x.ojrItem.detail) rows.push({p:4,border:'#7C3AED',emoji:'👑',title:'Today’s OJR: '+x.ojrItem.detail,sub:'In charge of the shift today.',act:null});
  if(x.hToday) rows.push({p:2,border:'#E8890C',emoji:'🎉',title:x.hToday.name+' today',sub:x.hToday.closed?"We're closed — don't over-prep perishables.":'Banks & offices closed, so expect it busier — bump prep and staff.',act:null});
  if(x.dueRots.length) rows.push({p:3,border:'var(--amber)',emoji:'🧽',title:x.dueRots.length+' cleaning'+(x.dueRots.length>1?'s':'')+' due',sub:x.dueRots.map(r=>r.title).slice(0,2).join(' · '),act:scroll('cleanSec'),btn:'View'});
  if(x.orders.length) rows.push({p:3,border:'#0D9488',emoji:'🛍️',title:x.orders.length+' catering order'+(x.orders.length>1?'s':'')+' today',sub:x.orders.map(o=>o.title).slice(0,2).join(' · '),act:scroll('boardSec'),btn:'View'});
  if(nonSafety.length) rows.push({p:5,border:'var(--brand)',emoji:'🔧',title:nonSafety.length+' fix-it'+(nonSafety.length>1?'s':'')+(x.rank>=3?' open':' for you'),sub:nonSafety.map(f=>f.d.what).filter(Boolean).slice(0,2).join(' · '),act:"go('rm')",btn:'Open'});
  if(x.ppl.length) rows.push({p:6,border:'#2563EB',emoji:'👋',title:x.ppl.length+' people / training note'+(x.ppl.length>1?'s':''),sub:x.ppl.map(o=>o.title).slice(0,2).join(' · '),act:scroll('boardSec'),btn:'View'});
  if(x.revDue&&x.revDue.length) rows.push({p:6,border:'#0EA5A5',emoji:'📝',title:x.revDue.length+' new-hire review'+(x.revDue.length>1?'s':'')+' due',sub:x.revDue.map(r=>r.name+' — '+r.label).slice(0,2).join(' · '),act:"go('onboarding')",btn:'Open'});
  if(x.other.length) rows.push({p:6,border:'#64748B',emoji:'📌',title:x.other.length+' task'+(x.other.length>1?'s':'')+' on the board',sub:x.other.map(o=>o.title).slice(0,2).join(' · '),act:scroll('boardSec'),btn:'View'});
  if(x.todayCelebs.length) rows.push({p:7,border:'#E11D6B',emoji:'🎂',title:x.todayCelebs.map(c=>c.type==='Work anniversary'?c.name+"'s "+c.years+'-yr anniversary':c.name+"'s birthday").join(' · '),sub:'Make it a good one.',act:null});
  rows.sort((a,b)=>a.p-b.p);
  return rows;
}
async function vToday(v){
  const isAdmin=state.profile&&state.profile.role==='admin';
  const today=new Date(); const iso=isoDate(today); const _hoff=isoDate(new Date(Date.now()-2*864e5)); // local date, not UTC — the day mustn't roll over at 5pm Phoenix time
  const _gN=((state.profile&&state.profile.name)||'').split(/\s+/)[0]||''; const _gH=today.getHours();
  /* The band below carries the greeting and the date; repeating them in the header put
     the same two facts on screen twice before anything useful. */
  setTitle('Today', '');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  /* Today used to make one batch of six calls and then five more, one after another --
     fix-its, reviews, notifications, to-dos, certifications -- each waiting for the last
     to come back. Six round trips end to end, about a second of blank screen. They do not
     depend on each other, so they are all asked for at once. */
  const [ri,rr,rn,ru,rsh,rmv,_rmR,_rHire,_rRev,_rNotif,_rTodo,_rCert] = await Promise.all([
    sb.from('day_items').select('*').eq('on_date',iso).order('created_at'),
    sb.from('rotations').select('*').order('title'),
    sb.from('log_entries').select('*').gte('on_date',_hoff).order('created_at',{ascending:false}).limit(10),
    /* Every kind of row shares this table, so the first sixty from today on could be all
       notifications and punches -- and a catering order never reached the page. Ask for
       the calendar kinds only, and only the week ahead. */
    sb.from('day_items').select('*').in('kind',['catering','delivery','holiday','event','order','note','people','training','task','rm','clean']).gte('on_date',iso).lte('on_date',(function(){ const d=new Date(iso+'T00:00:00'); d.setDate(d.getDate()+7); return isoDate(d); })()).order('on_date').limit(200),
    sb.from('shifts').select('*').eq('on_date',iso),
    sb.from('day_items').select('*').in('kind',['mission','vision']),
    sb.from('day_items').select('*').eq('kind','fixit').eq('done',false).order('created_at'),
    sb.from('hires').select('*'),
    sb.from('day_items').select('detail').eq('kind','review'),
    loadNotifs().catch(()=>[]),
    loadTodoData(iso,today).catch(()=>({})),
    sb.from('certifications').select('person_name,cert_type,expires_on').not('expires_on','is',null),
    loadDates(), loadArchived()
  ]);
  if(ri.error) throw ri.error;   // a failed read is not an empty day
  const items=ri.data||[], rots=rr.data||[], notes=rn.data||[], _calAll=(ru.data||[]).filter(u=>['catering','delivery','holiday','event','order','note','people','training','task','rm','clean'].includes(u.kind)),
    /* Catering, deliveries, holidays and events were not in this list, and the query asked
       for dates strictly after today -- so a catering order was invisible on Today both
       before the day and on the day itself. That is the exact failure Jason described: a
       future order that nobody sees until it is late. Today's own events now have their own
       block, and what is coming is bounded to a week rather than the next forty rows. */
    _today7=(function(){ const d=new Date(iso+'T00:00:00'); d.setDate(d.getDate()+7); return isoDate(d); })(),
    todayEvents=_calAll.filter(u=>u.on_date===iso && !u.done && ['catering','delivery','holiday','event','rm','clean'].includes(u.kind)),
    upcoming=_calAll.filter(u=>u.on_date>iso && u.on_date<=_today7);
  const shifts=(rsh.data||[]).sort((a,b)=>(a.start_time||'').localeCompare(b.start_time||'')); const mv={}; (rmv.data||[]).forEach(x=>mv[x.kind]=x); const mtext=(mv.mission&&mv.mission.detail)||'', vtext=(mv.vision&&mv.vision.detail)||''; /* The why no longer interrupts the app on the way in. It ran once a day as a full-screen
     moment, and the honest outcome is that people dismiss it on reflex -- which teaches them
     to dismiss whatever appears there next. It is still on the Academy hero, and still
     editable, for somebody who came to read it. */ const ops=(state.profile&&state.profile.role==='admin')||(typeof myRank==='function'&&myRank()>=3)||(typeof hasGrant==='function'&&hasGrant('schedule'));
  const dueRots=rots.filter(r=>{ if(!r.last_done) return true; const d=new Date(String(r.last_done).slice(0,10)+'T12:00:00'); d.setDate(d.getDate()+(r.cadence_days||7)); return isoDate(d)<=iso; });
  const ojrItem=items.find(i=>i.kind==='ojr');
  const boardItems=items.filter(i=>['order','note','people','training','task'].includes(i.kind)); // only real board items — never internal/feature rows (csconfig, list, fixit, etc.)
  const open=boardItems.filter(i=>!i.done);
  const parts=[];
  if(dueRots.length) parts.push(dueRots.length+' cleaning'+(dueRots.length>1?'s':'')+' due');
  const orders=open.filter(i=>i.kind==='order'); if(orders.length) parts.push(orders.length+' catering order'+(orders.length>1?'s':''));
  const ppl=open.filter(i=>i.kind==='people'||i.kind==='training'); if(ppl.length) parts.push(ppl.length+' people note'+(ppl.length>1?'s':''));
  const other=open.filter(i=>['task'].includes(i.kind)); if(other.length) parts.push(other.length+' task'+(other.length>1?'s':''));
  const todayCelebs=upcomingCelebrations(0);
  const meName=(state.profile&&state.profile.name)||'';
  const meRoster=(typeof myRosterName==='function')?myRosterName():meName; // login name may be short ("Presley"); roster name is "Presley Elizondo" — match on roster
  const _rank=(typeof myRank==='function')?myRank():1;
  if(!ops){
    let hL='';
    try{ const _un=(_rNotif||[]).filter(n=>n.unread);
      if(_un.length){ hL+=`<div class="card" style="padding:14px 16px;margin-bottom:16px;border-left:4px solid #2F7F91"><div style="font-weight:700;font-size:14.5px;margin-bottom:6px"><i class="ti ti-bell"></i> ${_un.length===1?'New for you':_un.length+' new for you'}</div>`+_un.slice(0,6).map(n=>`<div onclick="markNotifsSeen();${esc(n.act||"go('today')")}" style="cursor:pointer;padding:8px 0;border-top:1px solid var(--line)"><div style="font-weight:600;font-size:14px">${esc(n.title||'')}</div>${n.body?`<div class="muted" style="font-size:13px;line-height:1.45">${esc(n.body)}</div>`:''}</div>`).join('')+`<div style="margin-top:8px"><span onclick="markNotifsSeen();vToday(document.getElementById('view'))" style="cursor:pointer;color:var(--brand);font-size:13px;font-weight:600">Got it</span></div></div>`; }
    }catch(e){}
    /* The team's Today now follows the Academy: one band that greets you and says what is
       waiting, then a tile for each place to go. It was three unrelated cards before. */
    let _cL=null; for(const t of visibleTracks()){ for(const l of trackLessons(t.id)){ if(!isDone(l.id)){ _cL={t,l}; break; } } if(_cL) break; }
    const _msgs=(canSee('community')&&window._communityUnread)||0;
    const _nUn=((_rNotif||[]).filter(n=>n.unread)).length;
    const _things=(_msgs?1:0)+(_cL?1:0)+(_nUn?1:0);
    const _hello=(_gH<12?'Good morning':_gH<17?'Good afternoon':'Good evening')+(_gN?', '+esc(_gN.charAt(0).toUpperCase()+_gN.slice(1)):'')+'.';
    const _when=today.toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
    const _first=state.progress&&state.progress.size===0;
    const _sub=_first?'Welcome to '+esc((state.settings&&state.settings.academy_name)||'the Academy')+'. Start with your first lesson.':(_things?(_things===1?'One thing':['','','Two things','Three things'][_things])+' for you today.':'You\'re all caught up.');
    const _cta=_cL?`<button class="phero-cta" onclick="go('lesson',{tid:'${_cL.t.id}',lid:'${_cL.l.id}'})"><span class="pd">&#9654;</span> ${_first?'Start':'Resume'} training</button>`:'';
    const _band=heroBanner(_when,_hello,_sub,_cta,'ti-sun');
    const _tl=(act,bar,med,sh,icon,label,desc,foot,ink,extra)=>`<div class="entrycard" style="position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;box-shadow:0 10px 26px rgba(23,37,42,.09);cursor:pointer" onclick="${act}"><div style="position:absolute;top:0;left:0;right:0;height:5px;background:${bar}"></div><div class="emedallion" style="background:${med};box-shadow:0 8px 18px ${sh}"><i class="ti ${icon}" style="font-size:27px;color:${ink==='var(--accent-ink)'?'#3A2B00':'#fff'}"></i></div><div style="font-weight:800;font-size:18px;letter-spacing:-.01em">${label}</div><div class="muted" style="font-size:14px;margin-top:5px;line-height:1.5">${desc}</div>${extra||''}<div style="font-weight:600;font-size:15.5px;letter-spacing:-.012em;margin-top:14px;color:${ink}">${foot} &rarr;</div></div>`;
    let _tiles='';
    if(canSee('community')) _tiles+=_tl("go('community')",'linear-gradient(90deg,var(--tealmid),var(--teallite))','linear-gradient(135deg,var(--tealmid),var(--tealdark))','rgba(46,125,138,.36)','ti-messages','Messages',_msgs?_msgs+' new from the team.':'Nothing new right now.',_msgs?'Read':'Open','var(--brand)');
    if(visibleTracks().length) _tiles+=_cL
      ? _tl(`go('lesson',{tid:'${_cL.t.id}',lid:'${_cL.l.id}'})`,'linear-gradient(90deg,var(--accent-2),var(--accent))','linear-gradient(135deg,var(--accent),var(--accent-2))','rgba(229,168,0,.4)','ti-school','Your training',esc(_cL.t.name)+' &middot; '+esc(_cL.l.title),_first?'Start':'Resume','var(--accent-ink)',`<div class="bar" style="margin-top:12px"><i style="width:${trackPct(_cL.t.id)}%"></i></div>`)
      : _tl("go('home')",'linear-gradient(90deg,var(--accent-2),var(--accent))','linear-gradient(135deg,var(--accent),var(--accent-2))','rgba(229,168,0,.4)','ti-school','Your training','Every module you\'ve been assigned is complete. Nice work.','The Academy','var(--accent-ink)');
    _tiles+=_tl("go('recipes',{})",'linear-gradient(90deg,#8A5CF6,#C9AEFF)','linear-gradient(135deg,#8A5CF6,#5A2FC2)','rgba(138,92,246,.36)','ti-book','Recipes','Every recipe and exactly what goes in it.','Look one up','var(--tealdark)');
    v.innerHTML=_band+hL+`<div class="entrygrid">${_tiles}</div>`; return;
  }
  let fixVis=[]; try{ const rmR=_rmR; const rmAll=(rmR.data||[]).map(x=>{let d={};try{d=JSON.parse(x.detail||'{}')}catch(e){} return {id:x.id,d};}); fixVis=_rank>=3?rmAll:rmAll.filter(x=>x.d.anyone||(x.d.assignees||[]).indexOf(meRoster)>=0||(x.d.assignees||[]).indexOf(meName)>=0); fixVis.sort((a,b)=>(b.d.safety?1:0)-(a.d.safety?1:0)); }catch(e){}
  const hToday=usHolidays(new Date().getFullYear()).find(x=>x.date===iso);
  const isOJR=!!(ojrItem&&ojrItem.detail&&String(ojrItem.detail).toLowerCase().indexOf((meRoster||meName||'').toLowerCase())>=0);
  let revDue=[]; if(_rank>=3){ try{ const rhh=_rHire, rvv=_rRev; const rmap={}; (rvv.data||[]).forEach(x2=>{ let d={};try{d=typeof x2.detail==='string'?JSON.parse(x2.detail||'{}'):(x2.detail||{})}catch(e){} if(d.hireId!=null)(rmap[d.hireId]=rmap[d.hireId]||[]).push(d.milestone); }); (rhh.data||[]).forEach(hh=>{ if(!hh.start_date)return; reviewMilestones(hh.start_date).forEach(m=>{ const due=isoDate(new Date(_d(hh.start_date).getTime()+m.d*864e5)); if((rmap[hh.id]||[]).indexOf(m.k)<0 && due<=iso){ revDue.push({name:hh.name,label:m.l}); } }); }); }catch(e){} }
  /* First thing anyone sees when they open the app, so it should be worth looking at and
     it should say something. The old header said "Good afternoon, Jason" and the date --
     true, and useless. This carries the state of the day, which is the one thing a GM
     wants before they have taken their coat off. */
  const _needRows=buildTodayFocus({ fixVis, dueRots, orders, ppl, other, todayCelebs, hToday, ojrItem, isOJR, rank:_rank, revDue }); try{ const _nf=_rNotif||[]; const _un=_nf.filter(n=>n.unread); if(_un.length) _needRows.unshift({p:-1,border:'#2F7F91',emoji:'\u{1F514}',title:_un.length===1?_un[0].title:_un.length+' new updates',sub:_un.slice(0,2).map(n=>n.body).filter(Boolean).join(' \u00b7 '),act:(_un[0].act||"go('today')")+';markNotifsSeen()',btn:'See'}); }catch(e){};
  const _needCount=(function(){ try{ return _needRows.length; }catch(e){ return 0; } })();
  const _bandLine = _needCount
      ? (_needCount===1?'One thing needs you':_needCount+' things need you')
      : (shifts.length? 'Everything is covered' : 'Nothing needs you');
  const _bandSub = shifts.length
      ? shifts.length+' on the floor'+(todayEvents.length?' \u00b7 '+todayEvents.length+' on today':'')
      : (todayEvents.length? todayEvents.length+' on today' : 'No shifts published for today');
  let h=`<div class="pband">
    <i class="ti ti-sun pb-ghost"></i>
    <div class="pb-in">
      <div class="pb-eyebrow">${esc(today.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}))}</div>
      <div class="pb-title">${esc((_gH<12?'Good morning':_gH<17?'Good afternoon':'Good evening')+(_gN?', '+_gN:''))}</div>
      <div class="pb-chip">
        <i class="ti ti-${_needCount?'alert-circle':'circle-check'}" style="font-size:16px;color:${_needCount?'var(--accent)':'#BFF0D4'}"></i>
        <span style="color:#fff;font-weight:650;font-size:14.5px;letter-spacing:-.01em">${esc(_bandLine)}</span>
        <span style="color:rgba(255,255,255,.78);font-size:13.5px">\u00b7 ${esc(_bandSub)}</span>
      </div>
    </div></div>`+communityDigestCard();
  /* The mission and vision used to sit at the top of Today. They are not furniture: a
     statement about why the restaurant exists, pinned above what is broken this morning,
     gets clicked past within a week and then means less than it did before it was there.
     Culture is carried by whoever is running the shift, not by a line of text above a
     fix-it list. They still live on the Academy hero, where somebody arrives to think
     rather than to act, and they are still edited there. */

  if(isAdmin) h+=`<div id="whyEdit" style="display:${(mtext||vtext)?'none':'block'};margin:-10px 0 18px"><div class="card" style="padding:14px 16px"><textarea id="wbmission" placeholder="Mission — why we exist" style="width:100%;min-height:50px;margin-bottom:8px">${esc(mtext)}</textarea><textarea id="wbvision" placeholder="Vision — where we're going" style="width:100%;min-height:50px">${esc(vtext)}</textarea><div class="row" style="margin-top:8px"><button class="btn pri" style="width:auto;margin-left:auto" onclick="saveMV()">Save</button></div></div></div>`;
  const _todo=_rTodo||{}; const _todoItems=_todo.todoItems||[], _dueRems=_todo.dueRems||[], _allRems=_todo.allRems||[];
  const _hn=notes.filter(x=>!x.resolved);
  let _certSoon=[]; try{ const _rc=_rCert; _certSoon=(_rc.data||[]).map(c=>{ const dd=new Date(c.expires_on+'T00:00:00'); return {p:c.person_name,ct:c.cert_type,days:Math.ceil((dd.getTime()-Date.now())/864e5)}; }).filter(c=>c.days<=60).sort((a,b)=>a.days-b.days); }catch(e){} /* 60 days, not 30: a ServSafe or a food handler card takes weeks to book, sit and receive, so a month's notice is already late. */
  /* Every section used to be a 4px coloured stripe inside one shared grey card, so six
     different kinds of thing read as one undifferentiated list. Each is its own card now,
     with the colour carried by a medallion rather than a hairline -- the same language the
     Academy uses, which is the page that actually looks like something. */
  const _sub=(border,bg,fg,icon,label,inner,id)=>`<div ${id?`id="${id}" `:''}class="card panel"><div class="panel-bar" style="background:${border}"></div><div class="panel-head"><span class="med" style="background:${border}"><i class="ti ${icon}"></i></span><div class="ttl">${label}</div></div><div class="panel-body">${inner}</div></div>`;
  const S=[];
  /* What is happening today, before anything else on the page. A 40-box catering at 11am is
     not "coming up" -- it is the morning. It leads because if it is missed, nothing else on
     this screen mattered. */
  if(todayEvents.length){
    const _ico=k=>({catering:'🍱',delivery:'🚚',holiday:'🎉',event:'⭐',order:'🛍️',rm:'🔧',clean:'🧽',people:'👋',task:'📌'})[k]||'📝';
    S.push(_sub('var(--calm)','','', 'ti-calendar-event','Happening today',
      todayEvents.map(u=>`<div class="row" style="gap:10px;align-items:center;padding:6px 0">
        <div style="font-size:18px;line-height:1">${_ico(u.kind)}</div>
        <div style="flex:1;min-width:0"><div style="font-weight:600;font-size:15.5px">${esc(u.title)}</div>${u.detail?`<div class="faint" style="font-size:14px">${esc(u.detail)}</div>`:''}</div>
        ${isAdmin?`<button class="btn" style="width:auto;padding:5px 12px;font-size:13.5px" onclick="toggleDayItem(${u.id},true)">Done</button>`:''}
      </div>`).join('')));
  }
  if(_needRows.length){ S.push(_sub('var(--stop)','','', 'ti-alert-circle','What needs you', _needRows.map(r=>`<div class="row" style="gap:10px;align-items:center;padding:6px 0"><div style="font-size:18px;line-height:1">${r.emoji}</div><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px">${esc(r.title)}</div>${r.sub?`<div class="faint" style="font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.sub)}</div>`:''}</div>${r.btn?`<button class="btn" style="width:auto;padding:5px 12px;flex-shrink:0" onclick="${r.act}">${r.btn}</button>`:''}</div>`).join(''))); }
  if(_certSoon.length){ S.push(_sub('var(--soon)','','', 'ti-certificate','Certifications expiring', _certSoon.map(c=>{ const lbl=c.days<0?('Expired '+(-c.days)+'d ago'):(c.days===0?'Expires today':('Expires in '+c.days+'d')); const bg=c.days<0?'#FCEBEB':'#FFF3DF', fg=c.days<0?'#A32D2D':'#8a5a00'; return `<div class="row" style="gap:10px;align-items:center;padding:5px 0"><i class="ti ti-id-badge-2" style="font-size:15.5px;color:#8a5a00"></i><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px">${esc(c.p)}</div><div class="faint" style="font-size:12.5px">${esc(c.ct)}</div></div><span class="pill" style="background:${bg};color:${fg};font-size:12.5px;font-weight:800;padding:2px 9px;white-space:nowrap">${lbl}</span></div>`; }).join(''))); }
  if(_todoItems.length||_dueRems.length){ const tr=_dueRems.map(r=>`<div class="row" style="align-items:center;gap:11px;padding:6px 0"><span onclick="doneReminder('${r.id}')" title="Mark done for this cycle" style="width:20px;height:20px;border-radius:8px;border:2px solid var(--accent-2);background:transparent;cursor:pointer;flex-shrink:0"></span><span style="flex:1;min-width:0;font-size:14px">${esc(r.title||'')}</span><span style="flex-shrink:0;font-size:11.5px;font-weight:700;color:var(--accent-ink);background:var(--accent-soft);border:1px solid var(--accent-line);border-radius:999px;padding:1px 7px"><i class="ti ti-repeat" style="font-size:12.5px"></i> ${remCadenceLabel(r)}</span></div>`).join('')+_todoItems.map(t=>`<div class="row" style="align-items:center;gap:11px;padding:6px 0"><span onclick="toggleTodo('${t.id}',${t.done?0:1})" style="width:20px;height:20px;border-radius:8px;border:2px solid ${t.done?'#639922':'var(--line2)'};background:${t.done?'#639922':'transparent'};color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;font-size:12.5px">${t.done?'<i class="ti ti-check"></i>':''}</span><span style="flex:1;min-width:0;font-size:14px;${t.done?'text-decoration:line-through;color:var(--muted)':''}">${esc(t.detail||'')}</span><span onclick="delTodo('${t.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;flex-shrink:0" title="Remove"><i class="ti ti-x"></i></span></div>`).join(''); S.push(_sub('#639922','#F3F8EA','#27500A','ti-checkbox','To-dos', tr)); }
  if(boardItems.length){ S.push(_sub('var(--soon)','','', 'ti-clipboard-list','On the board', boardItems.map(i=>`<div class="row" style="gap:10px;align-items:center;padding:6px 0"><div style="font-size:15.5px">${i.kind==='order'?'🛍️':i.kind==='training'?'🎓':i.kind==='people'?'👋':i.kind==='note'?'📝':'📌'}</div><div style="flex:1;min-width:0"><div style="font-weight:500;font-size:14px;${i.done?'text-decoration:line-through;color:#999':''}">${esc(i.title)}</div>${i.detail?`<div class="faint" style="font-size:12.5px">${esc(i.detail)}</div>`:''}</div><button class="btn" style="width:auto;padding:5px 11px" onclick="toggleDayItem(${i.id},${i.done?'false':'true'})">${i.done?'Undo':'Done'}</button></div>`).join(''),'boardSec')); }
  if(_hn.length){ S.push(_sub('var(--calm)','','', 'ti-arrow-forward-up','Shift notes', _hn.map(nt=>`<div style="background:#fff;border:1px solid #E4E1F7;border-radius:8px;padding:10px 12px;margin-bottom:8px"><div class="row" style="gap:8px;margin-bottom:4px;align-items:center"><span style="font-weight:600;font-size:12.5px">${esc(nt.author_name||'Someone')}</span>${nt.segment?`<span style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);background:#EEEDFE;border-radius:5px;padding:1px 6px">${esc(nt.segment)}</span>`:''}<span class="faint" style="font-size:12.5px;margin-left:auto">${timeAgo(nt.created_at)}</span></div><div class="muted" style="font-size:14px;line-height:1.5;white-space:pre-wrap">${linkifyTags(nt.body)}</div><div class="row" style="margin-top:6px"><button onclick="resolveHandoff(${nt.id})" style="border:1px solid #C9C4F0;background:#fff;color:#534AB7;font-size:12.5px;font-weight:700;cursor:pointer;border-radius:8px;padding:2px 10px;margin-left:auto"><i class="ti ti-check"></i> Clear</button></div></div>`).join(''))); }
  if(upcoming.length){ const byd={}; upcoming.forEach(u=>{ (byd[u.on_date]=byd[u.on_date]||[]).push(u); }); S.push(_sub('var(--soon)','','', 'ti-calendar-event','Coming up', Object.keys(byd).sort().map(d=>{ const dd=new Date(d+'T00:00:00'); const lbl=dd.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}); return `<div style="padding:3px 0"><div style="font-weight:600;font-size:12.5px;margin-bottom:2px">${lbl}</div>`+byd[d].map(u=>`<div class="row" style="gap:8px;padding:2px 0"><span style="font-size:14px">${({catering:'🍱',delivery:'🚚',holiday:'🎉',event:'⭐',order:'🛍️',rm:'🔧',clean:'🧽',note:'📝',people:'👋',training:'🎓'})[u.kind]||'📌'}</span><span style="flex:1;font-size:14px">${esc(u.title)}${u.detail?' <span class="faint">— '+esc(u.detail)+'</span>':''}</span>${isAdmin?`<span style="cursor:pointer;color:var(--faint)" onclick="delDayItem(${u.id})">✕</span>`:''}</div>`).join('')+`</div>`; }).join(''))); }
  let _clean='';
  { const bySec={}; rots.forEach(r=>{ (bySec[r.area||'General']=bySec[r.area||'General']||[]).push(r); }); const nextDue=r=>{ if(!r.last_done)return null; const d=new Date(String(r.last_done).slice(0,10)+'T12:00:00'); d.setDate(d.getDate()+(r.cadence_days||7)); return d; };
    if(rots.length||isAdmin){ _clean=`<div id="cleanSec" style="border-top:1px solid var(--line);border-left:4px solid #64748B"><div style="cursor:pointer;user-select:none;padding:13px 16px;display:flex;align-items:center;gap:8px" onclick="var e=document.getElementById('deepClean');var c=document.getElementById('deepCleanChev');if(e){var open=e.style.display==='none';e.style.display=open?'block':'none';if(c)c.style.transform=open?'rotate(180deg)':'none';}"><span style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink)">Cleaning schedule</span><i id="deepCleanChev" class="ti ti-chevron-down" style="font-size:14px;color:#64748B;margin-left:auto;transition:transform .15s"></i></div><div id="deepClean" style="display:none;padding:0 14px 12px">`;
      Object.keys(bySec).sort().forEach(sec=>{ _clean+=`<div class="card" style="margin-bottom:10px"><div style="padding:8px 13px;border-bottom:1px solid var(--line);font-weight:600;font-size:15.5px;text-transform:none;letter-spacing:-.012em;color:var(--ink)">${esc(sec)}</div>`+bySec[sec].map(r=>{ const nd=nextDue(r); const due=!nd||isoDate(nd)<=iso; return `<div class="lesson-row"><div style="font-size:15.5px">${due?'🧽':'✅'}</div><div style="flex:1;min-width:0"><div style="font-weight:500;font-size:14px">${esc(r.title)}</div><div class="faint" style="font-size:12.5px">every ${r.cadence_days||7} days${nd?' · next '+isoDate(nd):' · never logged'}${due?' · <span style="color:var(--amber);font-weight:600">due</span>':''}</div></div><button class="btn" style="width:auto" onclick="doneRotation(${r.id})">Mark done</button>${isAdmin?`<button class="btn" style="width:auto;padding:4px 9px" onclick="delRotation(${r.id})">✕</button>`:''}</div>`; }).join('')+`</div>`; });
      if(isAdmin){ _clean+=`<div class="card" style="padding:13px"><div style="font-weight:600;font-size:14px;margin-bottom:8px">Add a cleaning task</div><div class="row" style="gap:8px;flex-wrap:wrap"><input id="rotitle" placeholder="Task (e.g. Deep clean ice machine)" style="flex:1;min-width:160px"/><input id="rotarea" placeholder="Section (e.g. Espresso)" style="width:130px"/><input id="rotcad" type="number" min="1" value="7" style="width:60px"/><span class="faint" style="font-size:12.5px;align-self:center">days</span><button class="btn pri" style="width:auto" onclick="addRotation()">Add</button></div></div>`; }
      _clean+=`</div></div>`; }
  }

  h+= S.length ? S.join('') : `<div class="card nothing" style="margin-bottom:13px"><div style="width:52px;height:52px;border-radius:14px;margin:0 auto 12px;background:linear-gradient(135deg,#3FA06B,#227048);display:flex;align-items:center;justify-content:center"><i class="ti ti-check" style="font-size:27px;color:#fff"></i></div><div class="n-ttl">Nothing needs you</div><div class="n-sub">Everything on today is covered.</div></div>`;
  /* Order matters on the page people open first. What needs you, then who is actually
   here, and only then the things you add rather than read. Cleaning and the to-do box
   were sitting between the two, so the screen asked for input before it had finished
   telling you anything. */
  h+=`<div class="card" style="padding:0;overflow:hidden;margin-bottom:16px"><div style="height:4px;background:linear-gradient(90deg,var(--tealdark),var(--tealmid))"></div><div style="display:flex;align-items:center;gap:11px;padding:14px 17px 4px"><span style="width:34px;height:34px;border-radius:9px;background:linear-gradient(135deg,#2E6B7A,#4A9CAD);display:flex;align-items:center;justify-content:center;flex:none"><i class="ti ti-users" style="font-size:18px;color:#fff"></i></span><div style="font-weight:700;font-size:15.5px;letter-spacing:-.016em">On the floor today</div>${shifts.length?`<div class="faint" style="margin-left:auto;font-size:13px">${shifts.length} on</div>`:''}</div><div style="padding:6px 17px 16px">`
  + (shifts.length
      /* A grid of faces looks tidy and answers nothing. A shift runs in time order --
         who opens, who comes in next, who closes -- so the list runs that way too, and
         whoever is on right now is marked. */
      ? (function(){
          const nowMin=(function(){const d=new Date();return d.getHours()*60+d.getMinutes();})();
          const mins=t=>{ const a=String(t||'').split(':'); return a.length<2?null:(+a[0])*60+(+a[1]); };
          const ordered=shifts.slice().sort((a,b)=>String(a.start_time||'').localeCompare(String(b.start_time||'')));
          return ordered.map((s2,k)=>{
            const inits=(s2.person_name||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase();
            const st=mins(s2.start_time), en=mins(s2.end_time);
            const onNow = st!=null && en!=null && nowMin>=st && nowMin<en;
            return `<div style="display:flex;align-items:center;gap:12px;padding:11px 0;${k?'border-top:1px solid var(--line)':''}">
              <span class="av" style="background:${onNow?'linear-gradient(135deg,#2E6B7A,#4A9CAD)':'var(--bg)'};color:${onNow?'#fff':'var(--muted)'};flex:none;${onNow?'':'border:1px solid var(--line)'}">${esc(inits)}</span>
              <div style="min-width:0;flex:1">
                <div style="font-weight:600;font-size:15px;letter-spacing:-.012em">${esc(s2.person_name||'\u2014')}${onNow?' <span style="font-weight:600;font-size:12px;color:var(--brand)">on now</span>':''}</div>
                ${s2.role?`<div class="faint" style="font-size:12.5px">${esc(s2.role)}</div>`:''}
              </div>
              <div style="font-weight:600;font-size:14.5px;font-variant-numeric:tabular-nums;white-space:nowrap;color:${onNow?'var(--ink)':'var(--ink2)'}">${s2.start_time?esc(fmtClock(s2.start_time)):''}${s2.end_time?' \u2013 '+esc(fmtClock(s2.end_time)):''}</div>
            </div>`; }).join('');
        })()
      /* "No one scheduled today." read like the app had lost the schedule. It had not --
         nothing has been published for this week. Say which, and offer the way out. */
      : `<div style="display:flex;align-items:center;gap:13px;flex-wrap:wrap"><div style="flex:1;min-width:190px"><div style="font-weight:600;font-size:14.5px">No shifts published for today</div><div class="muted" style="font-size:13.5px;margin-top:2px">Nothing is lost \u2014 this week has not been published yet.</div></div><button class="btn" style="width:auto" onclick="go('schedule')">Open the schedule</button></div>`)
  + `</div></div>`;
  /* Today is for reading, not filing. The to-do box and the cleaning list were both
     second copies of something with its own page -- a to-do is a checklist item, a
     cleaning task is a checklist -- which is the same duplication that made pay rates
     and availability live in two places. Today points at them instead of repeating them. */
  h+=`<div class="row" style="gap:9px;flex-wrap:wrap;margin-top:4px">
    <button class="btn" style="width:auto" onclick="go('lists')"><i class="ti ti-list-details"></i> Supply lists</button>
    <button class="btn" style="width:auto" onclick="go('logbook')"><i class="ti ti-clipboard-check"></i> Shift log</button>
    <button class="btn" style="width:auto" onclick="go('rm')"><i class="ti ti-tool"></i> Fix-it list</button>
  </div>`;
  if(rots.length && _clean) h+=`<div class="card" style="margin-top:16px;overflow:hidden">${_clean}</div>`;
  v.innerHTML=h;
}
window.addDayItem=async function(){ const title=val('dititle'); if(!title)return; const kind=document.getElementById('ditype').value; const detail=val('didetail'); const de=document.getElementById('didate'); const on=(de&&de.value)||isoDate(new Date()); await sb.from('day_items').insert({title,kind,detail,on_date:on,created_by:state.user.id}); vToday(document.getElementById('view')); };
/* These two are called from Today, the Calendar and Catering. They used to re-render
   Today no matter where you were, so ticking something off on the Calendar silently
   swapped the page under you. Refresh whatever page you are actually on. */
function _dayItemsRefresh(){
  const v=document.getElementById('view'); if(!v) return;
  const p=state.page;
  if(p==='calendar' && typeof vCalendar==='function') return vCalendar(v);
  if(p==='catering' && typeof vCatering==='function') return vCatering(v);
  return vToday(v);
}
window.toggleDayItem=async function(id,done){ await sb.from('day_items').update({done}).eq('id',id); state.calCache=null; _dayItemsRefresh(); };
window.delDayItem=async function(id){ await sb.from('day_items').delete().eq('id',id); state.calCache=null; _dayItemsRefresh(); };
window.addShiftNote=async function(){ const body=val('snbody'); if(!body)return; const _h=new Date().getHours(); const _seg=_h<11?'Opening':_h<16?'Mid':'Closing'; const r=await sb.from('log_entries').insert({author_id:state.user.id,author_name:state.profile.name,body,category:'note',segment:_seg,on_date:isoDate(new Date())}); if(r&&r.error){ alert('Could not post: '+r.error.message); return; } vToday(document.getElementById('view')); };
window.resolveHandoff=async function(id){ const r=await sb.from('log_entries').update({resolved:true}).eq('id',id); if(r&&r.error){ alert('Could not clear: '+r.error.message); return; } vToday(document.getElementById('view')); };
window.addRotation=async function(){ const title=val('rotitle'); if(!title)return; const area=val('rotarea'); const cad=parseInt(document.getElementById('rotcad').value)||7; await sb.from('rotations').insert({title,area,cadence_days:cad}); vToday(document.getElementById('view')); };
window.doneRotation=async function(id){ await sb.from('rotations').update({last_done:isoDate(new Date())}).eq('id',id); vToday(document.getElementById('view')); };
window.delRotation=async function(id){ await sb.from('rotations').delete().eq('id',id); vToday(document.getElementById('view')); };
window.summarizeNotes=async function(){ const out=document.getElementById('notesum'); if(out) out.innerHTML='<div class="muted" style="font-size:14px;margin-top:8px">Thinking…</div>'; const iso=isoDate(new Date()); const _r=await Promise.all([ sb.from('log_entries').select('*').gte('on_date',isoDate(new Date(Date.now()-2*864e5))).order('created_at',{ascending:false}).limit(15), sb.from('day_items').select('*').eq('on_date',iso), sb.from('rotations').select('*') ]); const notes=(_r[0].data||[]).map(n=>(n.segment?n.segment+' — ':'')+(n.author_name||'')+': '+n.body).join(' || '); const items=(_r[1].data||[]).filter(i=>!i.done).map(i=>i.kind+': '+i.title+(i.detail?' ('+i.detail+')':'')).join(' || '); const due=(_r[2].data||[]).filter(r=>{ if(!r.last_done)return true; const d=new Date(r.last_done); d.setDate(d.getDate()+(r.cadence_days||7)); return isoDate(d)<=iso; }).map(r=>r.title).join(', '); const txt='Tasks on the board: '+(items||'none')+'. Cleanings due: '+(due||'none')+'. Shift notes: '+(notes||'none')+'.'; if(!notes&&!items&&!due){ if(out) out.innerHTML='<div class="faint" style="font-size:14px;margin-top:8px">Nothing to summarize yet.</div>'; return; } const ans=await aiCall({mode:'summary',notes:txt}); if(out) out.innerHTML= ans?`<div class="card" style="padding:14px;margin-top:10px;background:var(--brand-soft);border-color:var(--brand-line)"><div class="faint" style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;letter-spacing:.5px;margin-bottom:6px">Daily highlight</div><div style="font-size:14px;line-height:1.6;white-space:pre-wrap">${esc(ans)}</div></div>`:`<div class="faint" style="font-size:14px;margin-top:8px">Couldn't reach the AI just now — try again in a moment.</div>`; };

/* ---------- Schedule + Onboarding ---------- */