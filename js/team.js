
/* Assigning the training, from the screen where you noticed the gap. Reuses the existing
   track assignment -- the same thing the Academy already does -- so a person picked here
   sees it in exactly the place they would have anyway. */
window.offerTraining=async function(tid, label){
  const tr=(state.tracks||[]).find(t=>t.id===tid); if(!tr) return;
  await Promise.all([loadProfiles(), loadPositions(), loadArchived()]);
  const people=Object.keys(window._posMap||{}).filter(n=>posOf(n)!=='Owner'&&!isArchived(n)).sort();
  let m=document.getElementById('otM'); if(m) m.remove();
  m=document.createElement('div'); m.id='otM';
  m.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  m.innerHTML='<div style="background:var(--card);color:var(--ink);border-radius:12px;max-width:470px;width:100%;max-height:88vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)">'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:6px">'
      +'<div style="font-weight:700;font-size:18px;letter-spacing:-.018em">Who should learn '+esc(label)+'?</div>'
      +'<button onclick="var x=document.getElementById(\'otM\');if(x)x.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>'
    +'<div class="faint" style="font-size:14px;margin-bottom:15px;line-height:1.5">They get <b>'+esc(tr.name)+'</b> on their training list. Tick anyone.</div>'
    +'<div style="display:flex;flex-direction:column;gap:2px;margin-bottom:17px">'
      + people.map(function(n){
          return '<label style="display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;font-size:15.5px;cursor:pointer"><input type="checkbox" class="otWho" value="'+esc(n)+'" style="width:17px;height:17px"/>'+esc(dispName(n))+'</label>';
        }).join('')
    +'</div>'
    +'<div style="display:flex;gap:9px;align-items:center;flex-wrap:wrap">'
      +'<button class="btn pri" style="width:auto" id="otGo" onclick="offerTrainingSave(\''+tid+'\')">Assign it</button>'
      +'<button class="btn" style="width:auto" onclick="var x=document.getElementById(\'otM\');if(x)x.remove()">Cancel</button>'
      +'<span id="otMsg" class="faint" style="font-size:13px"></span></div>'
    +'</div>';
  document.body.appendChild(m);
};
window.offerTrainingSave=async function(tid){
  const go=document.getElementById('otGo'), msg=document.getElementById('otMsg');
  const names=[].slice.call(document.querySelectorAll('.otWho:checked')).map(function(c){return c.value;});
  if(!names.length){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Tick at least one person.'; } return; }
  if(go){ go.disabled=true; go.textContent='Assigning…'; }
  const _old=await sb.from('day_items').select('id,detail').eq('kind','trackassign').eq('title',tid);
  if(_old.error){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not assigned: '+_old.error.message; } if(go){ go.disabled=false; go.textContent='Try again'; } return; }
  const _all=names.slice(); (_old.data||[]).forEach(function(x){ try{ const d=typeof x.detail==='string'?JSON.parse(x.detail||'{}'):(x.detail||{}); (Array.isArray(d)?d:(d.names||[])).forEach(function(n){ if(_all.indexOf(n)<0) _all.push(n); }); }catch(e){} });
  const r=await sb.from('day_items').insert({kind:'trackassign',title:tid,on_date:null,detail:JSON.stringify({track_id:tid,names:_all}),created_by:state.user.id});
  if(!r.error && (_old.data||[]).length){ await sb.from('day_items').delete().in('id',(_old.data||[]).map(function(x){ return x.id; })); }
  if(!r.error){ try{ state.trackAssign=state.trackAssign||{}; state.trackAssign[tid]=_all; }catch(e){} }
  if(r.error){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not assigned: '+r.error.message; } if(go){ go.disabled=false; go.textContent='Try again'; } return; }
  try{ await notify({title:'New training for you', body:'You have been added to a training track.', who:names, act:"go('home')"}); }catch(e){}
  const x=document.getElementById('otM'); if(x) x.remove();
  vTeam(document.getElementById('view'));
};
async function vTeamSkills(v){
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  await Promise.all([loadProfiles(), loadPositions(), loadArchived()]);
  const base=(state.settings&&Array.isArray(state.settings.stations)&&state.settings.stations.length)?state.settings.stations:['Bake / Prep','Register','Bar / Espresso'];
  const extra=new Set(); Object.keys(window._profiles||{}).forEach(n=>{ ((window._profiles[n]||{}).roles||[]).forEach(r=>{ if(base.indexOf(r)<0) extra.add(r); }); });
  const cols=[...base, ...extra];
  const people=Object.keys(window._posMap||{}).filter(n=>posOf(n)!=='Owner'&&!isArchived(n)).sort((a,b)=>{ const ra=POS_ORDER.indexOf(posOf(a)),rb=POS_ORDER.indexOf(posOf(b)); return (ra<0?99:ra)-(rb<0?99:rb) || a.localeCompare(b); });
  const isLeaderX=n=>['Owner','GM','Manager','Asst. Manager','Supervisor'].includes(posOf(n));
  const canO=n=>{ const c=(window._profiles[n]||{}).caps; return (c&&typeof c==='object')?(('open'in c)?!!c.open:isLeaderX(n)):isLeaderX(n); };
  const canC=n=>{ const c=(window._profiles[n]||{}).caps; return (c&&typeof c==='object')?(('close'in c)?!!c.close:isLeaderX(n)):isLeaderX(n); };
  const hasRole=(n,st)=>((window._profiles[n]||{}).roles||[]).indexOf(st)>=0;
  const lvlOf=(n,st)=>{ const sl=(window._profiles[n]||{}).skillLevels; if(sl&&typeof sl==='object'&&(st in sl)) return +sl[st]||0; return hasRole(n,st)?2:0; }; // existing binary "trained" shows as Solid until you set a level
  const jn=x=>String(x).replace(/\\/g,'\\\\').replace(/'/g,"\\'");
  const box=(chk,h)=>`<input type="checkbox" ${chk?'checked':''} onclick="${h}" style="width:17px;height:17px;cursor:pointer"/>`;
  const _LV=[['—','var(--muted)','var(--card)'],['L','#fff','#B7791F'],['S','#fff','var(--brand)'],['E','#fff','#1B7B3F']];
  const pill=(lvl,h)=>`<button onclick="${h}" title="Click to change: not trained → Learning → Solid → Expert" style="width:27px;height:24px;border-radius:8px;border:1px solid var(--line2);cursor:pointer;font-size:12.5px;font-weight:800;color:${_LV[lvl][1]};background:${_LV[lvl][2]}">${_LV[lvl][0]}</button>`;
  const vth=(t,col)=>`<th style="padding:6px 7px;font-size:12.5px;font-weight:700;color:${col||'var(--muted)'};white-space:nowrap;writing-mode:vertical-rl;transform:rotate(180deg);height:78px;vertical-align:bottom">${esc(t)}</th>`;
  /* ---------- What the grid is actually telling you ----------
     The grid has always had the answer in it -- a column with two ticks in it is a station
     that stops if two people call out -- but you had to read fifteen rows and count. That
     is work the software can do. Counting is what computers are for; a manager's job is
     deciding what to do about it.

     Nothing new is stored. Open and close are the ones that hurt most, because a station
     nobody can open does not mean a slow morning, it means a locked door. */
  const _lvl=(n,st)=>{ const sl=(window._profiles[n]||{}).skillLevels; if(sl&&typeof sl==='object'&&(st in sl)) return +sl[st]||0; return hasRole(n,st)?2:0; };
  const _risk=[];
  _risk.push({label:'Open the store', who:people.filter(canO), crit:true});
  _risk.push({label:'Close the store', who:people.filter(canC), crit:true});
  cols.forEach(function(c){ _risk.push({label:c, who:people.filter(n=>_lvl(n,c)>=2), learning:people.filter(n=>_lvl(n,c)===1)}); });
  const _thin=_risk.filter(r=>r.who.length<=2).sort((a,b)=>a.who.length-b.who.length || (b.crit?1:0)-(a.crit?1:0));
  /* The fix, not just the problem. A track that has said which station it teaches can be
     offered right here, to the people who cannot do it yet -- which is the whole reason
     training and scheduling belong in one product. Silent when nothing is tied to a
     station: an empty gesture is worse than none. */
  try{ await loadTrackStations(); }catch(e){}
  const _trackFor=function(label){
    const key = label==='Open the store' ? '__open' : (label==='Close the store' ? '__close' : label);
    const m=window._trackStation||{};
    const tid=Object.keys(m).find(k=>m[k]===key);
    return tid ? (state.tracks||[]).find(t=>t.id===tid) : null;
  };
  let h='';
  if(people.length && _thin.length){
    const _worst=_thin[0].who.length;
    h+=`<div class="card" style="padding:17px 19px;margin-bottom:16px;border-color:${_worst===0?'#E4B8A8':'#E4CFA3'};background:${_worst===0?'#FBF1EE':'#FCF7EC'}">
      <div style="font-size:18px;font-weight:600;letter-spacing:-.02em;margin-bottom:3px;color:${_worst===0?'#8A2C1A':'#7A5B1E'}">If one person calls out</div>
      <div style="font-size:14px;color:${_worst===0?'#8A2C1A':'#7A5B1E'};opacity:.85;margin-bottom:12px;line-height:1.5">${_thin.length} thing${_thin.length>1?'s':''} here ${_thin.length>1?'rest':'rests'} on two people or fewer.</div>
      <div style="display:flex;flex-direction:column;gap:9px">`
      + _thin.map(function(r){
          const names=r.who.map(n=>dispName(n)).join(', ');
          const lrn=(r.learning||[]).length;
          const tr=_trackFor(r.label);
          const able=new Set(r.who);
          const next=people.filter(n=>!able.has(n)).slice(0,3);
          return `<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:2px 0">
            <span style="font-size:15.5px;font-weight:560;letter-spacing:-.012em;min-width:150px">${esc(r.label)}</span>
            <span style="font-size:15px;font-weight:600;color:${r.who.length<=1?'#B4341C':'#8F6412'}">${r.who.length===0?'nobody':(r.who.length===1?'only '+esc(names):esc(names))}</span>
            ${lrn?`<span style="font-size:14px;color:var(--muted)">· ${lrn} learning</span>`:''}
            ${(tr&&next.length)?`<button onclick="offerTraining('${tr.id}',${JSON.stringify(r.label).replace(/"/g,'&quot;')})" style="border:1px solid rgba(0,0,0,.18);background:rgba(255,255,255,.7);color:inherit;border-radius:7px;padding:5px 12px;font-size:13.5px;font-weight:560;cursor:pointer;font-family:inherit">Train someone</button>`:''}
          </div>`;
        }).join('')
      + `</div></div>`;
  }
  h+=`<div class="faint" style="font-size:12.5px;margin-bottom:8px">Who can work what, and how well. Open &amp; close are built‑in yes/no; each station cycles when you tap it — it saves as you go. The number under each column is how many people can work it — a <span style="color:var(--amber)">low count</span> is a cross‑training gap.</div><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;margin-bottom:12px">${[['—','var(--muted)','var(--card)','not trained'],['L','#fff','#B7791F','Learning'],['S','#fff','var(--brand)','Solid — runs it alone'],['E','#fff','#1B7B3F','Expert — your go‑to']].map(x=>`<span style="display:inline-flex;align-items:center;gap:5px"><span style="display:inline-flex;align-items:center;justify-content:center;width:20px;height:18px;border-radius:5px;border:1px solid var(--line2);font-size:11.5px;font-weight:800;color:${x[1]};background:${x[2]}">${x[0]}</span> ${x[3]}</span>`).join('')}</div><div style="overflow-x:auto;border:1px solid var(--line);border-radius:12px"><table style="border-collapse:collapse;font-size:12.5px;width:100%"><thead><tr><th style="padding:6px 10px;text-align:left;position:sticky;left:0;background:var(--card);z-index:2"></th>${vth('Open','var(--brand)')}${vth('Close','var(--brand)')}${cols.map(c=>vth(c)).join('')}</tr></thead><tbody>`;
  people.forEach(n=>{ h+=`<tr style="border-top:1px solid var(--line)"><td style="padding:7px 10px;position:sticky;left:0;background:var(--card);white-space:nowrap;z-index:1"><span style="font-weight:600">${esc(n.split(' ')[0])}</span> <span class="faint" style="font-size:12.5px">${esc(posOf(n))}</span></td><td style="text-align:center;padding:5px">${box(canO(n),`toggleCap('${jn(n)}','open',this.checked)`)}</td><td style="text-align:center;padding:5px">${box(canC(n),`toggleCap('${jn(n)}','close',this.checked)`)}</td>${cols.map(st=>`<td style="text-align:center;padding:4px">${pill(lvlOf(n,st),`cycleLevel('${jn(n)}','${jn(st)}',this)`)}</td>`).join('')}</tr>`; });
  const cnt=c=>`<td style="text-align:center;font-size:12.5px;font-weight:800;color:${c<=1?'var(--amber)':'var(--muted)'}">${c}</td>`;
  h+=`<tr style="border-top:2px solid var(--line2);background:var(--bg)"><td style="padding:7px 10px;position:sticky;left:0;background:var(--bg);font-size:12.5px;color:var(--muted);font-weight:700">Trained</td>${cnt(people.filter(canO).length)}${cnt(people.filter(canC).length)}${cols.map(st=>cnt(people.filter(n=>lvlOf(n,st)>=1).length)).join('')}</tr></tbody></table></div>`;
  v.innerHTML=h;
}
window._roleSaveTmr={};
function _saveProfileNow(name){
  /* This deletes the stored profile and writes whatever is in memory. If memory holds a
     partial object -- a screen that only ever loaded someone's stations, say, or code that
     created a blank profile to add one field to -- everything else on that person is
     destroyed: hours, wage, contact details, emergency contact. That is how a co-owner's
     profile ended up containing nothing but a station list.
     Now it reads the stored record first and merges over it, so a screen that knows about
     one field can only ever change that field. Keys explicitly set to undefined or null in
     memory are still removed, so deleting a value on purpose still works. */
  clearTimeout(window._roleSaveTmr[name]);
  window._roleSaveTmr[name]=setTimeout(async()=>{
    const d=window._profiles[name]; if(!d)return;
    try{
      const cur=await sb.from('day_items').select('id,detail').eq('kind','profile').eq('title',name).order('id',{ascending:false}).limit(1).maybeSingle();
      let stored={}; try{ stored=JSON.parse((cur.data&&cur.data.detail)||'{}')||{}; }catch(e){ stored={}; }
      const merged=Object.assign({}, stored, d);
      if(cur.error) return;                       // could not read what is stored: change nothing
      let w;
      if(cur.data&&cur.data.id){
        w=await sb.from('day_items').update({detail:JSON.stringify(merged)}).eq('id',cur.data.id);
        if(!(w&&w.error)) await sb.from('day_items').delete().eq('kind','profile').eq('title',name).neq('id',cur.data.id);
      } else {
        w=await sb.from('day_items').insert({kind:'profile',title:name,on_date:null,detail:JSON.stringify(merged),created_by:state.user.id});
      }
      if(w&&w.error){ try{ console.error('profile save failed', w.error); }catch(e){} return; }
      window._profiles[name]=merged;
    }catch(e){}
  },500);
}
window.toggleRole=function(name,station,checked){ const d=window._profiles[name]||(window._profiles[name]={}); const roles=Array.isArray(d.roles)?d.roles:(d.roles=[]); const i=roles.indexOf(station); if(checked&&i<0) roles.push(station); if(!checked&&i>=0) roles.splice(i,1); _saveProfileNow(name); const c=document.querySelector('#teambody'); };
window.cycleLevel=function(name,station,btn){ const d=window._profiles[name]||(window._profiles[name]={}); const sl=(d.skillLevels&&typeof d.skillLevels==='object')?d.skillLevels:(d.skillLevels={}); const roles=Array.isArray(d.roles)?d.roles:(d.roles=[]); let cur=(station in sl)?(+sl[station]||0):(roles.indexOf(station)>=0?2:0); const nx=(cur+1)%4; if(nx===0) delete sl[station]; else sl[station]=nx; const i=roles.indexOf(station); if(nx>=1&&i<0) roles.push(station); if(nx===0&&i>=0) roles.splice(i,1); _saveProfileNow(name); if(btn){ const LV=[['—','var(--muted)','var(--card)'],['L','#fff','#B7791F'],['S','#fff','var(--brand)'],['E','#fff','#1B7B3F']]; btn.textContent=LV[nx][0]; btn.style.color=LV[nx][1]; btn.style.background=LV[nx][2]; } };
window.toggleCap=function(name,cap,checked){ const d=window._profiles[name]||(window._profiles[name]={}); const caps=(d.caps&&typeof d.caps==='object')?d.caps:(d.caps={}); caps[cap]=!!checked; _saveProfileNow(name); };

/* ---------- Import a roster from another scheduler (CSV) ----------
   Typing in 100+ people is the reason nobody finishes setup. Every scheduling tool
   (7shifts, HotSchedules, When I Work) exports employees to CSV, so we read that
   instead. Column names differ per vendor, so headers are matched loosely.
   Two things worth noting:
     - Exports include everyone who ever worked there. A 632-row file was 518 former
       staff. We default to active only and say so plainly.
     - The vendor's "Role" column (Baker, Coffee, BOH) is a STATION, not a rank. It
       gets stored as a skill, which pre-fills part of the scheduling brain. */
window._impPick=function(h){
  h=(h||'').toLowerCase().replace(/[^a-z]/g,'');
  return function(cands){ return cands.some(function(c){ return h===c || h.indexOf(c)>=0; }); };
};
window._impMap=function(headers){
  var m={};
  headers.forEach(function(h,i){
    var t=(h||'').toLowerCase().replace(/[^a-z]/g,'');
    if(m.first==null && (t==='firstname'||t==='first'||t==='givenname')) m.first=i;
    else if(m.last==null && (t==='lastname'||t==='last'||t==='surname'||t==='familyname')) m.last=i;
    else if(m.full==null && (t==='name'||t==='employeename'||t==='fullname'||t==='employee'||t==='teammember'||t==='teammembername'||t==='staff'||t==='staffname'||t==='staffmember')) m.full=i;
    else if(m.role==null && (t==='role'||t==='roles'||t==='position'||t==='positions'||t==='job'||t==='jobs'||t==='jobtitle'||t==='jobtitles'||t==='title')) m.role=i;
    else if(m.wage==null && (t==='wage'||t==='wages'||t==='payrate'||t==='rate'||t==='hourlyrate'||t==='hourlywage'||t==='pay'||t==='basepay')) m.wage=i;
    else if(m.status==null && (t==='userstatus'||t==='status'||t==='employmentstatus')) m.status=i;
    else if(m.utype==null && (t==='usertype'||t==='accesslevel'||t==='permission')) m.utype=i;
    else if(m.dept==null && (t==='department'||t==='dept')) m.dept=i;
    else if(m.term==null && (t==='terminationdate'||t==='enddate'||t==='termdate')) m.term=i;
    else if(m.hire==null && (t==='hiredate'||t==='startdate'||t==='starteddate')) m.hire=i;
    else if(m.email==null && (t==='email'||t==='emailaddress'||t==='workemail')) m.email=i;
    else if(m.phone==null && (t==='phone'||t==='mobilephone'||t==='mobile'||t==='phonenumber'||t==='cell'||t==='cellphone')) m.phone=i;
  });
  return m;
};
var RANKW={'Team Member':0,'Trainee':0,'Trainer':1,'Supervisor':2,'Manager':3,'GM':4,'Owner':5};
window._impRank=function(utype,dept,role){
  /* Rank comes from the job title, not from the vendor's permission fields. A first
     pass trusted "User type: Admin" and "Department: Manager" and produced 53 managers
     out of 114 -- those columns describe app access, not who runs the shift. The Role
     column is the only one that reliably names the job. Anything unrecognised lands as
     Team Member, which is the safe default: under-promoting is easy to correct in the
     roster, over-promoting hands out permissions nobody asked for. */
  var r=(role||'').toLowerCase().trim(), u=(utype||'').toLowerCase();
  if(r){
    if(r.indexOf('owner')>=0) return 'Owner';
    if(r.indexOf('gm')>=0||r.indexOf('general manager')>=0) return 'GM';
    if(r.indexOf('manager')>=0) return 'Manager';
    if(r.indexOf('supervisor')>=0||r.indexOf('leader')>=0||r.indexOf('lead')>=0) return 'Supervisor';
    if(r.indexOf('trainer')>=0||r.indexOf('ojr')>=0) return 'Trainer';
    return 'Team Member';
  }
  if(u.indexOf('owner')>=0) return 'Owner';
  return 'Team Member';
};
window._impParse=function(text){
  var rows=_csvParse(text);
  if(!rows.length) return {error:'That file looks empty.'};
  var headers=rows[0], m=_impMap(headers);
  if(m.first==null && m.full==null) return {error:'I could not find a name column. Expected something like "First name" or "Name".'};
  var out=[], skippedNoName=0, inactive=0;
  for(var i=1;i<rows.length;i++){
    var r=rows[i];
    var nm = (m.full!=null? (r[m.full]||'') : ((r[m.first]||'')+' '+(r[m.last]||''))).trim().replace(/\s+/g,' ');
    var _lf=/^([^,]+),\s*(.+)$/.exec(nm); if(_lf) nm=_lf[2].trim()+' '+_lf[1].trim();   /* "Last, First", as registers export it */
    if(!nm){ skippedNoName++; continue; }
    var st=(m.status!=null?(r[m.status]||''):'').trim().toLowerCase();
    var termed = m.term!=null && (r[m.term]||'').trim()!=='';
    var active = st ? (st.indexOf('active')===0) : !termed;
    if(!active){ inactive++; continue; }
    var wage=parseFloat(String(m.wage!=null?(r[m.wage]||''):'').replace(/[^0-9.]/g,''));
    /* Some exports put every role a person holds in one cell ("Cook, Dish"); others give a
       row per role. Treat both the same: one entry per role. */
    var _roles=String(m.role!=null?(r[m.role]||''):'').split(/[,;]/).map(function(x){return x.trim();}).filter(Boolean); if(!_roles.length) _roles=[''];
    _roles.forEach(function(_ro){ out.push({
      name:nm,
      station:_ro,
      rank:_impRank(m.utype!=null?r[m.utype]:'', m.dept!=null?r[m.dept]:'', _ro),
      wage:isFinite(wage)&&wage>0?wage:null,
      hire:(m.hire!=null?(r[m.hire]||''):'').trim(),
      email:(m.email!=null?(r[m.email]||''):'').trim(),
      phone:(m.phone!=null?(r[m.phone]||''):'').trim()
    }); });
  }
  /* One row per person PER ROLE, not per person. A real 7shifts export had 114 active
     rows that were only 16 people -- one of them held 16 roles. Listing someone 16 times
     is obviously wrong, but the roles themselves are the useful part: they are exactly
     the stations that person can work. So merge rows by name and keep every role as a
     skill. That is most of the scheduling brain, imported for free. */
  var byName={}, order=[];
  out.forEach(function(p){
    var k=p.name.toLowerCase();
    if(!byName[k]){ byName[k]={name:p.name, stations:[], rank:p.rank, wage:p.wage, hire:p.hire, email:p.email||'', phone:p.phone||'', rows:0}; order.push(k); }
    var g=byName[k]; g.rows++;
    /* A vendor's "Role" list is not a station list. It mixes real stations (Roller,
       Cashier) with ranks (Manager, Supervisor/Leader, OJR) and catch-all categories
       (BOH, FOH). Ranks are already handled by _impRank and belong on the roster; broad
       categories are unanswerable as a skill -- "who can work BOH" covers Baker, Roller
       and dishes at once. Import the real ones and leave the rest out. */
    if(p.station && !/^(manager|supervisor|leader|supervisor\/leader|gm|owner|ojr|ojr am|ojr pm|trainer|trainee|boh|foh|back of house|front of house|kitchen)$/i.test(p.station.trim())
       && g.stations.indexOf(p.station)<0) g.stations.push(p.station);
    if(RANKW[p.rank] > RANKW[g.rank]) g.rank=p.rank;      // keep the most senior title they hold
    if(p.wage && (!g.wage || p.wage>g.wage)) g.wage=p.wage; // roles can carry different rates; keep the highest
    if(p.hire && (!g.hire || p.hire<g.hire)) g.hire=p.hire; // earliest hire date is the real start
  });
  var merged=order.map(function(k){ var g=byName[k]; g.station=g.stations.join(', '); return g; });
  /* Newest hires first. A staff list cannot tell us who still works here -- leavers are
     rarely marked inactive. Hire date is not proof either, but recent hires are the
     likeliest to still be around, so putting them on top makes the picking quicker. */
  merged.sort(function(a,b){ return (b.hire||'').localeCompare(a.hire||''); });
  return {people:merged, inactive:inactive, skippedNoName:skippedNoName, total:rows.length-1, rawRows:out.length};
};


window.openRosterImport=function(){
  var w=document.createElement('div'); w.id='impModal';
  w.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:18px';
  w.innerHTML='<div style="background:var(--card,#fff);color:var(--ink,#111);border-radius:12px;max-width:620px;width:100%;max-height:88vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)">'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div><div style="font-weight:800;font-size:18px">Bring your team over</div>'
    +'<div class="muted" style="font-size:14px;margin-top:3px">Export your staff list from your current scheduler and drop the file here. Nothing is typed by hand.</div></div>'
    +'<button onclick="var m=document.getElementById(\'impModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>'
    +'<div id="impDrop" style="margin-top:16px;border:2px dashed var(--line2,#d5dde0);border-radius:12px;padding:26px;text-align:center;cursor:pointer">'
    +'<div style="font-weight:700;font-size:14px">Choose your CSV file</div>'
    +'<div class="muted" style="font-size:12.5px;margin-top:4px">or drag it here</div>'
    +'<input id="impFile" type="file" accept=".csv,text/csv" style="display:none"></div>'
    +'<div id="impBody" style="margin-top:16px"></div></div>';
  document.body.appendChild(w);
  var drop=document.getElementById('impDrop'), inp=document.getElementById('impFile');
  drop.onclick=function(){ inp.click(); };
  inp.onchange=function(){ if(inp.files&&inp.files[0]) _impRead(inp.files[0]); };
  drop.ondragover=function(e){ e.preventDefault(); drop.style.borderColor='var(--brand,#4a9cad)'; };
  drop.ondragleave=function(){ drop.style.borderColor='var(--line2,#d5dde0)'; };
  drop.ondrop=function(e){ e.preventDefault(); drop.style.borderColor='var(--line2,#d5dde0)'; var f=e.dataTransfer.files&&e.dataTransfer.files[0]; if(f) _impRead(f); };
};
window._impRead=function(file){
  var body=document.getElementById('impBody');
  body.innerHTML='<div class="muted">Reading '+esc(file.name)+'…</div>';
  var fr=new FileReader();
  fr.onload=function(){
    var res=_impParse(String(fr.result||''));
    if(res.error){ body.innerHTML='<div style="color:#B32D2D;font-size:14px">'+esc(res.error)+'</div>'; return; }
    window._impPending=res.people;
    /* Show everyone in the file, including people already on the roster. Hiding them made
       a 16-person team look like 8 and read as a broken import. They are shown greyed out
       and cannot be ticked, so nothing gets added twice, but the owner can see their whole
       team and tell at a glance that the file was read correctly. */
    var known={}; try{ rosterNames().forEach(function(n){ known[n.toLowerCase()]=1; }); }catch(e){}
    res.people.forEach(function(p){ p.already = !!known[p.name.toLowerCase()]; });
    var fresh=res.people;
    window._impFresh=fresh;
    /* Names on the roster that are NOT in the file are usually people who have left. Worth
       surfacing -- a stale roster quietly pollutes every schedule and report. */
    var inFile={}; res.people.forEach(function(p){ inFile[p.name.toLowerCase()]=1; });
    var stale=[]; try{ rosterNames().forEach(function(n){ if(!inFile[n.toLowerCase()]) stale.push(n); }); }catch(e){}
    window._impStale=stale;
    var stations={}; res.people.forEach(function(p){ if(p.station) stations[p.station]=(stations[p.station]||0)+1; });
    var stationList=Object.keys(stations).sort(function(a,b){return stations[b]-stations[a];});
    var h='<div style="background:var(--bg,#f4f7f8);border-radius:12px;padding:14px 16px">'
      +'<div style="font-weight:800;font-size:15.5px">'+fresh.filter(function(p){return !p.already;}).length+' people ready to import</div>'
      +'<div class="muted" style="font-size:12.5px;margin-top:5px;line-height:1.6">'
      +'Your file had '+res.total+' rows covering '+res.people.length+' people \u2014 most schedulers write one row per person per role. '
      +(res.inactive? ('<b>'+res.inactive+'</b> are former staff and were left out. ') : '')
      +(function(){ var a=res.people.filter(function(p){return p.already;}).length; return a? ('<b>'+a+'</b> are already on your roster and are greyed out below. ') : ''; })()
      +'</div></div>';
    if(window._impStale && window._impStale.length){
      h+='<div style="margin-top:12px;background:var(--bg,#f4f7f8);border-left:3px solid #7A6224;border-radius:8px;padding:12px 14px">'
        +'<div style="font-weight:700;font-size:14px">'+window._impStale.length+' on your roster are not in this file</div>'
        +'<div class="muted" style="font-size:12.5px;margin-top:4px;line-height:1.55">'+window._impStale.map(esc).join(', ')
        +'. Usually people who have left. This import will not touch them \u2014 remove them from the roster when you get a chance, since they still show up in schedules and reports.</div></div>';
    }
    if(stationList.length){
      h+='<div style="margin-top:14px"><div style="font-weight:700;font-size:14px;margin-bottom:6px">Stations found</div>'
        +'<div style="display:flex;flex-wrap:wrap;gap:6px">'
        + stationList.map(function(k){ return '<span style="background:var(--bg,#eef3f4);border-radius:999px;padding:4px 10px;font-size:12.5px">'+esc(k)+' &middot; '+stations[k]+'</span>'; }).join('')
        +'</div><div class="muted" style="font-size:12.5px;margin-top:6px">These become skills on each person, so the schedule builder already knows who can work where.</div></div>';
    }
    if(fresh.length){
      /* Default nothing selected. The file says 114 people are active; the owner says
         about 15. Ticking the ones who still work here is far less work than unticking
         99 who don't, and it means we never quietly import a hundred former employees. */
      h+='<div style="margin-top:16px;display:flex;gap:9px;align-items:center;flex-wrap:wrap">'
        +'<input id="impSearch" placeholder="Search names\u2026" oninput="_impFilter()" style="flex:1;min-width:170px;padding:9px 12px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:transparent;color:inherit">'
        +'<button onclick="_impAll(true)" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:8px 12px;font-size:12.5px;cursor:pointer;color:inherit">Select all</button>'
        +'<button onclick="_impAll(false)" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:8px 12px;font-size:12.5px;cursor:pointer;color:inherit">Clear</button></div>';
      h+='<div class="muted" style="font-size:12.5px;margin-top:9px;line-height:1.55">Tick the people who still work here. Most recent hires are listed first \u2014 staff lists usually still show people who left, so this is the one part worth your eyes.</div>';
      h+='<div id="impList" style="margin-top:10px;max-height:290px;overflow:auto;border:1px solid var(--line2,#e2e9ea);border-radius:12px">'
        + fresh.map(function(p,i){ return '<label data-improw="'+i+'" data-impname="'+esc(p.name.toLowerCase())+'" style="display:flex;gap:10px;align-items:center;padding:9px 12px;border-bottom:1px solid var(--line,#eef2f3);cursor:'+(p.already?'default':'pointer')+';opacity:'+(p.already?'.55':'1')+'">'
            +'<input type="checkbox" data-impchk="'+i+'"'+(p.already?' disabled':'')+' onchange="_impCount()" style="width:17px;height:17px;flex:none;cursor:'+(p.already?'default':'pointer')+'">'
            +'<span style="flex:1;min-width:0;font-size:14px">'+esc(p.name)+'</span>'
            +(p.already?'<span class="muted" style="font-size:12.5px">already added</span>':'')
            +'<span class="muted" style="font-size:12.5px">'+esc(p.stations&&p.stations.length?(p.stations.length+' stations'):(p.station||p.rank))+'</span>'
            +'<span class="muted" style="font-size:12.5px;min-width:74px;text-align:right">'+esc(p.hire||'')+'</span></label>'; }).join('')
        +'</div>';
      h+='<div style="display:flex;gap:9px;margin-top:16px;align-items:center;flex-wrap:wrap">'
        +'<button class="btn" onclick="_impCommit()" id="impGo" disabled style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 18px;font-weight:700;cursor:pointer;opacity:.5">Import 0 people</button>'
        +'<button onclick="var m=document.getElementById(\'impModal\');if(m)m.remove()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:11px 16px;cursor:pointer;color:inherit">Cancel</button>'
        +'<span id="impMsg" class="muted" style="font-size:12.5px"></span></div>';
    } else {
      h+='<div class="muted" style="margin-top:14px;font-size:14px">Everyone in this file is already on your roster. Nothing to import.</div>';
    }
    body.innerHTML=h;
  };
  fr.onerror=function(){ body.innerHTML='<div style="color:#B32D2D">Could not read that file.</div>'; };
  fr.readAsText(file);
};

window._impFilter=function(){
  var q=(document.getElementById('impSearch').value||'').toLowerCase().trim();
  [].forEach.call(document.querySelectorAll('#impList [data-improw]'), function(el){
    el.style.display = !q || el.getAttribute('data-impname').indexOf(q)>=0 ? 'flex' : 'none';
  });
};
window._impAll=function(on){
  [].forEach.call(document.querySelectorAll('#impList [data-impchk]'), function(c){
    if(!c.disabled && c.closest('[data-improw]').style.display!=='none') c.checked=!!on;
  });
  _impCount();
};
window._impCount=function(){
  var n=document.querySelectorAll('#impList [data-impchk]:checked').length;
  var go=document.getElementById('impGo');
  if(go){ go.disabled=!n; go.style.opacity=n?'1':'.5'; go.textContent='Import '+n+(n===1?' person':' people'); }
};
window._impCommit=async function(){
  var all=window._impFresh||[];
  var list=[].map.call(document.querySelectorAll('#impList [data-impchk]:checked'), function(c){ return all[+c.getAttribute('data-impchk')]; }).filter(Boolean);
  /* Re-check against the roster now, not just when the preview was drawn. The preview is
     built from whatever was loaded at the time; if the roster had not finished loading,
     someone already on it could be offered again and end up with two entries. */
  /* This used to add people and nothing else: anybody already on the roster was skipped,
     so a position change or a pay rise in the export never landed, and anybody who had
     left stayed on the roster for ever. That is why Jason's roster drifted away from
     7shifts. Re-importing is now a reconcile -- add, update, and offer to retire. */
  var updates=[];
  try{
    await Promise.all([loadPositions(), loadProfiles(), loadArchived()]);
    var have={}; rosterNames().forEach(function(n){ have[n.toLowerCase()]=1; });
    var already=list.filter(function(p){ return have[p.name.toLowerCase()]; });
    list=list.filter(function(p){ return !have[p.name.toLowerCase()]; });
    var payNow={};
    try{ var _pr=await sb.from('pay_rates').select('person_name,wage'); (_pr.data||[]).forEach(function(x){ payNow[x.person_name]=+x.wage; }); }catch(e){}
    already.forEach(function(p){
      var real=rosterNames().find(function(n){ return n.toLowerCase()===p.name.toLowerCase(); }) || p.name;
      var bits=[];
      if(p.rank && posOf(real)!==p.rank) bits.push({kind:'pos', to:p.rank});
      if(p.wage>0 && +payNow[real]!==+p.wage) bits.push({kind:'wage', to:+p.wage});
      if(bits.length) updates.push({name:real, changes:bits});
    });
  }catch(e){}
  if(!list.length) return;
  var go=document.getElementById('impGo'), msg=document.getElementById('impMsg');
  if(go){ go.disabled=true; go.textContent='Importing…'; }
  var uid=state.user.id;
  var posRows=list.map(function(p){ return {kind:'pos',title:p.name,detail:p.rank,on_date:null,created_by:uid}; });
  var ins = posRows.length ? await sb.from('day_items').insert(posRows) : {error:null};
  if(ins.error){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Nothing was imported: '+ins.error.message; } if(go){go.disabled=false;go.textContent='Try again';} return; }
  /* People already here whose position or pay has moved on since last time. */
  for(var ui=0; ui<updates.length; ui++){
    var u=updates[ui];
    for(var ci=0; ci<u.changes.length; ci++){
      var c=u.changes[ci];
      if(c.kind==='pos'){
        var ex=await sb.from('day_items').select('id').eq('kind','pos').eq('title',u.name).maybeSingle();
        if(ex.data) await sb.from('day_items').update({detail:c.to}).eq('id',ex.data.id);
      } else {
        await sb.from('pay_rates').upsert({person_name:u.name, wage:c.to, updated_at:new Date().toISOString()});
      }
    }
  }
  // Stations become skills, so the scheduling brain starts with real data instead of blanks.
  /* Email and phone come across too. Leaving them in the file meant the first publish said
     it could not reach a single person, an hour after the owner handed over every address. */
  var withStation=list.filter(function(p){ return p.station||p.email||p.phone; });
  if(withStation.length){
    var profRows=withStation.map(function(p){ var d={}; var rs=(p.stations&&p.stations.length?p.stations:(p.station?[p.station]:[])); if(rs.length) d.roles=rs; if(p.email) d.email=p.email; if(p.phone) d.mobile=p.phone; return {kind:'profile',title:p.name,on_date:null,detail:JSON.stringify(d),created_by:uid}; });
    var pr=await sb.from('day_items').insert(profRows);
    if(pr.error && msg){ msg.style.color='#7A6224'; msg.textContent='People imported, but stations did not save: '+pr.error.message; }
  }
  var withWage=list.filter(function(p){ return p.wage; });
  if(withWage.length){
    var wr=await sb.from('pay_rates').upsert(withWage.map(function(p){ return {person_name:p.name, wage:p.wage, updated_at:new Date().toISOString()}; }));
    if(wr.error && msg){ msg.style.color='#7A6224'; msg.textContent='People imported, but pay rates did not save: '+wr.error.message; }
  }
  /* Anybody on the roster who is not in the file has almost certainly left -- but that is
     a decision about a person, so it is offered rather than done. Nothing is deleted:
     they move to Former team with their record intact, the same as any other leaver. */
  try{
    var inFile={}; (window._impFresh||[]).forEach(function(p){ inFile[p.name.toLowerCase()]=1; });
    var gone=rosterNames().filter(function(n){ return !isArchived(n) && posOf(n)!=='Owner' && !inFile[n.toLowerCase()]; });
    if(gone.length && confirm(gone.length+(gone.length===1?' person is':' people are')+' on your roster but not in this file:\n\n'+gone.join('\n')+'\n\nMove them to Former team? Nothing is deleted \u2014 their record is kept and they can be rehired.')){
      for(var gi=0; gi<gone.length; gi++){
        var nm=gone[gi];
        var ex=await sb.from('day_items').select('id').eq('kind','archived').eq('title',nm).maybeSingle();
        if(ex.data) continue;
        await sb.from('day_items').insert({kind:'archived',title:nm,on_date:null,
          detail:JSON.stringify({reason:'',rehire:'',notes:'Not on the roster imported '+isoDate(new Date())+'.',date:isoDate(new Date())}),
          created_by:state.user.id});
      }
    }
  }catch(e){}
  var m=document.getElementById('impModal'); if(m) m.remove();
  try{ await Promise.all([loadPositions(), loadProfiles(), loadArchived()]); }catch(e){}
  try{ go('team',{ttab:'roster'}); }catch(e){ location.reload(); }
};


/* ---------- Skills setup, asked by station instead of by person ----------
   Setting skills person-by-person means opening 15 profiles and ticking 12 boxes in
   each: 180 interactions across 15 screens, which is where setup gets abandoned.
   Asked the other way round -- one station, tap everyone who can work it -- it is
   12 screens and the same data. It also matches how an owner actually thinks: you
   know who your closers are as a group, you don't recall it one person at a time. */
window._skillStations=function(){
  var list=[];
  try{ if(Array.isArray(state.settings.stations)) list=state.settings.stations.slice(); }catch(e){}
  /* Stations imported onto people may not be in the configured list yet, so include
     them -- but only from people who still work here. Archived staff keep whatever they
     were imported with, and folding those back in resurrects every station the owner
     just cleaned up: a tidied list of 10 came back as 16 because eight former employees
     still carried BOH, FOH, Coffee and Cashier. */
  try{ Object.keys(window._profiles||{}).forEach(function(n){
    if(typeof isArchived==='function' && isArchived(n)) return;
    var r=(window._profiles[n]||{}).roles; if(Array.isArray(r)) r.forEach(function(st){ if(st && list.indexOf(st)<0) list.push(st); });
  }); }catch(e){}
  return list;
};
window._skillPeople=function(){
  try{ return rosterNames().filter(function(n){ return !isArchived(n) && posOf(n)!=='Owner'; }).sort(); }catch(e){ return []; }
};
/* ---------- One skills editor, not two ----------
   Skills live in exactly one place: day_items kind 'profile', field roles (plus
   skillLevels). Two different screens were writing it -- the Skills grid on Team, and a
   station-by-station modal The Brain opened. Same dataset, two interfaces, so whichever
   you used last silently won and neither showed you the other.

   The modal is gone. The Brain sends you to the grid, which is the one that shows every
   person against every station at once and is the only one that can show a gap. */
window.openSkillsSetup=function(){ go('team',{ttab:'skills'}); };


/* ---------- Concept templates ----------
   Stations are wildly different by concept: a coffee and bagel shop runs 6-8, a QSR
   runs 20+, and a casual place with a bar has servers, bartenders and a kitchen
   brigade that share almost nothing with either. Starting everyone from a blank list
   (or from one restaurant's list) means every operator does the same tedious guessing.
   These are starting points, not rules -- every station can be renamed, removed or
   added to, because the words a team actually uses on the floor matter more than ours. */
window.CONCEPTS=[
  {id:'coffee', name:'Coffee / bakery cafe', blurb:'Counter service, espresso, baked goods',
   stations:['Register','Espresso Bar','Bake','Roller','Prep','Expo','Dish'],
   dayparts:['Open','Morning Rush','Midday','Close']},
  {id:'qsr', name:'Quick service (QSR)', blurb:'Drive-thru, front counter, high volume',
   stations:['Front Counter','Drive-Thru Order','Drive-Thru Window','Headset','Grill','Fries','Breading','Assembly','Expo','Bagger','Runner','Prep','Dining Room','Dish'],
   dayparts:['Breakfast','Lunch','Dinner','Late Night']},
  {id:'fastcasual', name:'Fast casual', blurb:'Order at counter, made-to-order line',
   stations:['Register','Make Line','Grill','Prep','Expo','Dining Room','Dish'],
   dayparts:['Open','Lunch','Dinner','Close']},
  {id:'casual', name:'Casual dining with bar', blurb:'Servers, full bar, table service',
   stations:['Host','Server','Bartender','Barback','Busser','Food Runner','Line Cook','Prep Cook','Expo','Dish'],
   dayparts:['Lunch','Happy Hour','Dinner','Late']},
  {id:'finedining', name:'Fine dining', blurb:'Full service, brigade kitchen',
   stations:['Host','Server','Sommelier','Bartender','Busser','Runner','Garde Manger','Saute','Grill','Pastry','Expo','Dish'],
   dayparts:['Prep','Dinner','Close']},
  {id:'pizza', name:'Pizza', blurb:'Dough, oven, delivery or carry-out',
   stations:['Register','Phones','Dough','Make Line','Oven','Cut & Box','Delivery','Prep','Dish'],
   dayparts:['Open','Lunch','Dinner','Close']},
  {id:'bar', name:'Bar / pub', blurb:'Drinks led, kitchen support',
   stations:['Bartender','Barback','Server','Host','Kitchen','Dish'],
   dayparts:['Open','Happy Hour','Evening','Late']},
  {id:'truck', name:'Food truck / small counter', blurb:'Small team, tight space',
   stations:['Window','Grill','Prep','Expo'],
   dayparts:['Prep','Service','Close']}
];
window.openConceptSetup=function(){
  var w=document.createElement('div'); w.id='cxModal';
  w.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:18px';
  w.innerHTML='<div id="cxCard" style="background:var(--card,#fff);color:var(--ink,#111);border-radius:12px;max-width:600px;width:100%;max-height:88vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)"></div>';
  document.body.appendChild(w); _cxPick();
};
window._cxPick=function(){
  var c=document.getElementById('cxCard'); if(!c) return;
  var h='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div><div style="font-weight:800;font-size:18px">What kind of restaurant is this?</div>'
    +'<div class="muted" style="font-size:14px;margin-top:4px">Pick the closest one. It just fills in a starting set of stations — you can rename or remove any of them next.</div></div>'
    +'<button onclick="var m=document.getElementById(\'cxModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>';
  h+='<div style="display:grid;gap:9px;margin-top:16px">'
    + CONCEPTS.map(function(k,i){ return '<button onclick="_cxChoose('+i+')" style="text-align:left;background:transparent;border:1.5px solid var(--line2,#d5dde0);border-radius:12px;padding:13px 15px;cursor:pointer;color:inherit">'
        +'<div style="font-weight:700;font-size:15.5px">'+esc(k.name)+'</div>'
        +'<div class="muted" style="font-size:12.5px;margin-top:2px">'+esc(k.blurb)+' · '+k.stations.length+' stations</div></button>'; }).join('')
    +'</div>';
  c.innerHTML=h;
};
window._cxChoose=function(i){
  var k=CONCEPTS[i]; window._cxSel=JSON.parse(JSON.stringify(k));
  _cxEdit();
};
window._cxEdit=function(){
  var k=window._cxSel, c=document.getElementById('cxCard'); if(!c) return;
  var h='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div><div style="font-weight:800;font-size:18px">Make these your own</div>'
    +'<div class="muted" style="font-size:14px;margin-top:4px">Use the words your team actually says on the floor. Remove anything you do not run.</div></div>'
    +'<button onclick="var m=document.getElementById(\'cxModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>';
  h+='<div style="margin-top:16px;display:flex;flex-direction:column;gap:7px">'
    + k.stations.map(function(st,j){ return '<div style="display:flex;gap:8px;align-items:center">'
        +'<input value="'+esc(st)+'" oninput="_cxSet('+j+',this.value)" style="flex:1;padding:9px 12px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:transparent;color:inherit">'
        +'<button onclick="_cxDel('+j+')" title="Remove" style="border:none;background:transparent;font-size:18px;cursor:pointer;color:var(--muted,#6b8087);line-height:1">&times;</button></div>'; }).join('')
    +'</div>';
  h+='<button onclick="_cxAdd()" style="margin-top:10px;background:transparent;border:1px dashed var(--line2,#d5dde0);border-radius:8px;padding:9px 14px;font-size:14px;cursor:pointer;color:inherit">+ Add a station</button>';
  h+='<div style="display:flex;gap:9px;margin-top:18px;align-items:center">'
    +'<button onclick="_cxSave()" id="cxGo" style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer">Save '+k.stations.length+' stations</button>'
    +'<button onclick="_cxPick()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:11px 16px;cursor:pointer;color:inherit">Back</button>'
    +'<span id="cxMsg" class="muted" style="font-size:12.5px"></span></div>';
  c.innerHTML=h;
};
window._cxSet=function(j,v){ window._cxSel.stations[j]=v; };
window._cxDel=function(j){ window._cxSel.stations.splice(j,1); _cxEdit(); };
window._cxAdd=function(){ window._cxSel.stations.push(''); _cxEdit(); };
window._cxSave=async function(){
  var list=window._cxSel.stations.map(function(x){ return String(x||'').trim(); }).filter(Boolean);
  var seen={}, out=[]; list.forEach(function(x){ var k=x.toLowerCase(); if(!seen[k]){ seen[k]=1; out.push(x); } });
  var msg=document.getElementById('cxMsg'), go=document.getElementById('cxGo');
  if(!out.length){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Add at least one station.'; } return; }
  if(go){ go.disabled=true; go.textContent='Saving…'; }
  var r=await window._replaceKind('stations',{kind:'stations',title:'stations',on_date:null,detail:JSON.stringify(out),created_by:state.user.id});
  if(!r.ok){ if(msg){ msg.style.color='#B32D2D'; msg.textContent=window._replaceMsg(r); } if(go){ go.disabled=false; go.textContent='Try again'; } return; }
  state.settings.stations=out;
  var m=document.getElementById('cxModal'); if(m) m.remove();
  if(confirm('Stations saved.\n\nSet who can work each one now? It is one screen per station — tap the people who can work it.')) openSkillsSetup();
};


/* ---------- Show a name people can act on ----------
   Everywhere the app picked a person it showed only their first name. With two Jessicas
   on the roster the assignment list read "Jessica" and "Jessica", so an owner had a coin
   flip between a manager and a trainee. Full names everywhere would be noisy -- nobody
   says "Baylee Furler" out loud -- so the last initial appears only when the first name
   is shared by someone else currently on the team. Ambiguity is the trigger, not policy. */
window.dispName=function(n){
  n=String(n||'').trim(); if(!n) return '';
  const parts=n.split(/\s+/); const first=parts[0]; const last=parts[parts.length-1];
  if(parts.length<2) return first;
  let peers=[];
  try{ peers=rosterNames().filter(x=>x&&x!==n&&!isArchived(x)&&String(x).trim().split(/\s+/)[0].toLowerCase()===first.toLowerCase()); }
  catch(e){ return n; }
  if(!peers.length) return first;                       // nobody else has this first name
  const li=last.charAt(0).toUpperCase();
  const initialClash = peers.some(x=>{ const lp=String(x).trim().split(/\s+/); return lp[lp.length-1].charAt(0).toUpperCase()===li; });
  if(!initialClash) return first+' '+li+'.';            // "Jessica S." is enough
  return first+' '+last;                                // two Jessica S-somethings: use the whole name
};


/* ================= The Brain =================
   What the restaurant knows about itself: its stations, who can work them, how many
   people it needs and when, and who has to be in charge. Auto-draft is only as good as
   this, which is why it lived scattered across the schedule page and Settings and why
   neither screen made sense. Gathering it in one place does two things: the schedule page
   becomes just the schedule, and the setup work gets a visible payoff -- a readiness
   score that climbs as you fill it in, and a plain list of what auto-draft still cannot
   do without you. Nobody finishes a forty-minute setup on faith. */

/* ---------- Set everyone's pay in one place ----------
   Pay was only editable one person at a time, behind a tap into a profile that also holds
   birthdays and emergency contacts. Fifteen people meant fifteen round trips, so of course
   some were missed, some sat below minimum wage, and nobody could see that at a glance.
   One screen, every rate visible, anything under the legal floor flagged. */
window._payLoad = async function(){
  await Promise.all([loadPositions(), loadProfiles(), loadArchived()]);
  const people = rosterNames().filter(n=>!isArchived(n) && posOf(n)!=='Owner').sort();
  const r = await sb.from('pay_rates').select('person_name,wage');
  const cur = {}; (r.data||[]).forEach(x=>cur[x.person_name]=+x.wage);
  window._payCur = cur;
  /* Rates on file for people who are not on the roster. Twenty-three rows for sixteen
     people is not a bug in itself -- a departed person's rate is what makes their past
     shifts cost anything, so deleting it silently rewrites last year's labour. They are
     listed separately, and removing one says what it costs. */
  window._payOff = Object.keys(cur).filter(function(n){ return people.indexOf(n)<0; }).sort();
  window._payPeople = people;
  /* Salary used to be a box on the profile while the hourly rate was here, so setting
     somebody's pay meant knowing which of the two screens applied to them. It is one
     question -- what do we pay this person -- and it belongs on one screen. */
  const sal={}; people.forEach(function(n){ const pr=(window._profiles||{})[n]||{}; sal[n]=(+pr.salary>0)?+pr.salary:null; });
  window._paySal = sal;
  window._paySal0 = Object.assign({}, sal);
  /* How somebody is paid is its own fact, not something to infer from whether a number is
     big enough. Inferring it meant switching a person to salary had to plant a fake value
     (0.0001) just to make the row change shape -- which then displayed as pennies a year
     and blocked the save until you noticed. */
  const typ={}; people.forEach(function(n){ typ[n] = (+sal[n]>0) ? 'salary' : 'hourly'; });
  window._payType = typ;
};
/* The sidebar had its own Pay rates page with a second, worse version of this list -- first
   names only, no minimum-wage check, no idea who was salaried -- writing to the same table.
   Two screens for one number is how a rate ends up wrong in the one you did not open. The
   page and the button now render the same editor. */
async function vPay(v){
  if(!canSee(state.page)){ go('home'); return; }
  setTitle('Pay rates','Leadership only — what you pay, in one place');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  window._payInline=true;
  await _payLoad();
  v.innerHTML='<div class="card" style="padding:13px 15px;margin-bottom:14px;display:flex;gap:10px;align-items:center">'
    +'<i class="ti ti-lock" style="color:var(--brand);font-size:18px"></i>'
    +'<div class="faint" style="font-size:12.5px">Only leadership sees this page. Pay never appears on the schedule.</div></div>'
    +'<div class="card" id="payCard" style="padding:20px 22px"></div>';
  _payRender();
}
window._payRender = function(){
  const c=document.getElementById('payCard'); if(!c) return;
  const people=window._payPeople, cur=window._payCur;
  const MINW = 15.15;   // Arizona
  const inline=!!window._payInline;
  let h='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div>'+(inline?'':'<div style="font-weight:800;font-size:18px">Pay rates</div>')
    +'<div class="muted" style="font-size:14px;margin-top:3px">Everyone in one place — hourly or salaried. Use the button on the right of a row to switch someone between the two.</div></div>'
    + (inline?'':'<button onclick="var m=document.getElementById(\'payModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button>')
    +'</div>';
  h+='<div style="display:flex;gap:8px;align-items:center;margin-top:14px;flex-wrap:wrap">'
    +'<input id="payAllVal" type="number" step="0.01" placeholder="15.15" style="width:110px;padding:8px 10px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:transparent;color:inherit">'
    +'<button onclick="_payFillBlank()" style="border:1px solid var(--line2,#d5dde0);background:transparent;color:inherit;border-radius:8px;padding:8px 12px;font-size:12.5px;cursor:pointer">Fill the blanks with this</button></div>';
  h+='<div style="display:flex;flex-direction:column;gap:6px;margin-top:14px">';
  people.forEach(function(n){
    const q=JSON.stringify(n).replace(/"/g,'&quot;');
    const sal=(window._payType&&window._payType[n]==='salary');
    const v=cur[n]!=null? cur[n] : '';
    const low = !sal && v!=='' && +v < MINW;
    h+='<div style="display:flex;gap:10px;align-items:center;border:1px solid '+(low?'#E4B8A8':'var(--line2,#d5dde0)')+';background:'+(low?'#F9EDE8':'transparent')+';border-radius:12px;padding:9px 12px">'
      /* Full names here, not the shortened form used elsewhere. This is a payroll decision:
         getting the wrong Jessica costs somebody real money, and the screen has room. */
      +'<span style="flex:1;min-width:0;font-size:14px;font-weight:600">'+esc(n)+'</span>'
      +'<span class="muted" style="font-size:12.5px;min-width:82px">'+esc(posOf(n))+'</span>'
      + (sal
          ? '<span style="display:flex;align-items:center;gap:4px"><span class="muted" style="font-size:12.5px">salary $</span>'
            +'<input type="number" step="500" value="'+esc(String(window._paySal[n]>0?window._paySal[n]:''))+'" oninput="_paySalSet('+q+',this.value)" onblur="_payRender()" style="width:104px;padding:7px 9px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:var(--card,#fff);color:inherit">'
            +'<span class="muted" style="font-size:12.5px">/yr</span></span>'
          : '<span style="display:flex;align-items:center;gap:4px"><span class="muted" style="font-size:14px">$</span>'
            +'<input type="number" step="0.01" value="'+esc(String(v))+'" data-payfor="'+esc(n)+'" oninput="_paySet('+q+',this.value)" style="width:92px;padding:7px 9px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:var(--card,#fff);color:inherit"><span class="muted" style="font-size:12.5px">/hr</span></span>')
      /* The old control was one button labelled "Salaried" on an hourly person -- it read
         as a statement of fact, so clicking it to "mark" somebody silently changed how
         they are paid. Two options, the current one filled in. */
      +'<span style="display:inline-flex;border:1px solid var(--line2,#d5dde0);border-radius:8px;overflow:hidden;flex:none">'
      +  '<button onclick="_paySetType('+q+',&quot;hourly&quot;)" style="border:none;padding:5px 10px;font-size:12.5px;cursor:pointer;font-family:inherit;background:'+(sal?'transparent':'var(--brand,#4a9cad)')+';color:'+(sal?'var(--muted)':'#fff')+'">Hourly</button>'
      +  '<button onclick="_paySetType('+q+',&quot;salary&quot;)" style="border:none;border-left:1px solid var(--line2,#d5dde0);padding:5px 10px;font-size:12.5px;cursor:pointer;font-family:inherit;background:'+(sal?'var(--brand,#4a9cad)':'transparent')+';color:'+(sal?'#fff':'var(--muted)')+'">Salary</button>'
      +'</span>'
      +'</div>'
      + (low? '<div style="font-size:12.5px;color:#A8401C;margin:-2px 0 2px 12px">Below the $'+MINW.toFixed(2)+' minimum</div>' : '');
  });
  h+='</div>';
  h+='<div style="display:flex;gap:9px;margin-top:18px;align-items:center;flex-wrap:wrap">'
    +'<button onclick="_paySave()" id="payGo" style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer">Save pay rates</button>'
    + (inline?'':'<button onclick="var m=document.getElementById(\'payModal\');if(m)m.remove()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:11px 16px;cursor:pointer;color:inherit">Cancel</button>')
    +'<span id="payMsg" class="muted" style="font-size:12.5px"></span></div>';
  /* These were invisible: the page showed sixteen people while the table held twenty-three
     rates, so nobody could tell the difference between a rate that is live and one left
     over from somebody who quit. */
  const off=window._payOff||[];
  if(off.length){
    h+='<div style="margin-top:26px;border-top:1px solid var(--line);padding-top:16px">'
      +'<div style="font-weight:800;font-size:14px">No longer on the roster <span class="faint" style="font-weight:600">\u00b7 '+off.length+'</span></div>'
      +'<div class="muted" style="font-size:12.5px;line-height:1.55;margin:4px 0 11px">These rates are not paid to anyone. They are what makes each person\u2019s <b>past</b> shifts cost what they cost, so removing one rewrites the labour figures for the weeks they worked. Remove a row only when it was never a real person \u2014 a duplicate, or a name typed twice.</div>'
      + off.map(function(n){ return '<div class="row" style="gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">'
          +'<div style="flex:1;min-width:0;font-size:14px">'+esc(n)+'</div>'
          +'<span class="faint" style="font-size:13px;font-variant-numeric:tabular-nums">$'+(+window._payCur[n]||0).toFixed(2)+'/hr</span>'
          +'<button onclick="payDropRate('+JSON.stringify(n).replace(/"/g,'&quot;')+')" style="border:1px solid var(--line2);background:var(--card);border-radius:8px;padding:4px 10px;font-size:12.5px;cursor:pointer;color:var(--muted);font-family:inherit">Remove</button></div>'; }).join('')
      +'</div>';
  }
  c.innerHTML=h;
};
window.payDropRate=async function(name){
  if(!confirm('Remove the pay rate on file for '+name+'?\n\nAny past shift of theirs will cost $0 from now on, so the labour figures for those weeks will change. Do this only for a duplicate or a name typed twice.')) return;
  const r=await sb.from('pay_rates').delete().eq('person_name',name);
  if(r&&r.error){ alert('That did not save: '+r.error.message); return; }
  await _payLoad(); _payRender();
};
window._paySet = function(n,v){ window._payCur[n] = v===''? null : +v; };
window._paySalSet = function(n,v){ window._paySal[n] = v===''? null : +v; };
window._paySetType = function(n, t){
  if(!window._payType) window._payType={};
  if(window._payType[n]===t) return;
  window._payType[n]=t;
  /* Only one of the two can hold a figure, or labour cost has to guess which you meant.
     Nothing is invented: an empty box is empty until you fill it. */
  if(t==='salary'){ window._payCur[n]=null; }
  else { window._paySal[n]=null; }
  _payRender();
};
window._payToggleSal = function(n){ window._paySetType(n, (window._payType&&window._payType[n]==='salary')?'hourly':'salary'); };

window._payFillBlank = function(){
  const v=+(document.getElementById('payAllVal')||{}).value;
  if(!(v>0)) { alert('Put a rate in the box first.'); return; }
  window._payPeople.forEach(function(n){
    if(+(window._paySal[n]||0)>0) return;                     // salaried people have no hourly rate
    if(window._payCur[n]==null || window._payCur[n]==='') window._payCur[n]=v;
  });
  _payRender();
};
window._paySave = async function(){
  const go=document.getElementById('payGo'), msg=document.getElementById('payMsg');
  /* It used to name only the first person blocking the save, so fixing them and pressing
     Save again produced the same sentence with a different name, several times over. */
  const T=window._payType||{};
  const half=window._payPeople.filter(n=>{ if(T[n]!=='salary') return false; const sv=+(window._paySal[n]||0); return !(sv>=1000); });
  if(half.length){ if(msg){ msg.style.color='#B32D2D'; msg.textContent=(half.length===1?'Put a yearly figure in for ':'Put a yearly figure in for these, or switch them back to hourly: ')+half.join(', ')+(half.length===1?', or switch them back to hourly.':''); } return; }
  if(go){ go.disabled=true; go.textContent='Saving…'; }
  const rows=[], clear=[];
  window._payPeople.forEach(function(n){
    if(T[n]==='salary'){ clear.push(n); return; }     // salaried: no hourly row at all
    const v=window._payCur[n];
    if(v==null || v==='' || !(+v>0)) { clear.push(n); return; }
    rows.push({person_name:n, wage:+v, updated_at:new Date().toISOString()});
  });
  try{
    /* Salary lives on the person's profile because that is what the schedule already reads.
       Only the ones that changed get rewritten. */
    const S=window._paySal, S0=window._paySal0||{};
    for(const n of window._payPeople){
      const now=(+S[n]>0)? +S[n] : null, was=(+S0[n]>0)? +S0[n] : null;
      if(now===was) continue;
      const d=(window._profiles||{})[n]||(window._profiles[n]={});
      if(now==null) d.salary=null; else d.salary=now;
      await _saveProfileImmediate(n);
    }
  }catch(e){
    if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not saved: '+(e.message||e); }
    if(go){ go.disabled=false; go.textContent='Try again'; } return;
  }
  if(clear.length){ const d=await sb.from('pay_rates').delete().in('person_name', clear); if(d.error && msg){ msg.style.color='#B32D2D'; msg.textContent=d.error.message; } }
  if(rows.length){ const u=await sb.from('pay_rates').upsert(rows);
    if(u.error){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not saved: '+u.error.message; } if(go){ go.disabled=false; go.textContent='Try again'; } return; } }
  const m=document.getElementById('payModal'); if(m) m.remove();
  if(state.page==='pay'){ try{ vPay(document.getElementById('view')); }catch(e){} }
  else { try{ vBrain(document.getElementById('view')); }catch(e){} }
};

/* ---------- Contact details in one place ----------
   The app records every notification -- schedule published, availability approved -- and
   then has nowhere to send it. Four of seventeen people had an email on file and eleven
   had no account at all, which nothing in the app showed you. Delivery is worthless before
   this is filled in: a schedule that reaches a quarter of the team is worse than one that
   reaches nobody, because you stop telling people in person. Same shape as pay: one screen,
   everybody visible, gaps flagged. */
window.openContactEditor = async function(){
  /* Four loads, one after another, before the batch below even started -- the Brain was
     making five round trips in series. None of them wait on each other. */
  await Promise.all([loadSettings(), loadPositions(), loadProfiles(), loadArchived()]);
  const people = rosterNames().filter(n=>!isArchived(n)).sort();
  let accts=[];
  try{ const r=await sb.from('profiles').select('name'); accts=(r.data||[]).map(x=>x.name); }catch(e){}
  window._ctAcct = new Set(accts);
  window._ctPeople = people;
  window._ctVals = {};
  people.forEach(function(n){
    const pr=(window._profiles||{})[n]||{};
    window._ctVals[n] = { email:(pr.email||'').trim(), mobile:(pr.mobile||'').trim(),
                          _e0:(pr.email||'').trim(), _m0:(pr.mobile||'').trim() };
  });
  let w=document.getElementById('ctModal'); if(w) w.remove();
  w=document.createElement('div'); w.id='ctModal';
  w.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  w.innerHTML='<div id="ctCard" style="background:var(--card,#fff);color:var(--ink,#111);border-radius:12px;max-width:620px;width:100%;max-height:90vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)"></div>';
  document.body.appendChild(w); _ctRender();
};
window._ctIsEmail = function(s){ return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((s||'').trim()); };
window._ctDigits  = function(s){ return (s||'').replace(/\D/g,''); };
window._ctIsPhone = function(s){ const d=_ctDigits(s); return d.length===10 || (d.length===11 && d[0]==='1'); };
window._ctRender = function(){
  const c=document.getElementById('ctCard'); if(!c) return;
  const people=window._ctPeople, V=window._ctVals, A=window._ctAcct;
  const nEmail = people.filter(n=>_ctIsEmail(V[n].email)).length;
  const nAcct  = people.filter(n=>A.has(n)).length;
  const code   = (state.settings&&state.settings.join_code)||'';
  let h='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div><div style="font-weight:800;font-size:18px">Contact details</div>'
    +'<div class="muted" style="font-size:14px;margin-top:3px">How your team hears about a new schedule. Without an email address, they do not.</div></div>'
    +'<button onclick="var m=document.getElementById(\'ctModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>';

  h+='<div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:14px;padding:12px 14px;border:1px solid var(--line2,#d5dde0);border-radius:12px">'
    +'<div><div style="font-size:18px;font-weight:800;font-variant-numeric:tabular-nums">'+nEmail+' / '+people.length+'</div>'
      +'<div class="faint" style="font-size:12.5px">can be emailed</div></div>'
    +'<div><div style="font-size:18px;font-weight:800;font-variant-numeric:tabular-nums">'+nAcct+' / '+people.length+'</div>'
      +'<div class="faint" style="font-size:12.5px">have signed in</div></div>'
    + (code? '<div style="flex:1;min-width:150px;display:flex;align-items:center;justify-content:flex-end">'
        +'<button onclick="copyInvite('+JSON.stringify(code).replace(/"/g,'&quot;')+')" style="border:1px solid var(--line2,#d5dde0);background:transparent;color:inherit;border-radius:8px;padding:8px 12px;font-size:12.5px;cursor:pointer"><i class="ti ti-copy"></i> Copy the invite</button></div>' : '')
    +'</div>';

  h+='<div style="display:flex;flex-direction:column;gap:6px;margin-top:14px">';
  people.forEach(function(n){
    const v=V[n];
    const badEmail = v.email!=='' && !_ctIsEmail(v.email);
    const badPhone = v.mobile!=='' && !_ctIsPhone(v.mobile);
    const missing  = !_ctIsEmail(v.email);
    const bord = (badEmail||badPhone) ? '#E4B8A8' : (missing? '#E4CFA3' : 'var(--line2,#d5dde0)');
    const bg   = (badEmail||badPhone) ? '#F9EDE8' : 'transparent';
    const q=JSON.stringify(n).replace(/"/g,'&quot;');
    h+='<div style="border:1px solid '+bord+';background:'+bg+';border-radius:12px;padding:10px 12px">'
      +'<div style="display:flex;gap:9px;align-items:baseline;flex-wrap:wrap">'
        +'<span style="font-size:14px;font-weight:600">'+esc(n)+'</span>'
        +'<span class="muted" style="font-size:12.5px">'+esc(posOf(n))+'</span>'
        + (A.has(n) ? '<span style="font-size:11.5px;font-weight:700;color:#2C6E4B;border:1px solid #B9D6C4;border-radius:99px;padding:1px 7px">signed in</span>'
                    : '<span style="font-size:11.5px;font-weight:700;color:#7A5B1E;border:1px solid #E4CFA3;border-radius:99px;padding:1px 7px">no account yet</span>')
      +'</div>'
      +'<div style="display:flex;gap:8px;margin-top:7px;flex-wrap:wrap">'
        +'<input type="email" value="'+esc(v.email)+'" placeholder="email address" autocomplete="off"'
          +' oninput="_ctSet('+q+',\'email\',this.value)" onblur="_ctRender()"'
          +' style="flex:1;min-width:180px;padding:7px 9px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:var(--card,#fff);color:inherit">'
        +'<input type="tel" value="'+esc(v.mobile)+'" placeholder="mobile (optional)" autocomplete="off"'
          +' oninput="_ctSet('+q+',\'mobile\',this.value)" onblur="_ctRender()"'
          +' style="width:150px;padding:7px 9px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:var(--card,#fff);color:inherit">'
      +'</div>'
      + (badEmail? '<div style="font-size:12.5px;color:#A8401C;margin-top:5px">That does not look like an email address</div>':'')
      + (badPhone? '<div style="font-size:12.5px;color:#A8401C;margin-top:5px">A mobile number should be 10 digits</div>':'')
      +'</div>';
  });
  h+='</div>';
  h+='<div style="display:flex;gap:9px;margin-top:18px;align-items:center;flex-wrap:wrap">'
    +'<button onclick="_ctSave()" id="ctGo" style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer">Save contacts</button>'
    +'<button onclick="var m=document.getElementById(\'ctModal\');if(m)m.remove()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:11px 16px;cursor:pointer;color:inherit">Cancel</button>'
    +'<span id="ctMsg" class="muted" style="font-size:12.5px"></span></div>';
  c.innerHTML=h;
};
window._ctSet = function(n,k,val){ const v=window._ctVals[n]; if(v) v[k]=val; };
window._ctSave = async function(){
  const go=document.getElementById('ctGo'), msg=document.getElementById('ctMsg');
  const V=window._ctVals;
  const bad=window._ctPeople.filter(function(n){
    return (V[n].email!=='' && !_ctIsEmail(V[n].email)) || (V[n].mobile!=='' && !_ctIsPhone(V[n].mobile));
  });
  if(bad.length){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='Fix the flagged rows first.'; } return; }
  if(go){ go.disabled=true; go.textContent='Saving…'; }
  /* Only people whose details actually changed get written -- a blind seventeen-person
     rewrite is slow and gives seventeen chances to lose something. */
  const changed=window._ctPeople.filter(function(n){
    return V[n].email.trim()!==V[n]._e0 || V[n].mobile.trim()!==V[n]._m0;
  });
  try{
    for(const n of changed){
      const d=(window._profiles||{})[n]||(window._profiles[n]={});
      d.email  = V[n].email.trim();
      d.mobile = V[n].mobile.trim();
      await _saveProfileImmediate(n);
    }
  }catch(e){
    if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not saved: '+(e.message||e); }
    if(go){ go.disabled=false; go.textContent='Try again'; }
    return;
  }
  const m=document.getElementById('ctModal'); if(m) m.remove();
  try{ vBrain(document.getElementById('view')); }catch(e){}
};
/* The debounced writer is right for a checkbox nobody waits on. A Save button is waited on,
   so this is the same merge without the timer -- and it throws, so the caller can say so. */
async function _saveProfileImmediate(name){
  const d=(window._profiles||{})[name]; if(!d) return;
  const cur=await sb.from('day_items').select('id,detail').eq('kind','profile').eq('title',name)
              .order('id',{ascending:false}).limit(1).maybeSingle();
  if(cur.error) throw cur.error;
  let stored={}; try{ stored=JSON.parse((cur.data&&cur.data.detail)||'{}')||{}; }catch(e){ stored={}; }
  const merged=Object.assign({}, stored, d);
  const del=await sb.from('day_items').delete().eq('kind','profile').eq('title',name);
  if(del.error) throw del.error;
  const ins=await sb.from('day_items').insert({kind:'profile',title:name,on_date:null,
              detail:JSON.stringify(merged),created_by:state.user.id});
  if(ins.error){
    /* Put it back rather than leave the person with no profile at all. */
    if(cur.data) await sb.from('day_items').insert({kind:'profile',title:name,on_date:null,
                    detail:cur.data.detail,created_by:state.user.id});
    throw ins.error;
  }
  window._profiles[name]=merged;
}

/* The Brain used to open its own pay editor and its own availability grid, on top of the
   real ones. That is two doors to one room, and which door you came through decided what
   you could do once inside. It points now, and edits nothing: every row hands you to the
   screen that owns that fact. When something moves, it moves here and nowhere else. */
window.goEdit=function(what){
  if(what==='pay'){ go('pay'); return; }
  /* The grid lives on that tab now, so this only has to get you there. Opening a modal
     on arrival would put a second copy on top of the one already on the page. */
  if(what==='avail'){ go('schedule',{stab:'availability'}); return; }
};
async function vBrain(v){
  if(!canSee('brain')){ go('home'); return; }
  setTitle('The Brain','What your restaurant knows about itself — everything auto-draft needs, in one place');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  await loadSettings(); await Promise.all([loadPositions(), loadProfiles(), loadArchived()]);
  const [rcov, rav, rpay, rrev] = await Promise.all([
    sb.from('day_items').select('detail').eq('kind','covrules').order('id',{ascending:false}).limit(1).maybeSingle(),
    sb.from('availability').select('person_name'),
    sb.from('pay_rates').select('person_name,wage'),
    sb.from('day_items').select('detail').eq('kind','avreview').order('id',{ascending:false}).limit(1).maybeSingle()
  ]);
  const people = rosterNames().filter(n=>!isArchived(n) && posOf(n)!=='Owner');
  const stations = (state.settings && Array.isArray(state.settings.stations)) ? state.settings.stations : [];
  const skilled = people.filter(n=>(((window._profiles||{})[n]||{}).roles||[]).length>0);
  /* Availability is judged by whether the team has been reviewed, not by how many rows
     exist -- somebody free all week legitimately has none. Anyone hired since the last
     review is flagged, so a new starter is caught without invalidating the whole pass. */
  /* How many people actually carry a scheduling limit. Someone with none is not wrong --
     it means auto-draft may use them any day, any hours, up to the defaults. */
  const RULE_KEYS=['minHrs','maxHrs','maxDays','maxRun','offRun','maxShift','salary'];
  const ruleCount = people.filter(n=>{ const pr=(window._profiles||{})[n]||{}; return RULE_KEYS.some(k=>pr[k]!=null && pr[k]!==''); }).length;
  let avReviewed=false, avNew=[];
  try{
    const d=JSON.parse((rrev.data&&rrev.data.detail)||'null');
    if(d && Array.isArray(d.people)){ avReviewed=true; avNew=people.filter(n=>d.people.indexOf(n)<0); }
  }catch(e){}
  /* Reachability. Everyone on the roster counts here, owners included -- the point is
     whether a published schedule can actually get to a person, and that is not a question
     about their job title. */
  const allPeople = rosterNames().filter(n=>!isArchived(n));
  const reachable = allPeople.filter(n=>{ const e=(((window._profiles||{})[n]||{}).email||'').trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e); });
  const paid = new Set((rpay.data||[]).filter(r=>+r.wage>0).map(r=>r.person_name));
  const withPay = people.filter(n=>paid.has(n));
  let cov=null; try{ cov=JSON.parse((rcov.data&&rcov.data.detail)||'null'); }catch(e){}
  const covSet = !!(cov && cov.matrix && cov.matrix.blocks && Object.keys(cov.matrix.blocks).length);
  const leaders = people.filter(n=>['GM','Manager','Supervisor'].indexOf(posOf(n))>=0);

  const parts = [
    {k:'stations', done: stations.length>0,        label:'Stations',        detail: stations.length? stations.length+' set up' : 'None yet',
     why:'Auto-draft cannot place anyone until it knows what jobs exist.', act: stations.length?'openStationClean()':'openConceptSetup()', cta: stations.length?'Tidy up stations':'Set up stations'},
    {k:'skills',   done: people.length? skilled.length===people.length : false, label:'Who works where', detail: people.length? skilled.length+' of '+people.length+' people' : 'No team yet',
     why:'Without skills, auto-draft will put people on stations they cannot run.', act:'openSkillsSetup()', cta:'Set skills'},
    {k:'coverage', done: covSet,                   label:'Coverage rules',  detail: covSet? 'Matrix set' : 'Not set',
     why:'This is how many people you need, hour by hour. Without it there is nothing to staff against.', act:"go('schedule',{stab:'schedule'}); setTimeout(function(){try{localStorage.setItem('sch_setup_open','1');var b=document.getElementById('schSetup');if(b)b.style.display='block';var e=document.getElementById('schSetup');if(e)e.scrollIntoView({behavior:'smooth',block:'center'});}catch(err){}},1200)", cta:'Set coverage'},
    {k:'leaders',  done: leaders.length>0,         label:'Leadership',      detail: leaders.length? leaders.length+' leader'+(leaders.length>1?'s':'') : 'Nobody assigned',
     why:'Every shift needs someone in charge. Auto-draft protects open and close first.', act:"go('team',{ttab:'roster'})", cta:'Set positions'},
    {k:'avail',    done: avReviewed && !avNew.length, label:'Availability',
     detail: !avReviewed ? 'Not reviewed yet'
             : avNew.length ? avNew.length+' new '+(avNew.length===1?'person needs':'people need')+' checking'
             : 'Reviewed for all '+people.length,
     why:'Auto-draft will schedule people when they cannot work until it knows their hours.', act:"goEdit('avail')", cta:'Set availability'},
    {k:'rules',    done: ruleCount>0, label:'Scheduling rules',
     detail: ruleCount? ruleCount+' of '+people.length+' people have limits set' : 'Nobody has limits set',
     why:'Hours, days per week, days off in a row, longest shift. These decide what auto-draft is allowed to do, and they were the hardest thing in the app to find.',
     act:"go('schedule',{stab:'team'})", cta:'Open rules', soft:true},
    {k:'pay',      skip: !canSee('pay'), done: people.length? withPay.length===people.length : false, label:'Pay rates', detail: people.length? withPay.length+' of '+people.length+' people' : 'No team yet',
     why:'Needed for labour cost and your labour target. Scheduling still works without it.', act:"goEdit('pay')", cta:'Set pay', soft:true},
    {k:'contact',  done: allPeople.length? reachable.length===allPeople.length : false, label:'Reaching your team',
     detail: allPeople.length? reachable.length+' of '+allPeople.length+' have an email on file' : 'No team yet',
     why:'Auto-draft does not need this, but a published schedule is only useful if people find out about it. Without an email address there is no way to tell them.',
     act:'openContactEditor()', cta:'Add contacts', soft:true}
  ];
  const shown = parts.filter(p=>!p.skip);
  const hard = shown.filter(p=>!p.soft);
  const ready = Math.round(hard.filter(p=>p.done).length / hard.length * 100);
  const blocking = shown.filter(p=>!p.done && !p.soft);

  let h = '';

  h += `<div class="card" style="padding:18px 20px;margin-bottom:16px">
    <div style="display:flex;align-items:baseline;gap:12px;flex-wrap:wrap">
      <div style="font-size:34px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums">${ready}%</div>
      <div style="flex:1;min-width:170px">
        <div style="font-weight:700;font-size:15.5px">${ready===100?'Auto-draft is ready':'Auto-draft is not ready yet'}</div>
        <div class="faint" style="font-size:12.5px">${ready===100?'Everything it needs is set. Build a week and it will hold up.':blocking.length+' thing'+(blocking.length>1?'s':'')+' still missing.'}</div>
      </div>
    </div>
    <div style="height:8px;background:var(--bg);border-radius:99px;margin-top:14px;overflow:hidden">
      <div style="height:8px;width:${ready}%;background:${ready===100?'#2C6E4B':'var(--brand)'};border-radius:99px;transition:width .3s"></div>
    </div>
  </div>`;

  /* This was a checklist: a row per thing, a tick, and a button that sent you somewhere
     else to do it. A checklist is something you finish and never open again, which is
     the opposite of what the Brain is for -- it is the standing answer to what this
     restaurant is, and it gets edited for as long as the restaurant exists.
     Tiles, in the same language as the Academy and Settings, each carrying its own
     state so you can see at a glance what the schedule is being built from. */
  /* Nine tiles on this page and two of them came out the same gold, because Set up
     picked its colours separately from What it knows. One list, no repeats. */
  const BRAIN_TONE={
    stations:['linear-gradient(135deg,#4A9CAD,#2A6E7A)','ti-layout-grid'],     /* teal    */
    skills:  ['linear-gradient(135deg,#8A5CF6,#5A2FC2)','ti-user-check'],      /* violet  */
    coverage:['linear-gradient(135deg,#C2402F,#8E2416)','ti-shield-check'],    /* red     */
    leaders: ['linear-gradient(135deg,#F4C43C,#C08A00)','ti-star'],            /* yellow  */
    avail:   ['linear-gradient(135deg,#3FA06B,#227048)','ti-calendar-time'],   /* green   */
    rules:   ['linear-gradient(135deg,#5C7CE0,#2F4BA8)','ti-gavel'],           /* indigo  */
    pay:     ['linear-gradient(135deg,#B0539B,#78256A)','ti-coin'],            /* magenta */
    notify:  ['linear-gradient(135deg,#38A0D8,#1B6795)','ti-bell'],            /* sky     */
    _setup:  ['linear-gradient(135deg,#D4573D,#9E2F1A)','ti-list-check'],      /* clay    */
    _settings:['linear-gradient(135deg,#6E7B8A,#41505E)','ti-settings']        /* slate   */
  };
  /* Getting started and Settings left the sidebar, so the Brain has to hold their doors.
     Two tiles, same language the Academy uses, under what the restaurant knows. */
  h += `<div class="sec" style="margin-top:0">Set up</div><div class="grid" style="margin-bottom:34px">`
    + [['setup','Getting started','The short list that gets a new restaurant running','ti-list-check','linear-gradient(135deg,#C9962E,#8E6510)'],
       ['settings','Settings','Name, colour, logo, join code, labour rules and who can see what','ti-settings','linear-gradient(135deg,#6E7B8A,#41505E)']]
      .filter(r=>canSee(r[0]))
      .map(([pg,label,desc,icon,grad])=>`<div class="card tile" onclick="go('${pg}')">
        <div class="tile-top" style="background:${grad}"><i class="ti ${icon}"></i><i class="ti ${icon} bg"></i></div>
        <div class="tile-body"><div class="tile-title">${label}</div><div class="tile-sub">${desc}</div></div>
      </div>`).join('') + `</div>`;

  h += `<div class="sec">What it knows</div><div class="grid">`;
  shown.forEach(p=>{
    const t=BRAIN_TONE[p.k]||['linear-gradient(135deg,#7FA82E,#4E7010)','ti-adjustments']; /* lime: used by nothing else */
    h += `<div class="card tile" onclick="${p.act}">
      <div class="tile-top" style="background:${t[0]}">
        <i class="ti ${t[1]}"></i><i class="ti ${t[1]} bg"></i>
        <span class="${p.done?'earned':''}" style="position:absolute;top:9px;right:10px;${p.done?'':'display:inline-flex;align-items:center;gap:5px;background:rgba(255,255,255,.92);border-radius:999px;padding:3px 9px;font-size:11.5px;font-weight:700;color:var(--soon)'}">
          <i class="ti ${p.done?'ti-check':'ti-dots'}" style="font-size:12px;color:inherit;opacity:1"></i>${p.done?'Set':(p.soft?'Optional':'Needed')}
        </span>
      </div>
      <div class="tile-body">
        <div class="tile-title">${esc(p.label)}</div>
        <div class="tile-sub">${esc(p.detail)}</div>
      </div></div>`;
  });

  if(blocking.length){
    h += `<div class="card" style="padding:15px 18px;margin-top:16px;background:#F7EEDC;border-color:#E4CFA3">
      <div style="font-weight:700;font-size:14px;color:#7A5B1E;margin-bottom:5px">What auto-draft cannot do yet</div>
      <div style="font-size:14px;line-height:1.7;color:#7A5B1E">${blocking.map(b=>'&bull; '+esc(b.why)).join('<br>')}</div></div>`;
  }

  v.innerHTML = h;
}


/* ---------- Availability, asked by day instead of by person ----------
   No POS holds availability -- a POS records what happened, not what someone can do --
   and 7shifts has no availability export either, so this has to be entered by hand.
   That makes the shape of the asking the whole job. Per person it is 14 people x 7 days
   = 98 decisions across 14 forms. Per day it is 7 screens: everyone starts available,
   and you tap the few who cannot work. Most people can work most days, so the taps are
   few. Worked history is deliberately NOT used to prefill: someone free every Sunday who
   has never been scheduled on one would be marked unavailable, and a confident wrong
   answer is worse than an empty one. */
window.WDAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
window._timeOpts=function(sel){
  /* Restaurant hours land on quarter hours, and a native time field makes 2:15 needlessly
     fiddly, so offer the quarter hours directly. */
  var out='';
  for(var m=4*60; m<=23*60+45; m+=15){
    var hh=Math.floor(m/60), mm=m%60;
    var v=(hh<10?'0':'')+hh+':'+(mm<10?'0':'')+mm;
    var lbl=((hh%12)||12)+':'+(mm<10?'0':'')+mm+(hh<12?'a':'p');
    out+='<option value="'+v+'"'+(v===sel?' selected':'')+'>'+lbl+'</option>';
  }
  return out;
};
window._asLoad=async function(){
  const people=rosterNames().filter(n=>!isArchived(n)&&posOf(n)!=='Owner').sort();
  if(!people.length) return false;
  const r=await sb.from('availability').select('*');
  window._avail={}; (r.data||[]).forEach(row=>{ (window._avail[row.person_name]=window._avail[row.person_name]||{})[row.weekday]=row; });
  window._asPeople=people;
  return true;
};
/* Team availability is rendered straight onto the Availability tab now. It used to be a
   read-only grid there with a button that opened a second, different-looking grid on top
   of it -- the same seven days twice, and only one of them could be typed into. */
window.renderAvailInline=async function(el){
  if(!await _asLoad()){ el.innerHTML='<div class="card" style="padding:20px;text-align:center"><div class="faint">No team yet.</div></div>'; return; }
  el.innerHTML='<div id="asCard"></div>';
  _asRender();
};
/* The modal version is gone. Availability had a grid on the Availability tab and a second
   grid in a pop-up, and keeping both meant every change here had to be made twice. */
window._asFinish=async function(){
  /* Somebody available all week needs no records at all -- a blank square already means
     that. Counting records therefore punished the easy cases: a person with nothing to
     declare looked unfinished until you clicked something at them, which is busywork.
     So record the review itself, along with who was on the team when it happened. A
     blank stays a blank; the pass is what gets marked done. New hires afterwards are
     detected by name and asked for, rather than resetting the whole thing. */
  const people=(window._asPeople||[]).slice().sort();
  await window._replaceKind('avreview', {kind:'avreview', title:'avreview', on_date:null,
    detail: JSON.stringify({at:new Date().toISOString(), people:people}), created_by:state.user.id});
  const b=document.getElementById('asDoneMsg'); if(b){ b.textContent='Marked as reviewed ✓'; }
};
window._asState=function(n,wd){
  const row=((window._avail||{})[n]||{})[wd];
  if(!row) return {k:'all'};
  if(row.can_work===false) return {k:'off'};
  const w=parseWin(row.note||'');
  return w? {k:'part', from:w[0], to:w[1]} : {k:'all'};
};
window._asRender=function(){
  /* A grid, not a wizard. Walking one day at a time meant somebody who only works
     weekends had to be switched off on five separate screens, and by the fourth you
     could no longer see which day you were on. Everyone down the side, days across the
     top, the whole week visible at once -- and a row of one-click patterns for the
     shapes that actually recur: weekends only, weekdays only, off all week. */
  const c=document.getElementById('asCard'); if(!c) return;
  const people=window._asPeople;
  const SHORT=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const cell=function(n,wd){
    const st=_asState(n,wd);
    const tone = st.k==='off' ? {bg:'#F7E1DA',fg:'#A8401C',t:'Off'}
              : st.k==='part' ? {bg:'#F7EEDC',fg:'#7A5B1E',t:((+st.from.slice(0,2)%12)||12)+(st.from.slice(3)==='00'?'':':'+st.from.slice(3))+'–'+((+st.to.slice(0,2)%12)||12)+(st.to.slice(3)==='00'?'':':'+st.to.slice(3))}
              : {bg:'#E1EFE7',fg:'#2C6E4B',t:'All day'};
    return '<td style="padding:3px"><button onclick="_asOpen('+JSON.stringify(n).replace(/"/g,'&quot;')+','+wd+',event)" style="width:100%;border:none;border-radius:8px;padding:8px 4px;font-size:12.5px;font-weight:700;cursor:pointer;background:'+tone.bg+';color:'+tone.fg+'">'+esc(tone.t)+'</button></td>';
  };
  let h='<div class="muted" style="font-size:14px;margin:-4px 0 2px">Everyone can work all day unless you say otherwise. Tap any square to change it.</div>';
  h+='<div style="overflow-x:auto;margin-top:14px"><table style="width:100%;border-collapse:collapse;min-width:640px">'
    +'<thead><tr><th style="text-align:left;padding:6px 8px;font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);position:sticky;left:0;background:var(--card,#fff)">Person</th>'
    + SHORT.map(d=>'<th style="padding:6px 4px;font-size:12.5px;font-weight:620;letter-spacing:.01em;text-transform:none;color:var(--muted)">'+d+'</th>').join('')
    +'<th style="padding:6px 8px;font-size:12.5px;font-weight:620;letter-spacing:.01em;text-transform:none;color:var(--muted);white-space:nowrap">Quick set</th></tr></thead><tbody>';
  people.forEach(function(n){
    const nm=JSON.stringify(n).replace(/"/g,'&quot;');
    h+='<tr style="border-top:1px solid var(--line,#eef2f3)">'
      +'<td style="padding:6px 8px;font-size:14px;font-weight:600;white-space:nowrap;position:sticky;left:0;background:var(--card,#fff)">'+esc(dispName(n))+'</td>'
      + [0,1,2,3,4,5,6].map(function(wd){ return cell(n,wd); }).join('')
      +'<td style="padding:3px 6px;white-space:nowrap">'
        +'<button onclick="_asPreset('+nm+',\'weekends\')" title="Weekends only" style="border:1px solid var(--line2,#d5dde0);background:transparent;color:inherit;border-radius:8px;padding:5px 7px;font-size:12.5px;cursor:pointer;margin-right:3px">Wknd</button>'
        +'<button onclick="_asPreset('+nm+',\'weekdays\')" title="Weekdays only" style="border:1px solid var(--line2,#d5dde0);background:transparent;color:inherit;border-radius:8px;padding:5px 7px;font-size:12.5px;cursor:pointer;margin-right:3px">Wkdy</button>'
        +'<button onclick="_asPreset('+nm+',\'all\')" title="Available every day" style="border:1px solid var(--line2,#d5dde0);background:transparent;color:inherit;border-radius:8px;padding:5px 7px;font-size:12.5px;cursor:pointer">All</button>'
      +'</td></tr>';
  });
  h+='</tbody></table></div>';
  /* Finishing records that the review happened. A blank square legitimately means
     "available all day", so there is nothing to fill in for most people. */
  h+='<div style="display:flex;gap:9px;margin-top:16px;align-items:center;flex-wrap:wrap">'
    +'<button onclick="_asFinish()" style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer">Mark as reviewed</button>'
    +'<span class="muted" style="font-size:12.5px" id="asDoneMsg">Saves as you go.</span></div>';

  c.innerHTML=h;
};
window._asOpen=function(name,wd,ev){
  if(ev) ev.stopPropagation();
  const old=document.getElementById('asPop'); if(old) old.remove();
  const st=_asState(name,wd);
  const nm=JSON.stringify(name).replace(/"/g,'&quot;');
  const pop=document.createElement('div'); pop.id='asPop';
  pop.style.cssText='position:fixed;z-index:10070;background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line2,#d5dde0);border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.22);padding:12px 13px;min-width:230px';
  pop.innerHTML='<div style="font-weight:700;font-size:14px;margin-bottom:8px">'+esc(dispName(name))+' &middot; '+['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][wd]+'</div>'
    +'<div style="display:flex;gap:6px;flex-wrap:wrap">'
    +'<button onclick="_asSet('+nm+','+wd+',\'all\')" style="border:none;border-radius:8px;padding:7px 11px;font-size:12.5px;font-weight:600;cursor:pointer;background:'+(st.k==='all'?'#2C6E4B':'rgba(0,0,0,.06)')+';color:'+(st.k==='all'?'#fff':'inherit')+'">All day</button>'
    +'<button onclick="_asSet('+nm+','+wd+',\'part\')" style="border:none;border-radius:8px;padding:7px 11px;font-size:12.5px;font-weight:600;cursor:pointer;background:'+(st.k==='part'?'#7A5B1E':'rgba(0,0,0,.06)')+';color:'+(st.k==='part'?'#fff':'inherit')+'">Some hours</button>'
    +'<button onclick="_asSet('+nm+','+wd+',\'off\')" style="border:none;border-radius:8px;padding:7px 11px;font-size:12.5px;font-weight:600;cursor:pointer;background:'+(st.k==='off'?'#A8401C':'rgba(0,0,0,.06)')+';color:'+(st.k==='off'?'#fff':'inherit')+'">Can\'t work</button></div>'
    + (st.k==='part' ? '<div style="display:flex;gap:5px;align-items:center;margin-top:9px;flex-wrap:wrap"><span class="muted" style="font-size:12.5px">from</span>'
        +'<select onchange="_asWin('+nm+','+wd+',this.value,null)" style="padding:6px 7px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:12.5px;background:var(--card,#fff);color:inherit">'+_timeOpts(st.from)+'</select>'
        +'<span class="muted" style="font-size:12.5px">to</span>'
        +'<select onchange="_asWin('+nm+','+wd+',null,this.value)" style="padding:6px 7px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:12.5px;background:var(--card,#fff);color:inherit">'+_timeOpts(st.to)+'</select>'
        +'<button onclick="_asSpread('+nm+','+wd+')" style="border:none;background:transparent;font-size:12.5px;font-weight:600;cursor:pointer;color:#2F7F91;padding:0;margin-top:4px;width:100%;text-align:left">Use these hours every day they work</button></div>' : '')
    +'<button onclick="var p=document.getElementById(\'asPop\');if(p)p.remove()" style="margin-top:10px;border:none;background:transparent;font-size:12.5px;cursor:pointer;color:var(--muted,#6b8087);padding:0">Close</button>';
  document.body.appendChild(pop);
  /* Anchor once and remember it. Every change re-renders the grid and reopens this
     panel, and reopening without the original event used to fall back to a default
     corner -- so the popover hopped across the screen on each tap. */
  try{
    if(ev && ev.currentTarget){
      const r=ev.currentTarget.getBoundingClientRect();
      window._asPopAt={ left: Math.min(window.innerWidth-250, Math.max(8, r.left)),
                        top:  Math.min(window.innerHeight-230, r.bottom+6) };
    }
    const a=window._asPopAt||{left:40, top:120};
    pop.style.left=a.left+'px'; pop.style.top=a.top+'px';
  }catch(e){ pop.style.left='40px'; pop.style.top='120px'; }
  setTimeout(function(){ document.addEventListener('click', function h(e){ const p=document.getElementById('asPop'); if(p&&!p.contains(e.target)){ p.remove(); window._asPopAt=null; document.removeEventListener('click',h); } }); }, 0);
};
window._asSet=async function(name,wd,kind){
  if(kind==='off') await _avUpsert(name,wd,{can_work:false,note:null});
  else if(kind==='all') await _avUpsert(name,wd,{can_work:true,note:null});
  else {
    const row=((window._avail||{})[name]||{})[wd];
    const w=parseWin((row&&row.note)||'') || ['09:00','17:00'];
    await _avUpsert(name,wd,{can_work:true,note:w[0]+'-'+w[1]});
  }
  _asRender(); _asOpen(name,wd,null);
};
window._asWin=async function(name,wd,from,to){
  const row=((window._avail||{})[name]||{})[wd];
  const cur=parseWin((row&&row.note)||'') || ['09:00','17:00'];
  const f=from||cur[0], t=to||cur[1];
  if(f&&t&&t<=f){ alert('The end time needs to be after the start time.'); return; }
  await _avUpsert(name,wd,{can_work:true,note:f+'-'+t});
  _asRender(); _asOpen(name,wd,null);
};
window._asPreset=async function(name,kind){
  /* The shapes that actually recur. Elleen works weekends only -- one click, not five
     screens. */
  const off=kind==='weekends'? [0,1,2,3,4] : kind==='weekdays'? [5,6] : [];
  for(let d=0; d<7; d++){
    if(off.indexOf(d)>=0) await _avUpsert(name,d,{can_work:false,note:null});
    else await _avUpsert(name,d,{can_work:true,note:null});
  }
  _asRender();
};
window._asSpread=async function(name,wd){
  const row=((window._avail||{})[name]||{})[wd];
  const w=parseWin((row&&row.note)||'');
  if(!w) return;
  for(let d=0; d<7; d++){
    if(d===wd) continue;
    const r2=((window._avail||{})[name]||{})[d];
    if(r2 && r2.can_work===false) continue;   // never undo a day off
    await _avUpsert(name,d,{can_work:true,note:w[0]+'-'+w[1]});
  }
  _asRender();
};



/* ---------- Telling people things ----------
   Real reviews of competing tools complain overwhelmingly about this: the schedule got
   built fine, the message about it never arrived. This app had no notification of any
   kind -- no push, no email, nothing -- so publishing a week told nobody.
   Events are recorded as day_items rows (kind 'notif'), which inherits the tenant
   isolation already in place and needs no schema change. Push and email become delivery
   channels reading these same records later; the record is the thing that matters. */
/* ---------- Practice mode ----------
   Jason needs to publish weeks, approve time off and move shifts around while he learns
   the thing, without seventeen people being told about every rehearsal. This is the one
   gate every outgoing message passes through, so switching it off here switches it off
   everywhere -- published schedules, time-off answers, availability approvals, training
   assignments. Nothing is lost; nothing is sent.
   A banner sits across the top of the app the whole time it is on, because a quiet
   setting that is quietly forgotten is how a team stops being told anything. */
function isQuiet(){ return !!(state.perms && state.perms._quiet); }
window.toggleQuiet=async function(){
  const perms=Object.assign({}, state.perms||{});
  perms._quiet = !perms._quiet;
  const r=await window._replaceKind('perms',{kind:'perms',title:'perms',on_date:null,detail:JSON.stringify(perms),created_by:state.user.id});
  if(!r.ok){ alert('That did not save. '+window._replaceMsg(r)); return; }
  state.perms=perms;
  renderApp();
};
window.notify=async function(opts){
  if(isQuiet()) return;
  try{
    const row={
      kind:'notif',
      title: String(opts.title||'').slice(0,180),
      on_date: isoDate(new Date()),
      detail: JSON.stringify({
        body: String(opts.body||'').slice(0,400),
        act: opts.act||'',
        who: Array.isArray(opts.who)? opts.who : (opts.who? [opts.who] : null),  // null = everyone
        urgent: !!opts.urgent,
        from: (state.profile&&state.profile.name)||'',
        at: new Date().toISOString()
      }),
      created_by: state.user && state.user.id
    };
    await sb.from('day_items').insert(row);
  }catch(e){}
};
window.loadNotifs=async function(){
  const me=(myRosterName&&myRosterName())||((state.profile&&state.profile.name)||'');
  const since=isoDate(new Date(Date.now()-14*864e5));
  const r=await sb.from('day_items').select('id,title,detail,on_date').eq('kind','notif').gte('on_date',since).order('id',{ascending:false}).limit(40);
  let seen={}; try{ seen=JSON.parse(localStorage.getItem('notif_seen')||'{}'); }catch(e){}
  let out=[];
  (r.data||[]).forEach(function(x){
    let d={}; try{ d=JSON.parse(x.detail||'{}'); }catch(e){}
    if(d.who && d.who.length && d.who.indexOf(me)<0) return;   // addressed to specific people
    out.push({id:x.id, title:x.title, body:d.body||'', act:d.act||'', at:d.at||x.on_date, urgent:!!d.urgent, unread:!seen[x.id]});
  });
  /* Quiet hours: held, never dropped. While you are inside your own window, anything that
     arrived during it waits; the moment the window ends it is all there. Something a leader
     marked urgent goes through -- a held "please confirm you read this" defeats the point
     of asking. */
  try{
    if(!window._profiles && typeof loadProfiles==='function'){ await loadProfiles(); }
    const q=(typeof myQuiet==='function')?myQuiet(me):{on:false};
    if(typeof _inQuietNow==='function' && _inQuietNow(q)){
      const since=_quietSince(q);
      out=out.filter(function(n){ return n.urgent || !since || new Date(n.at||0) < since; });
    }
  }catch(e){}
  window._notifs=out; return out;
};
window.markNotifsSeen=function(){
  try{
    let seen={}; try{ seen=JSON.parse(localStorage.getItem('notif_seen')||'{}'); }catch(e){}
    (window._notifs||[]).forEach(function(n){ seen[n.id]=1; });
    localStorage.setItem('notif_seen', JSON.stringify(seen));
  }catch(e){}
};


/* ---------- Cleaning up stations ----------
   The roster import turned every 7shifts "Role" into a station, which was wrong: that
   list mixes real stations (Roller, Cashier), broad categories (BOH, FOH) and ranks
   (Manager, Supervisor/Leader, OJR am/PM). Categories are not stations -- "who can work
   BOH" is unanswerable when BOH contains Baker, Roller and dishes -- and ranks belong on
   the roster, not the skills matrix. And some are plain duplicates: Coffee is Barista.
   So: rename, merge or drop stations, and carry everyone's skills across as you go.
   Merging is the important one -- deleting Coffee would lose who can run the bar. */
window.openStationClean=async function(){
  await Promise.all([loadProfiles(), loadPositions(), loadArchived()]);
  const people=rosterNames().filter(n=>!isArchived(n));
  const list=(state.settings&&Array.isArray(state.settings.stations))?state.settings.stations.slice():[];
  const seen={}; people.forEach(n=>{ (((window._profiles||{})[n]||{}).roles||[]).forEach(st=>{ if(st&&list.indexOf(st)<0) list.push(st); }); });
  window._scList=list.map(function(st){
    const n=people.filter(p=>((((window._profiles||{})[p]||{}).roles)||[]).indexOf(st)>=0).length;
    return {name:st, orig:st, count:n, drop:false, mergeTo:''};
  });
  let w=document.getElementById('scModal'); if(w) w.remove();
  w=document.createElement('div'); w.id='scModal';
  w.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:18px';
  w.innerHTML='<div id="scCard" style="background:var(--card,#fff);color:var(--ink,#111);border-radius:12px;max-width:640px;width:100%;max-height:88vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)"></div>';
  document.body.appendChild(w); _scRender();
};
window._scRender=function(){
  const c=document.getElementById('scCard'); if(!c) return;
  const L=window._scList;
  const RANKY=/^(manager|supervisor|leader|supervisor\/leader|gm|owner|ojr|ojr am|ojr pm|trainer|trainee)$/i;
  const BROAD=/^(boh|foh|back of house|front of house|kitchen)$/i;
  let h='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">'
    +'<div><div style="font-weight:800;font-size:18px">Tidy up your stations</div>'
    +'<div class="muted" style="font-size:14px;margin-top:4px;line-height:1.55">Rename anything to what your team actually calls it. Merge duplicates so nobody loses a skill. Drop the ones that are ranks or catch-alls rather than a job someone stands at.</div></div>'
    +'<button onclick="var m=document.getElementById(\'scModal\');if(m)m.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>';
  h+='<div style="display:flex;flex-direction:column;gap:8px;margin-top:16px">';
  L.forEach(function(r,i){
    const flag = RANKY.test(r.orig) ? 'This is a rank, not a station' : (BROAD.test(r.orig) ? 'This is a catch-all, not a station' : '');
    h+='<div style="border:1px solid '+(r.drop?'#E4B8A8':'var(--line2,#d5dde0)')+';background:'+(r.drop?'#F9EDE8':'transparent')+';border-radius:12px;padding:11px 13px">'
      +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">'
      +'<input value="'+esc(r.name)+'" oninput="_scName('+i+',this.value)" '+(r.drop?'disabled':'')+' style="flex:1;min-width:150px;padding:8px 11px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:transparent;color:inherit">'
      +'<span class="muted" style="font-size:12.5px;white-space:nowrap">'+r.count+' '+(r.count===1?'person':'people')+'</span>'
      +'<select onchange="_scMerge('+i+',this.value)" style="padding:8px 9px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:12.5px;background:transparent;color:inherit">'
        +'<option value="">Keep separate</option>'
        + L.map(function(o,j){ return j===i||o.drop? '' : '<option value="'+esc(o.name)+'"'+(r.mergeTo===o.name?' selected':'')+'>Merge into '+esc(o.name)+'</option>'; }).join('')
      +'</select>'
      +'<button onclick="_scDrop('+i+')" style="border:none;background:transparent;font-size:12.5px;font-weight:600;cursor:pointer;color:'+(r.drop?'#2C6E4B':'#A8401C')+'">'+(r.drop?'Keep':'Drop')+'</button>'
      +'</div>'
      + (flag && !r.drop ? '<div style="font-size:12.5px;margin-top:6px;color:#7A5B1E">'+esc(flag)+'</div>' : '')
      + (r.mergeTo ? '<div style="font-size:12.5px;margin-top:6px;color:#2F7F91">Everyone here keeps the skill as <b>'+esc(r.mergeTo)+'</b>.</div>' : '')
      + (!r.drop && !r.mergeTo ? (r.splitTo!=null
          ? '<div style="display:flex;gap:7px;align-items:center;margin-top:8px;flex-wrap:wrap"><span class="muted" style="font-size:12.5px">and also</span>'
            +'<input value="'+esc(r.splitTo)+'" oninput="_scSplitName('+i+',this.value)" placeholder="second station" style="flex:1;min-width:130px;padding:7px 10px;border:1px solid var(--line2,#d5dde0);border-radius:8px;font-size:14px;background:transparent;color:inherit">'
            +'<button onclick="_scSplit('+i+')" style="border:none;background:transparent;font-size:12.5px;font-weight:600;cursor:pointer;color:#A8401C">Cancel split</button>'
            +'<div style="width:100%;font-size:12.5px;color:#2F7F91">Both stations are created, and everyone who had this one gets both. Prune the ones who should only do one.</div></div>'
          : '<button onclick="_scSplit('+i+')" style="border:none;background:transparent;font-size:12.5px;font-weight:600;cursor:pointer;color:#2F7F91;margin-top:6px;padding:0">Split into two</button>') : '')
      +'</div>';
  });
  h+='</div>';
  h+='<button onclick="_scAdd()" style="margin-top:10px;background:transparent;border:1px dashed var(--line2,#d5dde0);border-radius:8px;padding:9px 14px;font-size:14px;cursor:pointer;color:inherit">+ Add a station</button>';
  h+='<div style="display:flex;gap:9px;margin-top:18px;align-items:center;flex-wrap:wrap">'
    +'<button onclick="_scSave()" id="scGo" style="background:var(--brand,#4a9cad);color:#fff;border:none;border-radius:8px;padding:11px 20px;font-weight:700;cursor:pointer">Save stations</button>'
    +'<button onclick="var m=document.getElementById(\'scModal\');if(m)m.remove()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:11px 16px;cursor:pointer;color:inherit">Cancel</button>'
    +'<span id="scMsg" class="muted" style="font-size:12.5px"></span></div>';
  c.innerHTML=h;
};
window._scName=function(i,v){ window._scList[i].name=v; };
window._scMerge=function(i,v){ window._scList[i].mergeTo=v; if(v) window._scList[i].drop=false; _scRender(); };
window._scDrop=function(i){ const r=window._scList[i]; r.drop=!r.drop; if(r.drop) r.mergeTo=''; _scRender(); };
window._scSplit=function(i){ const r=window._scList[i]; r.splitTo = (r.splitTo==null? '' : null); _scRender(); };
window._scSplitName=function(i,v){ window._scList[i].splitTo=v; };
window._scAdd=function(){ window._scList.push({name:'', orig:'__new__'+window._scList.length, count:0, drop:false, mergeTo:'', splitTo:null}); _scRender(); };
window._scSave=async function(){
  const L=window._scList, msg=document.getElementById('scMsg'), go=document.getElementById('scGo');
  if(go){ go.disabled=true; go.textContent='Saving…'; }
  // what each old station becomes: itself renamed, something else, or nothing
  /* A station can become nothing (dropped), something else (merged), itself renamed,
     or two stations. Line/Expo is really two jobs with different skills, so splitting
     gives both to everyone who had the original -- the owner then prunes whoever only
     does one. That is far less work than reassigning the station from scratch. */
  const map={};
  L.forEach(function(r){
    const nm=String(r.name||'').trim();
    if(r.drop || (!nm && String(r.orig).indexOf('__new__')===0)) { map[r.orig]=null; return; }
    if(r.mergeTo){ map[r.orig]=[r.mergeTo]; return; }
    const out=[nm||r.orig];
    const sp=String(r.splitTo==null?'':r.splitTo).trim();
    if(sp && out.indexOf(sp)<0) out.push(sp);
    map[r.orig]=out;
  });
  const finalList=[];
  L.forEach(function(r){ const to=map[r.orig]; if(!to) return; to.forEach(function(x){ if(x && finalList.indexOf(x)<0) finalList.push(x); }); });
  const rk=await window._replaceKind('stations', finalList.length? {kind:'stations',title:'stations',on_date:null,detail:JSON.stringify(finalList),created_by:state.user.id} : []);
  if(!rk.ok){ if(msg){ msg.style.color='#B32D2D'; msg.textContent=window._replaceMsg(rk); } if(go){ go.disabled=false; go.textContent='Try again'; } return; }
  state.settings.stations=finalList;
  // carry everyone's skills across, so a rename or merge never silently loses one
  let moved=0;
  const people=rosterNames().filter(n=>!isArchived(n));
  for(const n of people){
    const d=(window._profiles||{})[n]; if(!d||!Array.isArray(d.roles)||!d.roles.length) continue;
    const next=[];
    d.roles.forEach(function(st){
      const to=Object.prototype.hasOwnProperty.call(map,st)? map[st] : [st];
      if(!to) return;
      to.forEach(function(x){ if(x && next.indexOf(x)<0) next.push(x); });
    });
    if(next.join('|')!==d.roles.join('|')){ d.roles=next; try{ _saveProfileNow(n); moved++; }catch(e){} }
  }
  const m=document.getElementById('scModal'); if(m) m.remove();
  alert('Stations saved.\n\n'+finalList.length+' station'+(finalList.length===1?'':'s')+' kept'+(moved?', and '+moved+' '+(moved===1?'person\'s skills were':'people\'s skills were')+' carried across.':'.'));
  try{ vBrain(document.getElementById('view')); }catch(e){}
};

async function teamRoster(v){
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const [rpf,rsh]=await Promise.all([ sb.from('profiles').select('id,name,role'), sb.from('shifts').select('person_name') ]);
  await Promise.all([loadPositions(), loadProfiles(), loadArchived()]);
  const set=new Set(); rosterNames().forEach(n=>set.add(n)); (rsh.data||[]).forEach(s=>{ if(s.person_name)set.add(s.person_name); });
  const roster=[...set].filter(n=>n&&!isArchived(n)&&n!=='__OPEN__'&&n!=='__open__');
  const groups={}; roster.forEach(n=>{ (groups[posOf(n)]=groups[posOf(n)]||[]).push(n); });
  const ordered=Object.keys(groups).sort((a,b)=>{const ia=POS_ORDER.indexOf(a),ib=POS_ORDER.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);});
  let h=`<div style="display:flex;justify-content:flex-end;margin-bottom:10px"><button onclick="openRosterImport()" style="background:transparent;border:1px solid var(--line2,#d5dde0);border-radius:8px;padding:8px 14px;font-size:14px;font-weight:600;cursor:pointer;color:inherit"><i class="ti ti-upload"></i> Import from another scheduler</button></div><div class="faint" style="font-size:12.5px;margin-bottom:12px">Tap anyone to open their profile — position, birthday, hire date, contact, emergency contact and pay. Positions here flow to the schedule automatically.</div>`;
  h+=searchBox('rosterSearch','Search the team by name, position or station\u2026','rosterList')+`<div id="rosterList">`+searchEmpty('rosterList');
  if(!roster.length) h+=`<div class="card" style="padding:24px;text-align:center"><div class="faint">No team yet. Add people in Onboarding.</div></div>`;
  ordered.forEach(pos=>{ const c=POS_COL[pos]||'#94A3B8'; h+=`<div data-sgroup><div class="band" style="background:${c}14;color:${c};border-left:4px solid ${c};margin:14px 0 0">${esc(pos)} <span style="opacity:.7;font-weight:500">· ${groups[pos].length}</span></div><div class="card" style="margin-top:0">`+groups[pos].slice().sort().map(n=>{ const p=profileOf(n); const inits=(n||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase(); const sub=p.mobile?esc(p.mobile):'Tap to view profile'; return `<div data-srow class="row" style="padding:11px 15px;border-bottom:1px solid var(--line);cursor:pointer" onclick='openProfile(${_jq(n)})'><span class="av">${esc(inits)}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px">${esc(n)}</div><div class="faint" style="font-size:12.5px">${sub}</div></div><i class="ti ti-chevron-right" style="color:var(--faint)"></i></div>`; }).join('')+`</div></div>`; });
  h+=`</div>`;
  v.innerHTML=h;
}
async function teamFormer(v){
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  await loadPositions();
  const r=await sb.from('day_items').select('*').eq('kind','archived');
  const archRows=(r.data||[]).map(x=>{ let d={}; try{d=JSON.parse(x.detail||'{}');}catch(e){} return {id:x.id,name:x.title,d}; }).sort((a,b)=>a.name.localeCompare(b.name));
  window._archMap={}; archRows.forEach(a=>window._archMap[a.id]=a); window._archived=new Set(archRows.map(a=>a.name));
  let h=`<div class="faint" style="font-size:12.5px;margin-bottom:11px">People who've left. History kept for your records. Open a card for why they left and rehire eligibility.</div>`;
  if(!archRows.length){ h+=`<div class="card" style="padding:26px;text-align:center"><div class="faint">No former team members.</div></div>`; v.innerHTML=h; return; }
  h+=`<input id="fsearch" placeholder="Search former team by name…" oninput="var q=this.value.toLowerCase();var n=0;document.querySelectorAll('#formerlist>[data-fn]').forEach(function(el){var m=el.getAttribute('data-fn').indexOf(q)>=0;el.style.display=m?'':'none';if(m)n++;});var c=document.getElementById('fcount');if(c)c.textContent=q?(n+' of ${archRows.length}'):('${archRows.length} former');" style="width:100%;padding:11px 13px;border:1px solid var(--line2);border-radius:8px;font-size:14px;background:var(--card);color:var(--ink);font-family:inherit"/><div class="faint" id="fcount" style="font-size:12.5px;margin:8px 0 12px">${archRows.length} former</div>`;
  const rehireMeta={Eligible:['Eligible for rehire','#1B7B3F','#E7F5EC'],Conditional:['Conditional','#B7791F','#FBF0DA'],No:['Do not rehire','#A32D2D','#FCEBEB']};
  h+=`<div id="formerlist">`+archRows.map(a=>{ const rm=rehireMeta[a.d.rehire]||['Rehire — not set','#64748B','#EEF1F4']; const inits=(a.name||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase(); const sub=[esc(posOf(a.name))]; if(a.d.date)sub.push('left '+esc(a.d.date)); if(a.d.reason)sub.push(esc(a.d.reason)); if(a.d.mobile)sub.push(esc(a.d.mobile)); const fn=esc((a.name+' '+(a.d.reason||'')).toLowerCase()); return `<div class="card" data-fn="${fn}" style="padding:14px 16px;margin-bottom:10px"><div class="row" style="gap:10px"><span class="av">${esc(inits)}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px">${esc(a.name)}</div><div class="faint" style="font-size:12.5px">${sub.join(' · ')}</div></div><span class="pill" style="background:${rm[2]};color:${rm[1]};font-size:12.5px;font-weight:700;white-space:nowrap">${rm[0]}</span></div>${a.d.notes?`<div style="margin-top:9px;font-size:14px;line-height:1.55;color:#444;background:var(--brand-soft);border-radius:8px;padding:9px 11px;white-space:pre-wrap">${esc(a.d.notes)}</div>`:''}<div class="row" style="gap:8px;margin-top:11px"><button class="btn" style="width:auto;padding:6px 11px" onclick='openArchive(${_jq(a.name)},${a.id})'>Edit</button><button class="btn pri" style="width:auto;padding:6px 11px" onclick='restorePerson(${_jq(a.name)})'>Restore &amp; rehire</button></div></div>`; }).join('')+`</div>`;
  v.innerHTML=h;
}
const ONBOARD_STEPS=['I-9 employment eligibility verified','E-Verify submitted','W-4 tax form signed','State tax form signed','Direct deposit set up','Employee handbook acknowledged','Food handler card on file','Allergen & safety briefing','Uniform & name tag issued','POS login created','Building tour & emergency exits','Shadow a full shift','Join the academy (sign in with the code)','Start the first training track'];
async function vOnboarding(v){
  if(!canSee(state.page)){ go('home'); return; }
  setTitle('New Hires','Bring a new hire up to speed — checklist, training, and their review milestones');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const [rh,rs,rv,rd]=await Promise.all([
    sb.from('hires').select('*').order('start_date',{ascending:false}),
    sb.from('onboarding_steps').select('*').order('position'),
    sb.from('day_items').select('*').eq('kind','review'),
    sb.from('day_items').select('*').eq('kind','hiredoc')
  ]);
  await loadPositions();
  const byHire={}; (rs.data||[]).forEach(s=>{ (byHire[s.hire_id]=byHire[s.hire_id]||[]).push(s); });
  const revByHire={}; (rv.data||[]).forEach(x=>{ let d={}; try{ d=typeof x.detail==='string'?JSON.parse(x.detail||'{}'):(x.detail||{}); }catch(e){} d._id=x.id; if(d.hireId!=null)(revByHire[d.hireId]=revByHire[d.hireId]||[]).push(d); });
  /* Paperwork lives beside the hire rather than in somebody's email: the signed
     handbook, the food handler card, the offer letter. Kept as its own rows so no
     table had to change, and so a document outlives the checklist it came with. */
  const docsByHire={}; (rd.data||[]).forEach(x=>{ let d={}; try{ d=JSON.parse(x.detail||'{}'); }catch(e){} (docsByHire[x.title]=docsByHire[x.title]||[]).push({id:x.id,url:d.url||'',name:d.name||'Document',at:d.at||''}); });
  window._revByHire=revByHire; window._hires=rh.data||[];
  const todayIso=isoDate(new Date());
  const dueList=[]; (rh.data||[]).forEach(hh=>{ if(!hh.start_date)return; reviewMilestones(hh.start_date).forEach(m=>{ const due=isoDate(new Date(_d(hh.start_date).getTime()+m.d*864e5)); if(!(revByHire[hh.id]||[]).some(r=>r.milestone===m.k) && due<=todayIso){ dueList.push({hh,m,due}); } }); });
  let h='';
  if(dueList.length){ h+=`<div class="card" style="padding:15px 17px;margin-bottom:18px;background:var(--brand-soft);border-color:var(--brand-line)"><div style="font-weight:600;color:var(--ink);font-size:15.5px;text-transform:none;letter-spacing:-.012em;margin-bottom:9px"><i class="ti ti-bell"></i> Reviews due now</div>`+dueList.slice(0,10).map(x=>`<div class="row" style="padding:6px 0;border-top:1px solid var(--line);align-items:center;gap:8px"><div style="flex:1;font-size:14px"><b>${esc(x.hh.name)}</b> — ${esc(x.m.l)} <span class="faint" style="font-size:12.5px">· due ${_d(x.due).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</span></div><button class="btn pri" style="width:auto;padding:5px 12px" onclick="openReviewMenu(${x.hh.id},'${x.m.k}')">Start</button></div>`).join('')+`</div>`; }
  h+=`<div class="card" style="padding:16px;margin-bottom:18px"><div style="font-weight:700;margin-bottom:4px">Add a new hire</div><div class="faint" style="font-size:12.5px;margin-bottom:11px">Name + position puts them on the schedule, starts their checklist, and schedules their review milestones. Their full profile lives in <b style="color:var(--brand);cursor:pointer" onclick="state.ctx.ttab='roster';go('team')">Team</b>.</div><div class="row" style="gap:8px;flex-wrap:wrap"><input id="hname" placeholder="Full name" style="flex:1;min-width:150px"/><select id="hpos" style="">${POS_PICK.filter(o=>myRank()>=5||(o!=='Owner'&&o!=='GM'&&o!=='General Manager')).map(o=>`<option value="${o}"${o==='Team Member'?' selected':''}>${o}</option>`).join('')}</select><input id="hdate" type="date" value="${isoDate(new Date())}" style=""/><button class="btn pri" style="width:auto" onclick="addHire()">Add hire</button></div><div class="faint" style="font-size:12.5px;margin-top:9px">Share your join code so they sign in and start training. Employment paperwork (I-9, W-4) is handled by your onboarding provider.</div></div>`;
  h+=`<div class="sec">In their track</div>`;
  if(!(rh.data||[]).length) h+=`<div class="card" style="padding:26px;text-align:center"><div class="faint">No one in their track right now. Add a hire above to start a checklist and review schedule.</div></div>`;
  h+=(rh.data||[]).map(hh=>{ const st=byHire[hh.id]||[]; const done=st.filter(s=>s.done).length; const pct=st.length?Math.round(done/st.length*100):0; const pos=posOf(hh.name); const c=POS_COL[pos]||'#94A3B8'; const revs=revByHire[hh.id]||[];
    const tl = hh.start_date ? (`<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:11px"><div class="faint" style="font-size:15.5px;font-weight:600;text-transform:none;letter-spacing:-.012em;margin-bottom:8px">Review milestones</div><div class="row" style="gap:6px;flex-wrap:wrap">`+reviewMilestones(hh.start_date).map(m=>{ const due=new Date(_d(hh.start_date).getTime()+m.d*864e5); const dueIso=isoDate(due); const rc=revs.filter(r=>r.milestone===m.k); const has=rc.length>0; const isDue=!has&&dueIso<=todayIso; return `<button onclick="openReviewMenu(${hh.id},'${m.k}')" style="border:1px solid ${has?'var(--green)':(isDue?'var(--brand)':'var(--line2)')};background:${has?'rgba(27,123,63,.10)':(isDue?'var(--brand-soft)':'var(--bg)')};color:${has?'var(--green)':(isDue?'var(--brand)':'var(--muted)')};border-radius:8px;padding:5px 10px;font-size:12.5px;font-weight:600;cursor:pointer;text-align:left">${has?'✓ ':(isDue?'● ':'')}${esc(m.l)}<div style="font-weight:400;font-size:11.5px;opacity:.85">${has?rc.length+' submitted':due.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</div></button>`; }).join('')+`</div></div>`) : `<div class="faint" style="font-size:12.5px;margin-top:9px">Add a start date to schedule review milestones.</div>`;
    return `<div class="card" style="padding:15px;margin-bottom:12px"><div class="row"><div style="flex:1;min-width:0"><div style="font-weight:600">${esc(hh.name)} <span class="pill" style="background:${c}14;color:${c};font-size:12.5px;font-weight:600;margin-left:4px">${esc(pos)}</span></div><div class="faint" style="font-size:12.5px">Starts ${hh.start_date||'—'} · ${done} of ${st.length} steps</div></div><div style="width:110px"><div class="bar"><i style="width:${pct}%"></i></div></div><button class="btn" style="width:auto;padding:4px 9px;margin-left:10px" onclick="delHire(${hh.id})">✕</button></div><div style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px">${st.map(s=>`<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:14px;cursor:pointer"><input type="checkbox" ${s.done?'checked':''} onchange="toggleStep(${s.id},this.checked)"/> <span style="${s.done?'text-decoration:line-through;color:#999':''}">${esc(s.label)}</span></label>`).join('')}</div>${tl}${(function(){
      const docs=docsByHire[String(hh.id)]||[];
      return `<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
        <div class="faint" style="font-size:12.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;margin-bottom:7px">Paperwork</div>
        ${docs.length? docs.map(dc=>`<div class="row" style="gap:8px;align-items:center;padding:4px 0">
            <i class="ti ti-file-text" style="color:var(--muted)"></i>
            <a href="${esc(dc.url)}" target="_blank" rel="noopener" download style="flex:1;min-width:0;font-size:14px;color:var(--brand);text-decoration:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(dc.name)}</a>
            <button class="btn" style="width:auto;padding:3px 9px;font-size:12.5px" onclick="delHireDoc(${dc.id})">Remove</button>
          </div>`).join('')
          : `<div class="faint" style="font-size:13px;margin-bottom:6px">Nothing filed yet.</div>`}
        <label style="display:inline-flex;align-items:center;gap:7px;font-size:13.5px;color:var(--ink2);cursor:pointer;border:1px dashed var(--line2);border-radius:9px;padding:6px 11px;margin-top:6px">
          <i class="ti ti-upload"></i><span>Add a document</span>
          <input type="file" accept="image/*,.pdf" onchange="addHireDoc(${hh.id},this)" style="display:none"/>
        </label>
      </div>`;
    })()}</div>`;
  }).join('');
  v.innerHTML=h;
}
window.addHire=async function(){ const name=val('hname'); if(!name)return; if(window._ahBusy) return; window._ahBusy=true; try{ const pos=(document.getElementById('hpos')||{}).value||'Team Member'; if(myRank()<5 && (pos==='Owner'||pos==='GM'||pos==='General Manager')){ alert('Only the owner can add someone at that level.'); return; } const _onRoster=!!(window._posMap&&window._posMap[name]!=null); const ins=await sb.from('hires').insert({name,role:pos,start_date:document.getElementById('hdate').value||null}).select(); if(ins.error){alert(ins.error.message);return;} const hid=ins.data&&ins.data[0]&&ins.data[0].id; if(hid){ const _st=await sb.from('onboarding_steps').insert(ONBOARD_STEPS.map((l,i)=>({hire_id:hid,label:l,position:i}))); if(_st&&_st.error) alert('The hire was added, but their checklist did not save: '+_st.error.message); } if(!_onRoster) await setPos(name,pos); vOnboarding(document.getElementById('view')); } finally { window._ahBusy=false; } };
window.addHireDoc=async function(hireId, el){
  const f=el.files&&el.files[0]; if(!f) return;
  el.disabled=true;
  let url=null; try{ url=await uploadMedia(f); }catch(e){}
  el.disabled=false; el.value='';
  if(!url){ alert('That did not upload. Nothing was filed.'); return; }
  const r=await sb.from('day_items').insert({kind:'hiredoc', title:String(hireId), on_date:null,
    detail:JSON.stringify({url, name:f.name.slice(0,80), at:new Date().toISOString()}), created_by:state.user.id});
  if(r&&r.error){ alert('That did not save. '+r.error.message); return; }
  vOnboarding(document.getElementById('view'));
};
window.delHireDoc=async function(id){
  if(!confirm('Remove this document from the file?')) return;
  await sb.from('day_items').delete().eq('id',id);
  vOnboarding(document.getElementById('view'));
};
window.toggleStep=async function(id,done){ await sb.from('onboarding_steps').update({done}).eq('id',id); };
window.delHire=async function(id){ if(!confirm('Remove this new hire and their whole checklist? This cannot be undone.')) return; await sb.from('onboarding_steps').delete().eq('hire_id',id); await sb.from('hires').delete().eq('id',id); vOnboarding(document.getElementById('view')); };
/* ---------- New-hire review milestones + self/leadership forms ---------- */
const REVIEW_DIMS=['Learning the role','Following our standards','Teamwork & attitude','Reliability & showing up'];
function reviewMilestones(startISO){ const arr=[{k:'w1',d:7,l:'1-week check-in'},{k:'w2',d:14,l:'2-week check-in'},{k:'d30',d:30,l:'30-day review'},{k:'d60',d:60,l:'60-day review'},{k:'d90',d:90,l:'90-day review'}]; if(startISO){ const el=Math.floor((Date.now()-_d(startISO).getTime())/864e5); let dd=270,g=0; while(dd<=el+185 && g++<10){ arr.push({k:'m'+dd,d:dd,l:'Follow-up review'}); dd+=180; } } return arr; }
function _milLabel(k){ const map={w1:'1-week check-in',w2:'2-week check-in',d30:'30-day review',d60:'60-day review',d90:'90-day review'}; return map[k]||'Follow-up review'; }
function _revOverlay(inner){ let ov=document.getElementById('revOv'); if(ov)ov.remove(); ov=document.createElement('div'); ov.id='revOv'; ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:24px;overflow:auto'; const card=document.createElement('div'); card.style.cssText='background:var(--card);color:var(--ink);border-radius:14px;padding:22px;max-width:480px;width:100%;box-shadow:0 14px 48px rgba(0,0,0,.34);margin:auto'; card.innerHTML=inner; ov.appendChild(card); ov.onclick=e=>{ if(e.target===ov) ov.remove(); }; document.body.appendChild(ov); return card; }
window.closeReview=function(){ const o=document.getElementById('revOv'); if(o)o.remove(); };
window.openReviewMenu=function(hireId,mkey){ const hh=(window._hires||[]).find(x=>x.id==hireId); if(!hh)return; const revs=((window._revByHire||{})[hireId]||[]).filter(r=>r.milestone===mkey); const hasSelf=revs.some(r=>r.role==='self'); const leadN=revs.filter(r=>r.role==='leadership').length; let h=`<div style="font-weight:800;font-size:18px;margin-bottom:2px">${esc(hh.name)}</div><div class="faint" style="font-size:14px;margin-bottom:16px">${esc(_milLabel(mkey))}</div>`; h+=`<button class="btn pri" style="width:100%;margin-bottom:9px;justify-content:flex-start" onclick="openReviewForm(${hireId},'${mkey}','leadership')"><i class="ti ti-clipboard-check"></i> ${leadN?'Add another leadership review':'Fill out leadership review'}${leadN?` (${leadN} so far)`:''}</button>`; h+=`<button class="btn" style="width:100%;margin-bottom:9px;justify-content:flex-start" onclick="openReviewForm(${hireId},'${mkey}','self')"><i class="ti ti-user"></i> ${hasSelf?'Add self review':'Fill out self review'}</button>`; if(revs.length) h+=`<button class="btn" style="width:100%;margin-bottom:9px;justify-content:flex-start" onclick="viewReviews(${hireId},'${mkey}')"><i class="ti ti-eye"></i> View submitted (${revs.length})</button>`; h+=`<button class="btn" style="width:100%;color:var(--muted)" onclick="closeReview()">Close</button>`; _revOverlay(h); };
window.openReviewForm=function(hireId,mkey,role){ const hh=(window._hires||[]).find(x=>x.id==hireId); if(!hh)return; const isSelf=role==='self'; let h=`<div style="font-weight:800;font-size:18px;margin-bottom:2px">${isSelf?'Self review':'Leadership review'}</div><div class="faint" style="font-size:14px;margin-bottom:16px">${esc(hh.name)} · ${esc(_milLabel(mkey))}</div>`; h+=`<div class="faint" style="font-size:15.5px;font-weight:600;text-transform:none;letter-spacing:-.012em;margin-bottom:8px">${isSelf?'Rate yourself':'Rate how they&rsquo;re doing'} (1 = needs work, 5 = excellent)</div>`; h+=REVIEW_DIMS.map((d,i)=>`<div class="row" style="align-items:center;gap:10px;margin-bottom:8px"><div style="flex:1;font-size:14px">${esc(d)}</div><select id="rd${i}" style=""><option value="">—</option>${[1,2,3,4,5].map(n=>`<option value="${n}">${n}</option>`).join('')}</select></div>`).join(''); const ta=(id,ph)=>`<textarea id="${id}" placeholder="${ph}" style="width:100%;min-height:62px;line-height:1.5;margin-bottom:10px"></textarea>`; h+=`<div style="margin-top:6px">`+(isSelf?ta('rn1','What I&rsquo;m proud of so far…')+ta('rn2','Where I&rsquo;d like more help or training…'):ta('rn1','What&rsquo;s going well…')+ta('rn2','What to work on next…'))+`</div>`; h+=`<div class="row" style="align-items:center;gap:10px;margin-bottom:14px"><div style="font-size:14px;font-weight:600">${isSelf?'How do you feel it&rsquo;s going?':'Overall'}</div><select id="rot" style=""><option value="">—</option><option value="on">On track</option><option value="watch">Keep an eye</option><option value="concern">Needs support</option></select></div>`; h+=`<div class="row" style="gap:8px"><button class="btn pri" style="width:auto" onclick="saveReview(${hireId},'${mkey}','${role}')">Save review</button><button class="btn" style="width:auto" onclick="openReviewMenu(${hireId},'${mkey}')">Back</button></div>`; _revOverlay(h); };
window.saveReview=async function(hireId,mkey,role){ const hh=(window._hires||[]).find(x=>x.id==hireId); if(!hh)return; const ratings={}; REVIEW_DIMS.forEach((d,i)=>{ const el=document.getElementById('rd'+i); if(el&&el.value) ratings[d]=+el.value; }); const notes={a:val('rn1'),b:val('rn2')}; const onTrack=(document.getElementById('rot')||{}).value||''; const m=reviewMilestones(hh.start_date).find(x=>x.k===mkey)||{d:0}; const due=hh.start_date?isoDate(new Date(_d(hh.start_date).getTime()+m.d*864e5)):isoDate(new Date()); const detail={hireId:hireId,hireName:hh.name,milestone:mkey,role:role,reviewer:(state.profile&&state.profile.name)||'',ratings:ratings,notes:notes,onTrack:onTrack,at:new Date().toISOString()}; const e=await sb.from('day_items').insert({kind:'review',on_date:due,title:hh.name+' · '+mkey+' · '+role,detail:JSON.stringify(detail),created_by:state.user.id}); if(e&&e.error){ alert(e.error.message); return; } closeReview(); vOnboarding(document.getElementById('view')); };
window.viewReviews=function(hireId,mkey){ const revs=((window._revByHire||{})[hireId]||[]).filter(r=>r.milestone===mkey); const hh=(window._hires||[]).find(x=>x.id==hireId); const otLbl={on:'On track',watch:'Keep an eye',concern:'Needs support'}; let h=`<div style="font-weight:800;font-size:18px;margin-bottom:2px">${esc(hh?hh.name:'')}</div><div class="faint" style="font-size:14px;margin-bottom:14px">${esc(_milLabel(mkey))} · ${revs.length} submitted</div>`; if(revs.length>=2){ h+=`<button class="btn" style="width:100%;margin-bottom:6px" onclick="aiReviewSummary(${hireId},'${mkey}')">✨ AI summary + self-awareness gap check</button><div id="revAiBox" style="margin-bottom:12px"></div>`; } h+=revs.map(r=>{ const rd=Object.keys(r.ratings||{}).map(k=>`${esc(k)}: <b>${r.ratings[k]}</b>`).join(' · '); return `<div class="card" style="padding:13px 15px;margin-bottom:10px;box-shadow:none;border:1px solid var(--line)"><div style="font-size:15.5px;font-weight:600;color:${r.role==='self'?'var(--muted)':'var(--brand)'};text-transform:none;letter-spacing:-.012em;margin-bottom:5px">${r.role==='self'?'Self review':'Leadership'}${r.reviewer?' · '+esc(r.reviewer):''}${r.onTrack?' · '+(otLbl[r.onTrack]||''):''}</div>${rd?`<div style="font-size:12.5px;margin-bottom:6px">${rd}</div>`:''}${r.notes&&r.notes.a?`<div style="font-size:14px;margin-bottom:4px">${esc(r.notes.a)}</div>`:''}${r.notes&&r.notes.b?`<div style="font-size:14px;color:var(--muted)">${esc(r.notes.b)}</div>`:''}</div>`; }).join(''); h+=`<button class="btn" style="width:100%;margin-top:4px" onclick="openReviewMenu(${hireId},'${mkey}')">Back</button>`; _revOverlay(h); };
window.aiReviewSummary=async function(hireId,mkey){ const revs=((window._revByHire||{})[hireId]||[]).filter(r=>r.milestone===mkey); const box=document.getElementById('revAiBox'); if(!box)return; box.innerHTML='<div class="faint" style="font-size:14px;padding:6px 0">Reading the reviews…</div>'; const ctx=revs.map(r=>{ const rd=Object.keys(r.ratings||{}).map(k=>k+'='+r.ratings[k]).join(', '); return (r.role==='self'?'SELF':'LEADERSHIP'+(r.reviewer?' ('+r.reviewer+')':''))+' — ratings: '+(rd||'none')+'. Going well: '+((r.notes&&r.notes.a)||'-')+'. Work on: '+((r.notes&&r.notes.b)||'-')+'. Overall: '+(r.onTrack||'-'); }).join('\n'); const q='Combine these new team member reviews into one short manager-ready summary: (1) overall how they are doing, (2) the main strengths, (3) what to work on, and (4) any SELF-AWARENESS GAP — a dimension where the person rated themselves clearly higher or lower than leadership did (name the dimension and the direction). Concrete, brief, plain restaurant language. Do not invent anything not in the reviews.'; const ans=await aiCall({mode:'reviewsum',question:q,context:ctx}); box.innerHTML= ans ? `<div style="font-size:14px;line-height:1.6;white-space:pre-wrap;background:var(--brand-soft);border-radius:8px;padding:13px 15px">${esc(ans)}</div>` : '<div class="faint" style="font-size:14px">AI is busy — try again in a moment.</div>'; };

/* ---------- Calendar (deliveries, holidays, events, deep cleans) ---------- */
function nthWeekday(year,month,weekday,n){ const first=new Date(year,month-1,1); const fd=first.getDay(); const day=1+((weekday-fd+7)%7)+(n-1)*7; return new Date(year,month-1,day); }
function lastWeekday(year,month,weekday){ const last=new Date(year,month,0); const ld=last.getDay(); const day=last.getDate()-((ld-weekday+7)%7); return new Date(year,month-1,day); }
function usHolidays(year){ const p=n=>String(n).padStart(2,'0'); const D=(m,day)=>year+'-'+p(m)+'-'+p(day); const W=dt=>dt.getFullYear()+'-'+p(dt.getMonth()+1)+'-'+p(dt.getDate()); return [
  {date:D(1,1),name:"New Year's Day",closed:false},{date:W(nthWeekday(year,1,1,3)),name:"MLK Day",closed:false},{date:D(2,14),name:"Valentine's Day",closed:false},{date:W(nthWeekday(year,2,1,3)),name:"Presidents' Day",closed:false},{date:W(nthWeekday(year,5,0,2)),name:"Mother's Day",closed:false},{date:W(lastWeekday(year,5,1)),name:"Memorial Day",closed:false},{date:W(nthWeekday(year,6,0,3)),name:"Father's Day",closed:false},{date:D(6,19),name:"Juneteenth",closed:false},{date:D(7,4),name:"Independence Day",closed:false},{date:W(nthWeekday(year,9,1,1)),name:"Labor Day",closed:false},{date:D(10,31),name:"Halloween",closed:false},{date:D(11,11),name:"Veterans Day",closed:false},{date:W(nthWeekday(year,11,4,4)),name:"Thanksgiving",closed:true},{date:D(12,24),name:"Christmas Eve",closed:false},{date:D(12,25),name:"Christmas Day",closed:true},{date:D(12,31),name:"New Year's Eve",closed:false}
]; }
/* Catering leads the list because it is the one that goes wrong. A future order read off
   the POS screen as if it were today's, then forgotten on the morning it matters -- that is
   the specific failure this calendar exists to stop. */
const CAL_KINDS={catering:['🍱','Catering'],delivery:['🚚','Delivery'],holiday:['🎉','Holiday'],event:['⭐','Event'],rm:['🔧','Repair / maint.'],clean:['🧽','Deep clean'],order:['🛍️','Order'],note:['📝','Note'],task:['📌','Task'],people:['👋','People']};
function monthMeta(ym){ const a=ym.split('-'); const y=+a[0],m=+a[1]; const dim=new Date(y,m,0).getDate(); const first=new Date(y,m-1,1); return {y,m,dim,startDow:(first.getDay()+6)%7}; }
async function vCalendar(v){
  const now=new Date(); const ym=state.ctx.cal||(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'));
  const mm=monthMeta(ym); const y=mm.y,m=mm.m,dim=mm.dim,startDow=mm.startDow;
  setTitle('Calendar', new Date(y,m-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'}));
  const pad=n=>String(n).padStart(2,'0'); const first=y+'-'+pad(m)+'-01'; const last=y+'-'+pad(m)+'-'+pad(dim);
  let data;
  if(state.calCache && state.calCache.ym===ym){ data=state.calCache.data; }
  else { v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>'; const r=await sb.from('day_items').select('*').gte('on_date',first).lte('on_date',last).order('created_at'); data=r.data||[]; state.calCache={ym,data}; }
  const CAL_HIDE=new Set(['pos','ojr','mission','vision','pool','archived','pdates','profile','covrules','stations','daylog','cltmpl','clrun','actual','punch','hourly']);
  const byd={}; (data||[]).forEach(it=>{ if(!CAL_KINDS[it.kind])return; (byd[it.on_date]=byd[it.on_date]||[]).push(it); }); // whitelist: only real calendar kinds show — never internal rows like csconfig
  const hol={}; usHolidays(y).forEach(x=>hol[x.date]=x);
  const todayIso=isoDate(new Date()); const sel=state.ctx.day||(ym===todayIso.slice(0,7)?todayIso:first);
  let h=`<div class="sched-bar"><div class="sched-nav"><button class="iconbtn" aria-label="Previous month" onclick="calMonth(-1)"><i class="ti ti-chevron-left"></i></button><button class="iconbtn" aria-label="Next month" onclick="calMonth(1)"><i class="ti ti-chevron-right"></i></button><button class="btn" style="width:auto" onclick="calMonth(0)">This month</button></div><div style="font-size:18px;font-weight:600">${new Date(y,m-1,1).toLocaleDateString(undefined,{month:'long',year:'numeric'})}</div></div>`;
  h+=`<div class="faint" style="font-size:13px;margin:-4px 0 10px">Booking catering? <a href="#" onclick="go('catering');return false">Catering has its own page</a> — it asks for the headcount, the pickup time and who it's for.</div>`;
  h+=`<div class="calgrid">`+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="calhd">${d}</div>`).join('');
  for(let i=0;i<startDow;i++) h+=`<div class="calcell empty"></div>`;
  for(let d=1;d<=dim;d++){ const iso=y+'-'+pad(m)+'-'+pad(d); const its=byd[iso]||[]; const isT=iso===todayIso; const isS=iso===sel; const hx=hol[iso]; const holChip=hx?`<div class="calchip" style="background:var(--amber-soft);color:var(--amber)">🎉 ${esc(hx.name)}</div>`:'';
    const nDots=its.length+(hx?1:0); const dots=nDots?`<div class="caldots">`+(hx?`<span class="caldot hol"></span>`:'')+its.slice(0,7).map(()=>`<span class="caldot"></span>`).join('')+`</div>`:'';
    h+=`<div class="calcell${isT?' today':''}${isS?' sel':''}" onclick="calPick('${iso}')"><div class="cald">${d}</div>${holChip}`+its.slice(0,3).map(it=>`<div class="calchip">${(CAL_KINDS[it.kind]||['•'])[0]} ${esc(it.title)}</div>`).join('')+(its.length>3?`<div class="calmore">+${its.length-3} more</div>`:'')+dots+`</div>`;
  }
  h+=`</div>`;
  const selIts=byd[sel]||[]; const selLbl=new Date(sel+'T00:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  if(hol[sel]) h+=`<div class="card" style="padding:12px 15px;margin-bottom:10px;background:var(--amber-soft);border-color:var(--amber)"><b style="color:var(--amber)">🎉 ${esc(hol[sel].name)}</b> <span class="muted" style="font-size:14px">${hol[sel].closed?"— closed. End of day: perishables prepped today are waste after close, so don't over-prep.":"— banks and government closed, so expect it busier. Bump prep and staffing."}</span></div>`;
  h+=`<div class="sec">${esc(selLbl)}</div><div class="card">`+(selIts.length?selIts.map(it=>`<div class="lesson-row"><div style="font-size:15.5px">${(CAL_KINDS[it.kind]||['•'])[0]}</div><div style="flex:1;min-width:0"><div style="font-weight:500;${it.done?'text-decoration:line-through;color:#999':''}">${esc(it.title)}</div>${it.detail?`<div class="faint" style="font-size:12.5px">${esc(it.detail)}</div>`:''}</div><button class="btn" style="width:auto" onclick="toggleDayItem(${it.id},${it.done?'false':'true'})">${it.done?'✓ Done':'Mark done'}</button><button class="btn" style="width:auto;padding:4px 9px" onclick="delDayItem(${it.id})">✕</button></div>`).join(''):`<div style="padding:20px;text-align:center" class="faint">Nothing scheduled.</div>`)+`</div>`;
  h+=`<div class="card" style="padding:14px;margin-top:10px"><div style="font-weight:600;font-size:14px;margin-bottom:8px">Add to ${esc(selLbl)}</div><div class="row" style="gap:8px;flex-wrap:wrap"><select id="calkind" onchange="calKindChanged()" style="">`+Object.keys(CAL_KINDS).map(k=>`<option value="${k}">${CAL_KINDS[k][1]}</option>`).join('')+`</select><input id="caltitle" placeholder="What's happening?" onkeydown="if(event.key==='Enter')calAdd('${sel}')" style="flex:1;min-width:150px"/></div><div class="row" style="gap:8px;margin-top:8px"><input id="caldetail" placeholder="Details (optional)" onkeydown="if(event.key==='Enter')calAdd('${sel}')" style="flex:1"/><button class="btn pri" style="width:auto" onclick="calAdd('${sel}')">Add</button></div>
    <div id="calPrepWrap" class="row" style="gap:9px;margin-top:9px;align-items:center;flex-wrap:wrap"><span style="font-size:14px;color:var(--ink2)">Start getting ready</span><select id="calprep" style=""><option value="0">on the day</option><option value="1" selected>1 day before</option><option value="2">2 days before</option><option value="3">3 days before</option><option value="7">a week before</option></select><span class="faint" style="font-size:13px;flex:1;min-width:170px">It shows up on Today that morning, so a future order stops being a surprise on the day.</span></div><div class="faint" style="font-size:12.5px;margin-top:7px">A holiday auto-adds a prep &amp; staffing heads-up to the Lineup the day before and the day of.</div></div>`;
  v.innerHTML=h;
}
window.calMonth=function(n){ const now=new Date(); let ym=state.ctx.cal||(now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')); if(n===0){ ym=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0'); } else { const a=ym.split('-'); let y=+a[0],m=+a[1]; m+=n; if(m<1){m=12;y--;} if(m>12){m=1;y++;} ym=y+'-'+String(m).padStart(2,'0'); } state.ctx.cal=ym; state.ctx.day=null; vCalendar(document.getElementById('view')); };
window.calPick=function(iso){ state.ctx.day=iso; vCalendar(document.getElementById('view')); };
/* Only catering, deliveries and orders have a useful "start getting ready" day. Showing a
   prep field on a birthday would be noise, so it appears for the kinds that earn it. */
const CAL_PREP_KINDS=new Set(['catering','delivery','order']);
window.calKindChanged=function(){
  const k=(document.getElementById('calkind')||{}).value;
  const w=document.getElementById('calPrepWrap');
  if(w) w.style.display = CAL_PREP_KINDS.has(k) ? 'flex' : 'none';
};
window.calAdd=async function(iso){ const kind=document.getElementById('calkind').value; const title=val('caltitle'); if(!title)return; const detail=val('caldetail'); await sb.from('day_items').insert({title,kind,detail,on_date:iso,created_by:state.user.id});
  /* The order sits on its own date. A separate heads-up sits on the day the work starts,
     which is the day somebody can still act on it. Two rows rather than one field, because
     Today reads by date and this way it needs no special case. */
  if(CAL_PREP_KINDS.has(kind)){
    const lead=+((document.getElementById('calprep')||{}).value||0);
    if(lead>0){
      const d=new Date(iso+'T00:00:00'); d.setDate(d.getDate()-lead);
      const when=new Date(iso+'T00:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
      await sb.from('day_items').insert({
        title:'Get ready: '+title,
        kind:'task',
        detail:(CAL_KINDS[kind]||['',''])[1]+' on '+when+(detail?' — '+detail:''),
        on_date:isoDate(d), created_by:state.user.id
      });
    }
  } if(kind==='holiday'){ const d=new Date(iso+'T00:00:00'); const prev=new Date(d); prev.setDate(prev.getDate()-1); await sb.from('day_items').insert([{title:title+' tomorrow — prep extra & pull more product',kind:'note',detail:'Auto-added from calendar. Consider extra staff.',on_date:isoDate(prev),created_by:state.user.id},{title:title+' today — extra product & staffing',kind:'note',detail:'Auto-added from calendar.',on_date:iso,created_by:state.user.id}]); } state.ctx.day=iso; state.calCache=null; vCalendar(document.getElementById('view')); };


/* ---------- Catering ----------
   Catering already worked, but only if you knew to go More -> Calendar -> click the right
   day -> find it in a dropdown. An order worth a few hundred dollars was four steps behind
   a menu, and there was nowhere to see all of them at once. Same rows in day_items as
   before (kind:'catering'), so the calendar keeps showing them -- this is a door, not a
   second store. */
const CAT_LEAD_LBL={0:'on the day',1:'1 day before',2:'2 days before',3:'3 days before',7:'a week before'};
async function vCatering(v){
  if(!canSee('catering')){ go('home'); return; }
  setTitle('Catering','Orders, and when prep starts');
  v.innerHTML='<div class="waiting"><i></i><i></i><i></i></div>';
  const today=isoDate(new Date());
  const r=await sb.from('day_items').select('*').eq('kind','catering').order('on_date');
  const all=r.data||[];
  const up=all.filter(x=>x.on_date>=today);
  const past=all.filter(x=>x.on_date<today).reverse();

  const card=(it,dim)=>{
    const d=new Date(it.on_date+'T00:00:00');
    const when=d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'});
    const days=Math.round((d-new Date(today+'T00:00:00'))/86400000);
    const away = days===0?'today':(days===1?'tomorrow':(days>0?'in '+days+' days':''));
    return `<div class="lesson-row"${dim?' style="opacity:.55"':''}>
      <div style="min-width:74px">
        <div style="font-weight:600;font-size:14.5px">${esc(when)}</div>
        ${away?`<div class="faint" style="font-size:12px">${esc(away)}</div>`:''}
      </div>
      <div style="flex:1;min-width:0">
        <div style="font-weight:500;${it.done?'text-decoration:line-through;color:#999':''}">${esc(it.title)}</div>
        ${it.detail?`<div class="faint" style="font-size:12.5px">${esc(it.detail)}</div>`:''}
      </div>
      <button class="btn" style="width:auto" onclick="toggleDayItem(${it.id},${it.done?'false':'true'})">${it.done?'✓ Done':'Mark done'}</button>
      <button class="btn" style="width:auto;padding:4px 9px" aria-label="Remove" onclick="delDayItem(${it.id})">✕</button>
    </div>`;
  };

  let h='';
  h+=`<div class="card" style="padding:14px;margin-bottom:12px">
    <div style="font-weight:600;font-size:14px;margin-bottom:9px">New catering order</div>
    <div class="row" style="gap:8px;flex-wrap:wrap">
      <input id="catWhat" placeholder="What they ordered — e.g. 60 turkey sandwiches" style="flex:2;min-width:190px"/>
      <input id="catWho" placeholder="Who it's for" style="flex:1;min-width:130px"/>
    </div>
    <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">
      <input id="catDate" type="date" value="${today}" style=""/>
      <input id="catTime" type="time" style=""/>
      <input id="catContact" placeholder="Phone or email (optional)" style="flex:1;min-width:150px"/>
    </div>
    <div class="row" style="gap:9px;margin-top:9px;align-items:center;flex-wrap:wrap">
      <span style="font-size:14px;color:var(--ink2)">Start getting ready</span>
      <select id="catLead" style="">
        <option value="0">on the day</option><option value="1" selected>1 day before</option>
        <option value="2">2 days before</option><option value="3">3 days before</option><option value="7">a week before</option>
      </select>
      <button class="btn pri go" style="width:auto;margin-left:auto" onclick="catAdd()">Add the order</button>
    </div>
    <div class="faint" style="font-size:12.5px;margin-top:8px">It lands on the calendar on the day, and a heads-up lands on Today the morning prep starts — so a big order stops being a surprise.</div>
    <div id="catMsg"></div>
  </div>`;

  h+=`<div class="sec">Coming up</div><div class="card">`+
     (up.length?up.map(it=>card(it,false)).join('')
               :`<div style="padding:22px;text-align:center" class="faint">No catering booked. Add the next order above.</div>`)+`</div>`;

  if(past.length){
    h+=`<div class="sec" style="margin-top:14px">Already done</div><div class="card">`+past.slice(0,12).map(it=>card(it,true)).join('')+`</div>`;
  }
  h+=`<div class="faint" style="font-size:12.5px;margin-top:12px;text-align:center">Catering also shows on <a href="#" onclick="go('calendar');return false">the calendar</a> and on Today.</div>`;
  v.innerHTML=h;
}

window.catAdd=async function(){
  const what=val('catWhat'), iso=val('catDate');
  const msg=document.getElementById('catMsg');
  if(!what||!iso){ if(msg) msg.innerHTML='<div class="msg err">Needs at least what they ordered and a date.</div>'; return; }
  const who=val('catWho'), time=val('catTime'), contact=val('catContact');
  const bits=[]; if(time) bits.push(fmtTime(time)); if(who) bits.push('for '+who); if(contact) bits.push(contact);
  const detail=bits.join(' · ');
  const ins=await sb.from('day_items').insert({title:what,kind:'catering',detail,on_date:iso,created_by:state.user.id});
  if(ins&&ins.error){ if(msg) msg.innerHTML='<div class="msg err">'+esc(ins.error.message)+'</div>'; return; }
  const lead=+((document.getElementById('catLead')||{}).value||0);
  if(lead>0){
    const d=new Date(iso+'T00:00:00'); d.setDate(d.getDate()-lead);
    const when=new Date(iso+'T00:00:00').toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});
    await sb.from('day_items').insert({title:'Get ready: '+what,kind:'task',
      detail:'Catering on '+when+(detail?' — '+detail:''),on_date:isoDate(d),created_by:state.user.id});
  }
  state.calCache=null;
  vCatering(document.getElementById('view'));
};
function fmtTime(t){ const a=(t||'').split(':'); if(a.length<2) return t||''; let h=+a[0]; const m=a[1]; const ap=h<12?'a':'p'; h=h%12; if(h===0)h=12; return h+(m==='00'?'':':'+m)+ap; }

/* ---------- boot ---------- */
async function vSettings(v){
  if(!canSee(state.page)){ go('home'); return; }
  setTitle("Settings","Make it yours");
  /* This read state.settings without loading it, so arriving here on a fresh page render
     showed built-in defaults rather than the restaurant's saved values -- and every card
     has a Save button. Ten real stations displayed as the three factory ones, one click
     from being overwritten along with every skill assignment attached to them. */
  v.innerHTML='<div class="muted">Loading\u2026</div>';
  try{ await loadSettings(); }catch(e){}
  const s=state.settings||{};
  try{ const _rpf=await sb.from('profiles').select('id,name,role'); window._logins=(_rpf.data||[]); window._profNames=(_rpf.data||[]).map(p=>p.name).filter(Boolean); }catch(e){} // grant picker lists real login accounts so a grant keys to the right person
  const _sx=`<!--SEC:shop--><div class="card" style="padding:22px;max-width:480px">
    <div style="margin-bottom:18px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">What your team calls the training programme</label><input id="setname" type="text" value="${esc(s.academy_name||'')}" style="width:100%"/></div>
    <div style="margin-bottom:18px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Brand color</label><div class="row" style="gap:11px"><input id="setcolor" type="color" value="${s.brand_color||DEFAULT_BRAND}" style="width:54px;height:38px;cursor:pointer"/><span class="muted" style="font-size:14px">Pick your restaurant's color — the app matches it instantly.</span></div></div>
    <div style="margin-bottom:20px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Logo</label><div class="row" style="gap:12px">${s.logo_url?`<img src="${s.logo_url}" style="width:88px;height:48px;border-radius:10px;object-fit:contain;border:1px solid var(--line);background:#fff;padding:4px;box-sizing:border-box"/>`:`<div style="width:48px;height:48px;border-radius:12px;background:var(--brand);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:26px">${esc((s.academy_name||'A').charAt(0).toUpperCase())}</div>`}<div><input id="setlogo" type="file" accept="image/*" style="font-size:14px"/><div class="faint" style="font-size:12.5px;margin-top:4px">PNG or JPG, square works best.</div></div></div></div>
    <div style="margin-bottom:20px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Team join code</label><input id="setjoin" type="text" value="${esc(s.join_code||'')}" placeholder="e.g. SIDEWALK" style="width:100%;max-width:220px;letter-spacing:1px"/><div class="faint" style="font-size:12.5px;margin-top:6px">New team members enter this code to join — it keeps strangers out. Post it in the restaurant, or have them scan below.</div>${s.join_code?`<div style="margin-top:12px;display:flex;align-items:center;gap:14px"><img src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(location.origin+'/?join='+encodeURIComponent(s.join_code))}" style="width:104px;height:104px;border:1px solid var(--line);border-radius:12px;padding:6px;background:#fff"/><div class="muted" style="font-size:14px">Scan it and it opens the sign-up screen with the code <b>${esc(s.join_code)}</b> already filled in &mdash; they just add their name, email, and a password.</div></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn" style="width:auto" onclick="copyInvite('${esc(s.join_code)}')"><i class="ti ti-copy"></i> Copy invite</button><button class="btn" style="width:auto" onclick="shareInvite('${esc(s.join_code)}')"><i class="ti ti-send"></i> Text / Email</button></div>`:''}</div>
    <div style="margin:4px 0 20px;padding:14px 16px;border:1px solid var(--line2);border-radius:10px;background:var(--bg)">
      <label style="display:flex;align-items:flex-start;gap:11px;cursor:pointer">
        <input type="checkbox" id="setQuiet" ${isQuiet()?'checked':''} onchange="toggleQuiet()" style="margin-top:3px;flex:none"/>
        <span><span style="font-weight:600;font-size:14px;display:block">Practice mode</span>
        <span class="muted" style="font-size:13px;line-height:1.5">Nobody is told about anything while this is on &mdash; published schedules, time off, availability, training. Turn it off when you are ready for the team to start hearing from the app.</span></span>
      </label>
    </div>
    <div class="row"><button class="btn pri" style="width:auto" onclick="saveSettings()">Save</button><span class="muted" id="setmsg" style="font-size:14px;margin-left:10px"></span></div>
  </div>
  <div class="card" style="padding:14px 18px;max-width:480px;margin-top:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
    <span style="font-size:14px;font-weight:600;letter-spacing:-.012em">Version</span>
    <code style="font-size:14px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:4px 9px">${esc(window.BUILD||'unknown')}</code>
    <span class="faint" style="font-size:13px;flex:1;min-width:150px">If two devices disagree about what the app looks like, this tells us which one is behind.</span>
  </div>
  <!-- Saved to a home screen there is no address bar, so a check you reach by typing in a
       web address is a check Jason cannot run on the phone he actually uses. It needs a button. -->
  <div class="card" style="padding:22px;max-width:480px;margin-top:16px">
    <div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;margin-bottom:4px">Check every page</div>
    <div class="faint" style="font-size:14px;margin-bottom:14px;line-height:1.5">Opens every page in the app, one after another, and tells you if any of them is broken. Takes about a minute. It only looks &mdash; nothing is changed, and nobody is told.</div>
    <button class="btn pri" style="width:auto" id="stBtn" onclick="runSelfCheck()">Check every page</button>
  </div>
  <div class="card" style="padding:22px;max-width:480px;margin-top:16px">
    <div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;margin-bottom:4px">On your phone's home screen</div>
    <div class="faint" style="font-size:14px;margin-bottom:14px;line-height:1.5">Saved to a home screen this opens like an app, with your name and logo on the icon &mdash; not a browser tab.</div>
    <div class="row" style="gap:15px;align-items:center;margin-bottom:14px">
      <img id="appIconPrev" alt="The icon this app uses on a home screen" src="/icons/${esc(BUILD)}/icon-192.png" onerror="this.style.visibility='hidden'" style="width:60px;height:60px;border-radius:14px;box-shadow:0 2px 8px rgba(16,24,40,.18);flex:none;object-fit:contain;display:block"/>
      <div style="min-width:0">
        <div style="font-size:14px;font-weight:600;letter-spacing:-.01em">${esc(s.academy_name||'Academy')}</div>
        <div class="faint" style="font-size:12.5px;margin-top:2px">This is the icon that lands on the home screen.</div>
      </div>
    </div>
    <div class="faint" style="font-size:13px;line-height:1.6">
      <b style="color:var(--ink)">iPhone:</b> open the site in Safari &rarr; Share &rarr; Add to Home Screen.<br>
      <b style="color:var(--ink)">Android:</b> open in Chrome &rarr; menu &rarr; Install app.
    </div>
    <div class="faint" style="font-size:12.5px;margin-top:11px;line-height:1.5;border-top:1px solid var(--line);padding-top:11px">
      iPhone copies the icon once, when it is added. If you change your logo later, anyone who already saved it keeps the old one until they remove it and add it again.
    </div>
  </div>
  ${(state.profile&&state.profile.role==='admin')?`<div class="card" style="padding:22px;max-width:480px;margin-top:16px">
    <div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;margin-bottom:4px">See what your team sees</div>
    <div class="faint" style="font-size:14px;margin-bottom:13px;line-height:1.5">Switch the whole app to a team member's view so you can check what they can and cannot reach. It used to sit in the sidebar on every screen &mdash; it belongs where you come to change things.</div>
    <button class="btn" style="width:auto" onclick="togglePreviewLIT()"><i class="ti ti-eye"></i> Preview as Leader in Training</button>
  </div>`:''}
  <!--SEC:rules--><div class="card" style="padding:22px;max-width:480px;margin-top:16px"><div style="font-size:14px;font-weight:600;margin-bottom:6px">Stations &amp; skills</div><div class="faint" style="font-size:12.5px;margin-bottom:12px">These now live in <b>The Brain</b>, together with who can work each one, so there is one place to change them instead of two that can disagree.</div><button class="btn" style="width:auto" onclick="go('brain')">Open The Brain</button></div>
  <div class="card" data-savebar="saveScheduleRules|Scheduling and labor rules" style="padding:22px;max-width:480px;margin-top:16px"><div style="font-size:14px;font-weight:600;margin-bottom:6px">Scheduling &amp; labor rules</div><div class="faint" style="font-size:12.5px;margin-bottom:14px">Set your area so the schedule flags overtime, meal breaks, rest gaps, and advance-notice for you. This is a helpful heads-up, not legal advice or a compliance guarantee.</div>
    <div style="margin-bottom:16px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Your area (labor law)</label><select id="setlaw" style="width:100%;max-width:300px">${LAW_OPTS.map(o=>`<option value="${o[0]}"${(s.law_jurisdiction||'AZ')===o[0]?' selected':''}>${esc(o[1])}</option>`).join('')}</select><div class="faint" style="font-size:12.5px;margin-top:5px">Pick the strictest that applies to your restaurant. Don't see yours? Start with your state.</div></div>
    <div style="margin-bottom:18px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px">Open floor — earliest start</label><input id="setfloor" type="time" value="${esc(s.open_floor||'05:30')}" style=""/><div class="faint" style="font-size:12.5px;margin-top:5px">The earliest anyone can be scheduled to start — the draft won't place a shift before this.</div></div>
    <div class="row"><button class="btn pri" style="width:auto" onclick="saveScheduleRules()">Save</button><span class="muted" id="schrulemsg" style="font-size:14px;margin-left:10px"></span></div></div>
  <!--SEC:access--><div class="card" style="padding:22px;max-width:520px;margin-top:16px"><div style="font-size:14px;font-weight:600;margin-bottom:6px">Access &amp; permissions</div><div class="faint" style="font-size:12.5px;margin-bottom:12px">Set the minimum role that can open each area. Owners always see everything. A person's role comes from their position on the team — Owner, Manager, Supervisor, or everyone else counts as Team member.</div><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="color:var(--muted)"><th style="text-align:left;padding:5px 8px">Area</th><th style="text-align:left;padding:5px 8px">Who can open it</th></tr></thead><tbody>${Object.keys(PERM_LABELS).map(pg=>`<tr style="border-top:1px solid var(--line)"><td style="padding:7px 8px;font-weight:600">${esc(PERM_LABELS[pg])}</td><td style="padding:7px 8px"><select class="permSel" data-pg="${pg}" onchange="savePerms()" style="">${[5,4,3,2,1].map(r=>`<option value="${r}"${permOf(pg)===r?' selected':''}>${ROLE_LABELS[r]}${r===1?' (everyone)':(r===5?' only':' and up')}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div><div style="border-top:1px solid var(--line);margin-top:14px;padding-top:14px"><div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><span style="font-size:14px;font-weight:600;flex:1;min-width:180px">Team members' schedule view</span><select id="teamViewSel" onchange="savePerms()" style=""><option value="team"${(!state.perms||state.perms._teamView!=='own')?' selected':''}>Whole team schedule (standard)</option><option value="own"${(state.perms&&state.perms._teamView==='own')?' selected':''}>Only their own shifts</option></select></div><div class="faint" style="font-size:12.5px;margin-top:5px">Supervisors and up always see the whole roster. This only changes what a Team member sees.</div></div><div class="row" style="margin-top:14px"><button class="btn pri" style="width:auto" onclick="savePerms()">Save access levels</button><span class="muted" id="permsg" style="font-size:14px;margin-left:10px"></span></div></div>
  <div class="card" style="padding:22px;max-width:520px;margin-top:16px"><div style="font-size:14px;font-weight:600;margin-bottom:6px">Give one person extra access</div><div class="faint" style="font-size:12.5px;margin-bottom:12px">On top of their role, let a specific person into one or more areas &mdash; like a scheduler who's still a team member. Pick the person, check the areas, Save. (Owners already see everything.)</div><div id="grantList" style="margin-bottom:14px">${_grantListHTML()}</div><div class="faint" style="font-size:12.5px;font-weight:700;margin-bottom:5px">Person</div><select id="grantWho" onchange="grantSel()" style="width:100%;max-width:300px;margin-bottom:14px">${_grantRoster().map(n=>`<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select><div class="faint" style="font-size:12.5px;font-weight:700;margin-bottom:6px">Extra areas they can open</div><div id="grantPages" style="display:flex;flex-wrap:wrap;gap:13px;margin-bottom:14px">${_grantPageList().map(pg=>`<label style="display:inline-flex;align-items:center;gap:6px;font-size:14px;cursor:pointer"><input type="checkbox" class="grantPg" value="${pg}"/> ${esc(PERM_LABELS[pg]||pg)}</label>`).join('')}</div><div class="row"><button class="btn pri" style="width:auto" onclick="saveUserGrant()">Save this person's access</button><span class="muted" id="grantMsg" style="font-size:14px;margin-left:10px"></span></div></div>${_loginsCardHTML()}`;
  /* Settings was one scroll holding five unrelated jobs, three Save buttons and a wall of
     dropdowns. The markup was fine; the problem was that nothing told you which job you
     were doing. Same blocks, split into three, behind the tile pattern the Academy uses. */
  const _parts={}; _sx.split('<!--SEC:').slice(1).forEach(chunk=>{ const k=chunk.slice(0,chunk.indexOf('-->')); _parts[k]=chunk.slice(chunk.indexOf('-->')+3); });
  const SECTS=[
    ['shop','Your restaurant','Name, colour, logo and the code your team joins with','ti-building-store','linear-gradient(135deg,#4A9CAD,#2A6E7A)'],
    ['rules','Scheduling rules','Your state\u2019s labour law and the earliest anyone can start','ti-gavel','linear-gradient(135deg,#5C7CE0,#2F4BA8)'],
    ['access','Who can see what','Which roles open which areas, and extra access for one person','ti-lock','linear-gradient(135deg,#B0539B,#78256A)']
  ];
  const _sect=state.ctx.sect;
  if(_sect && _parts[_sect]){
    const row=SECTS.find(x=>x[0]===_sect);
    /* From Scheduling rules you can step straight to Who can see what. Going back to the
       menu to choose the next one was a click that did nothing but re-show a list. */
    const _sibs=`<div class="sibs">`+SECTS.map(x=>`<a onclick="go('settings',{sect:'${x[0]}'})"${x[0]===_sect?' class="on"':''}>${esc(x[1])}</a>`).join('')+`</div>`;
    v.innerHTML=`<div class="crumb" onclick="go('settings')">\u2190 Settings</div>`
      +`<div style="display:flex;align-items:center;gap:13px;margin:0 0 16px"><div style="width:46px;height:46px;border-radius:11px;background:${row[4]};display:flex;align-items:center;justify-content:center;flex:none"><i class="ti ${row[3]}" style="font-size:23px;color:#fff"></i></div><div><div style="font-weight:800;font-size:19px;letter-spacing:-.02em">${esc(row[1])}</div><div class="muted" style="font-size:13.5px">${esc(row[2])}</div></div></div>`
      +_sibs+_parts[_sect];
  } else {
    v.innerHTML=`<div class="grid">`+SECTS.map(([k,label,desc,icon,grad])=>
      `<div class="card tile" onclick="go('settings',{sect:'${k}'})">
         <div class="tile-top" style="background:${grad}"><i class="ti ${icon}"></i><i class="ti ${icon} bg"></i></div>
         <div class="tile-body"><div class="tile-title">${esc(label)}</div><div class="tile-sub">${esc(desc)}</div></div>
       </div>`).join('')+`</div>`;
  }
  /* The preview is the real icon file the manifest points at, so what you see here is exactly what lands on the phone. It used to wait on a generator that was switched off, and showed an empty box. */
  const ci=document.getElementById('setcolor'); if(ci) ci.addEventListener('input',e=>applyBrand(e.target.value));
  /* these only exist when a section is open now */
  try{ if(typeof grantSel==='function') grantSel(); }catch(e){}
}
/* The Settings station editor is gone -- stations are set up in The Brain, where the skills
   that depend on them live. Its helpers went with it rather than sitting here able to write
   the station list from a form nothing renders. */
window.saveScheduleRules=async function(){ window.clearDirty&&window.clearDirty(); const law=(document.getElementById('setlaw')||{}).value||'AZ'; const floor=(document.getElementById('setfloor')||{}).value||'05:30'; const m=document.getElementById('schrulemsg'); if(m)m.textContent='Saving…'; try{ if(state.profile && state.profile.tenant_id){ const r=await sb.from('tenants').update({law_jurisdiction:law, open_floor:floor}).eq('id',state.profile.tenant_id); if(r&&r.error){ if(m)m.textContent='Could not save: '+r.error.message; return; } } else { const r=await sb.from('settings').update({law_jurisdiction:law, open_floor:floor, updated_at:new Date().toISOString()}).eq('id',1); if(r&&r.error){ if(m)m.textContent='Could not save: '+r.error.message; return; } } }catch(e){ if(m)m.textContent='Could not save.'; return; } state.settings=Object.assign({}, state.settings, {law_jurisdiction:law, open_floor:floor}); if(m)m.textContent='Saved ✓'; };
/* ---------- Unsaved-changes guard ----------
   A save button you have to scroll to find is the same as no save button. Any card marked
   data-savebar="fnName|Label" raises a sticky bar the moment you change something in it,
   and leaving the page asks first. */
window._dirty=null;
window.markDirty=function(saveFn,label){ if(window._dirty&&window._dirty.save===saveFn) return; window._dirty={save:saveFn,label:label||''}; _renderDirtyBar(); };
window.clearDirty=function(){ window._dirty=null; _renderDirtyBar(); };
function _renderDirtyBar(){
  var el=document.getElementById('dirtybar');
  if(!window._dirty){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='dirtybar'; document.body.appendChild(el); }
  el.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:9998;background:#1A1A1A;color:#fff;padding:12px 16px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;box-shadow:0 -4px 20px rgba(0,0,0,.22)';
  el.innerHTML='<span style="font-size:14px;font-weight:700;flex:1;min-width:150px">Unsaved changes'+(window._dirty.label?' &middot; '+esc(window._dirty.label):'')+'</span>'
    +'<button onclick="_dirtyDiscard()" style="border:1px solid rgba(255,255,255,.45);background:transparent;color:#fff;border-radius:8px;padding:8px 14px;font-size:14px;font-family:inherit;cursor:pointer">Discard</button>'
    +'<button onclick="_dirtySave()" style="border:none;background:var(--accent);color:#3A2B00;font-weight:800;border-radius:8px;padding:8px 16px;font-size:14px;font-family:inherit;cursor:pointer">Save now</button>';
}
window._dirtySave=async function(){ var d=window._dirty; if(!d) return; try{ await d.save(); }catch(e){} window.clearDirty(); };
window._dirtyDiscard=function(){ window.clearDirty(); try{ if(typeof render==='function') render(); }catch(e){} };
function _dirtyWatch(e){
  var t=e.target; if(!t||!t.closest) return;
  var box=t.closest('[data-savebar]'); if(!box) return;
  var spec=(box.getAttribute('data-savebar')||'').split('|');
  var fn=window[spec[0]]; if(typeof fn!=='function') return;
  var arg=box.getAttribute('data-savearg'); // some save fns need an id (e.g. which track) — bind it so "Save now" works
  var key=spec[0]+'|'+(arg||'');
  if(window._dirty && window._dirty._key===key) return; // already tracking this exact form
  var save=(arg!=null&&arg!=='')?function(){return fn(arg);}:fn;
  window.markDirty(save, spec[1]||'');
  if(window._dirty) window._dirty._key=key;
}
document.addEventListener('input',_dirtyWatch,true);
document.addEventListener('change',_dirtyWatch,true);
window.addEventListener('beforeunload',function(e){ if(window._dirty){ e.preventDefault(); e.returnValue=''; } });
window.savePerms=async function(){
  const perms={}; document.querySelectorAll('.permSel').forEach(s=>{ perms[s.getAttribute('data-pg')]=+s.value; });
  const tv=document.getElementById('teamViewSel'); if(tv) perms._teamView=tv.value;
  if(state.perms && state.perms._quiet) perms._quiet=true; /* saving the table must not silently switch notifications back on */
  const m=document.getElementById('permsg'); if(m){ m.style.color=''; m.textContent='Saving…'; }
  const _rk=await window._replaceKind('perms',{kind:'perms',title:'perms',on_date:null,detail:JSON.stringify(perms),created_by:state.user.id});
  if(!_rk.ok){ if(m){ m.style.color='#A32D2D'; m.textContent=window._replaceMsg(_rk); } return; } // never claim success on a failed write
  state.perms=perms;
  if(m){ m.style.color=''; m.textContent='Saved ✓'; }
  try{ renderNav&&renderNav(); }catch(e){}
};
// Preview as any role, not just the lowest one, so access changes can actually be tested.
window.setPreviewRank=function(r){ state.previewRank=+r||1; if(!state.previewLIT){ if(state.profile){ state._realRole=state.profile.role; state.profile.role='team'; } state.previewLIT=true; } state.page='whiteboard'; state.ctx={}; renderApp(); };
// Per-person extra-access grants (stored as day_items kind 'usergrant', title=name, detail={pages:[...]}).
function _grantPageList(){ return ['schedule','today','logbook','rm','team','onboarding','calendar','checklists','lists','recovery','build','sales','saleshist']; }
function _grantRoster(){ const set={}; (window._profNames||[]).forEach(n=>{ if(n)set[n]=1; }); Object.keys(window._posMap||{}).forEach(n=>{ if(n)set[n]=1; }); return Object.keys(set).filter(n=>typeof isArchived!=='function'||!isArchived(n)).sort(); }
function _grantListHTML(){ const g=state.grants||{}; const names=Object.keys(g).filter(n=>(g[n]||[]).length); if(!names.length) return '<div class="faint" style="font-size:12.5px">No one has extra access yet.</div>'; return names.sort().map(n=>`<div class="row" style="gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)"><span style="font-weight:600;font-size:14px;flex-shrink:0">${esc(n)}</span><span class="faint" style="font-size:12.5px;flex:1">${g[n].map(p=>esc(PERM_LABELS[p]||p)).join(', ')}</span><span style="color:#B32D2D;cursor:pointer;font-size:12.5px;flex-shrink:0" onclick='removeUserGrant(${_jq(n)})'>Remove</span></div>`).join(''); }
window.grantSel=function(){ const who=(document.getElementById('grantWho')||{}).value; const g=(state.grants&&state.grants[who])||[]; document.querySelectorAll('.grantPg').forEach(c=>{ c.checked=g.indexOf(c.value)>=0; }); };
/* Logins that don't resolve to a roster person. Until they're linked, that person is treated as a
   plain team member no matter what position the owner gave them. */
/* Deliberately NOT here: any screen that lets a person pick which roster entry they are.
   That would let anyone with the join code claim to be the GM and grant themselves leadership access.
   A person's position is set by the owner on the Team page, and nowhere else. */
/* Logins: the owner's screen for saying which login is which roster person, and for
   taking a login out of the restaurant.

   The database decides rank from this link and nothing else. It used to be decided by
   matching the name somebody typed at sign-up to a name on the roster, so anyone with the
   join code could sign up as the GM. A login that is not linked here is a team member, to
   the app and to the database, whatever its name says. Owners are owners by role and need
   no link. */
function _loginsCardHTML(){
  if(!(state.profile&&state.profile.role==='admin')) return '';
  const me=state.profile.id; const links=window._acctLink||{};
  const roster=Object.keys(window._posMap||{}).filter(n=>n&&(typeof isArchived!=='function'||!isArchived(n))).sort();
  const rows=(window._logins||[]).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))).map(function(p){
    const lk=links[p.id]&&links[p.id]!=='__none__'?links[p.id]:'';
    const owner=p.role==='admin';
    const pos=owner?'Owner \u2014 full access':(lk?((window._posMap||{})[lk]||'Unassigned'):'Team member \u2014 not linked');
    const sel=owner?'':`<select onchange='loginLink(${_jq(p.id)},this)' style="width:100%;max-width:240px;margin-top:6px"><option value="">Not linked</option>${roster.map(n=>`<option value="${esc(n)}"${n===lk?' selected':''}>${esc(n)}</option>`).join('')}</select>`;
    const rm=(owner||p.id===me)?'':`<span style="color:#B32D2D;cursor:pointer;font-size:12.5px;flex-shrink:0" onclick='loginRemove(${_jq(p.id)},${_jq(p.name||'')})'>Remove login</span>`;
    return `<div style="padding:10px 0;border-bottom:1px solid var(--line)"><div class="row" style="gap:8px;align-items:baseline"><span style="font-weight:600;font-size:14px;flex:1;min-width:0">${esc(p.name||'(no name)')}${p.id===me?' <span class="faint" style="font-weight:400">(you)</span>':''}</span>${rm}</div><div class="faint" style="font-size:12.5px;margin-top:2px">${esc(pos)}</div>${sel}</div>`;
  }).join('');
  return `<div class="card" style="padding:22px;max-width:520px;margin-top:16px"><div style="font-size:14px;font-weight:600;margin-bottom:6px">Logins</div><div class="faint" style="font-size:12.5px;margin-bottom:10px;line-height:1.5">Everyone who can sign in. Link a login to the person on your roster to give it that person's position. A login that isn't linked is a team member. Remove a login when someone leaves, then change your join code.</div><div id="loginList">${rows||'<div class="faint" style="font-size:12.5px">No logins yet.</div>'}</div><div class="muted" id="loginMsg" style="font-size:14px;margin-top:10px"></div></div>`;
}
function _loginsRedraw(msg,bad){ const c=document.getElementById('loginList'); if(c&&c.parentNode){ const t=document.createElement('div'); t.innerHTML=_loginsCardHTML(); const n=t.firstChild; if(n) c.parentNode.replaceWith(n); } const m=document.getElementById('loginMsg'); if(m){ m.style.color=bad?'#B32D2D':''; m.textContent=msg||''; } }
window.loginLink=async function(pid,el){
  if(!pid||window._loginBusy) return; window._loginBusy=true;
  const name=(el&&el.value)||'';
  try{
    const d=await sb.from('day_items').delete().eq('kind','acctlink').eq('title',pid);
    if(d.error) throw d.error;
    if(name){ const r=await sb.from('day_items').insert({kind:'acctlink',title:pid,on_date:null,detail:name,created_by:state.user.id}); if(r.error) throw r.error; }
    if(!window._acctLink) window._acctLink={};
    if(name) window._acctLink[pid]=name; else delete window._acctLink[pid];
    _loginsRedraw(name?'Linked.':'Unlinked.');
  }catch(e){ _loginsRedraw('Not saved \u2014 '+((e&&e.message)||'try again'),true); }
  window._loginBusy=false;
};
window.loginRemove=async function(pid,name){
  if(!pid||window._loginBusy) return;
  if(!confirm('Remove '+(name||'this login')+' from your restaurant? They will no longer be able to open anything here. Change your join code afterwards so they cannot rejoin.')) return;
  window._loginBusy=true;
  try{
    const r=await sb.rpc('remove_member',{p_user:pid});
    if(r.error) throw r.error;
    window._logins=(window._logins||[]).filter(p=>p.id!==pid); if(window._acctLink) delete window._acctLink[pid];
    window._profNames=(window._logins||[]).map(p=>p.name).filter(Boolean);
    _loginsRedraw('Removed.');
  }catch(e){ _loginsRedraw('Not removed \u2014 '+((e&&e.message)||'try again'),true); }
  window._loginBusy=false;
};
window.linkAccount=async function(pid,rosterName){
  if(!pid) return;
  await sb.from('day_items').delete().eq('kind','acctlink').eq('title',pid);
  if(rosterName){ const r=await sb.from('day_items').insert({kind:'acctlink',title:pid,on_date:null,detail:rosterName,created_by:state.user.id}); if(r&&r.error) return; }
  if(!window._acctLink) window._acctLink={};
  if(rosterName) window._acctLink[pid]=rosterName; else delete window._acctLink[pid];
  if(typeof vTeam==='function') vTeam(document.getElementById('view'));
};
window.saveUserGrant=async function(){ const who=(document.getElementById('grantWho')||{}).value; if(!who)return; const pages=[...document.querySelectorAll('.grantPg')].filter(c=>c.checked).map(c=>c.value); const m=document.getElementById('grantMsg'); await sb.from('day_items').delete().eq('kind','usergrant').eq('title',who); if(pages.length){ const ins=await sb.from('day_items').insert({kind:'usergrant',title:who,on_date:null,detail:JSON.stringify({pages}),created_by:state.user.id}); if(ins&&ins.error){ if(m){m.textContent="Couldn't save — "+ins.error.message;m.style.color='#B32D2D';} return; } if(!state.grants)state.grants={}; state.grants[who]=pages; } else { if(state.grants)delete state.grants[who]; } if(m){m.textContent='Saved ✓ — takes effect on their next screen';m.style.color='var(--green)';} const gl=document.getElementById('grantList'); if(gl)gl.innerHTML=_grantListHTML(); };
window.removeUserGrant=async function(name){ await sb.from('day_items').delete().eq('kind','usergrant').eq('title',name); if(state.grants)delete state.grants[name]; const gl=document.getElementById('grantList'); if(gl)gl.innerHTML=_grantListHTML(); const who=(document.getElementById('grantWho')||{}).value; if(who===name && typeof grantSel==='function')grantSel(); };
function _inviteText(code){ const nm=(state.settings&&state.settings.academy_name)||'our team'; const url=location.origin+'/?join='+encodeURIComponent(code); return "You're invited to join "+nm+"!\n\n"
  +"This is our team app — it's where you'll find your schedule, your training, and team messages, all in one place.\n\n"
  +"Getting set up takes about a minute:\n"
  +"1. Tap this link: "+url+"\n"
  +"2. Enter your name, your email, and a password to create your login.\n"
  +"3. That's it — you're in. Your schedule and training will be waiting for you.\n\n"
  +"If the link doesn't open, go to "+location.origin+" and enter this join code: "+code+"\n\n"
  +"Welcome to the team!"; }
window.copyInvite=function(code){ const t=_inviteText(code); const done=function(){ const m=document.getElementById('setmsg'); if(m){ m.textContent='Invite copied — paste it into a text or email.'; setTimeout(function(){m.textContent='';},3000);} }; if(navigator.clipboard&&navigator.clipboard.writeText){ navigator.clipboard.writeText(t).then(done,function(){ prompt('Copy this invite:', t); }); } else { prompt('Copy this invite:', t); } };
window.shareInvite=function(code){ const t=_inviteText(code); const nm=(state.settings&&state.settings.academy_name)||'the team'; if(navigator.share){ navigator.share({title:nm, text:t}).catch(function(){}); } else { location.href='mailto:?subject='+encodeURIComponent('Join '+nm)+'&body='+encodeURIComponent(t); } };
window.saveSettings=async function(){
  window.clearDirty&&window.clearDirty();
  const name=(document.getElementById('setname').value||'').trim();
  const color=document.getElementById('setcolor').value;
  const msg=document.getElementById('setmsg'); if(msg)msg.textContent='Saving…';
  let logo_url=(state.settings&&state.settings.logo_url)||null;
  const f=document.getElementById('setlogo').files[0];
  if(f){ try{ logo_url=await fileToLogo(f); }catch(e){ if(msg) msg.textContent='Could not read that image — try a PNG or JPG.'; } }
  const join_code=val('setjoin');
  if(state.profile && state.profile.tenant_id){
    const r=await sb.from('tenants').update({academy_name:name, brand_color:color, logo_url, join_code}).eq('id',state.profile.tenant_id);
    if(r&&r.error){ if(msg)msg.textContent='Could not save: '+r.error.message; return; }
  } else {
    const r2=await sb.from('settings').update({academy_name:name, brand_color:color, logo_url, join_code, updated_at:new Date().toISOString()}).eq('id',1);
    if(r2&&r2.error){ if(msg)msg.textContent='Could not save: '+r2.error.message; return; }
  }
  state.settings={...state.settings, academy_name:name, brand_color:color, logo_url, join_code};
  try{ applyAppIdentity(); }catch(e){}
  applyBrand(color);
  if(msg)msg.textContent='Saved ✓';
  render();
};
function fileToLogo(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>{ const img=new Image(); img.onload=()=>{ const max=256; let w=img.width,h=img.height; const sc=Math.min(1,max/Math.max(w,h)); w=Math.round(w*sc); h=Math.round(h*sc); const c=document.createElement('canvas'); c.width=w;c.height=h; c.getContext('2d').drawImage(img,0,0,w,h); res(c.toDataURL('image/png')); }; img.onerror=rej; img.src=r.result; }; r.onerror=rej; r.readAsDataURL(file); }); }
window.go=window.go||function(){};

/* ---------- Billing / subscription gating (dormant until BILLING_LIVE) ---------- */
const BILLING_LIVE=true; // Stripe keys + edge functions live (test mode) 2026-07-08
const SB_URL='https://wjqcnxnwjqmuzrandgea.supabase.co';
function billingState(){ const t=state.sub||{};
  /* This used to default to 'active', so a tenant with no subscription row at all read as
     a paying customer and got everything free. Three of six existing tenants had no row.
     An unknown billing state has to be locked, or the gate is decoration.

     Sidewalk itself is comped rather than locked: it predates billing and its owner is not
     a customer. That is a deliberate exception for one id, not a hole. */
  const st = t.status || ((state.profile && state.profile.tenant_id===LEGACY_TENANT) ? 'comp' : 'none');
  if(st==='comp'||st==='active') return {ok:true,status:st};
  if(st==='past_due') return {ok:true,status:'past_due'}; // keep access during Stripe dunning
  if(st==='trialing'){ if(!t.stripe_subscription_id) return {ok:false,status:'needs_checkout'}; const end=t.trial_ends_at?new Date(t.trial_ends_at).getTime():0; const days=end?Math.ceil((end-Date.now())/864e5):null; if(!end||days>=0) return {ok:true,status:'trialing',daysLeft:days}; return {ok:false,status:'trial_expired'}; }
  return {ok:false,status:st}; } // canceled / unpaid / anything unknown-locked
function billingAllowed(){ return !BILLING_LIVE || billingState().ok; }
window.startCheckout=async function(interval){ const btn=document.getElementById('bpaybtn'); if(btn){ btn.disabled=true; btn.textContent='Opening secure checkout…'; }
  try{ const { data:{ session } }=await sb.auth.getSession(); const r=await fetch(SB_URL+'/functions/v1/create-checkout',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session&&session.access_token||'')},body:JSON.stringify({interval:interval||'month',tenant_id:(state.tenant||{}).id})}); const j=await r.json(); if(j&&j.url){ location.href=j.url; return; } throw new Error((j&&j.error)||'Could not start checkout'); }
  catch(e){ if(btn){ btn.disabled=false; btn.textContent='Try again'; } alert('Billing isn’t live yet: '+e.message); } };
window.openBillingPortal=async function(){ try{ const { data:{ session } }=await sb.auth.getSession(); const r=await fetch(SB_URL+'/functions/v1/billing-portal',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+(session&&session.access_token||'')},body:JSON.stringify({tenant_id:(state.tenant||{}).id})}); const j=await r.json(); if(j&&j.url){ location.href=j.url; return; } throw new Error((j&&j.error)||'Could not open billing'); }catch(e){ alert('Could not open billing: '+e.message); } };
function renderPaywall(bs){ const admin=(state.profile&&state.profile.role==='admin'); const nm=(state.settings&&state.settings.academy_name)||'your academy'; const brand=(state.settings&&state.settings.brand_color)||DEFAULT_BRAND; const brandNew=bs.status==='needs_checkout'; const expired=bs.status==='trial_expired'; const head=brandNew?'Start your 14-day free trial':(expired?'Your 14-day trial has ended':'Your subscription is paused'); const sub=brandNew?('Add a card to start your free trial of '+esc(nm)+'. You won’t be charged until the 14 days are up — cancel anytime before then.'):(expired?('Thanks for trying '+esc(nm)+'. Add a payment method to keep your team, schedules, and training going.'):'Reactivate to restore full access. Your data is safe.'); const app=document.getElementById('app')||document.body;
  app.innerHTML=`<div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--bg)"><div class="card" style="max-width:440px;width:100%;padding:30px 28px;text-align:center"><div style="width:54px;height:54px;border-radius:12px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;background:${brand};color:#fff;font-size:26px"><i class="ti ti-lock"></i></div><div style="font-weight:800;font-size:18px;margin-bottom:8px">${head}</div><div class="muted" style="font-size:14px;line-height:1.6;margin-bottom:20px">${sub}</div>`+
    /* One price, two ways to pay it -- not two products. This used to show $149 monthly
       beside $1,490 annual with a "2 months free" badge and no clue which to pick. The
       price leads; how you pay it is a smaller decision underneath. Paying for the year
       costs two months less, which is a sum anybody can do in their head. */
    (admin?`<div class="card" style="padding:18px 20px;margin-bottom:14px;text-align:left;border:1px solid var(--brand-line)">
      <div style="display:flex;align-items:baseline;gap:8px">
        <div style="font-weight:800;font-size:34px;letter-spacing:-.03em">$199</div>
        <div class="faint" style="font-size:14px;font-weight:600">per month, per location</div>
      </div>
      <div class="muted" style="font-size:13.5px;margin-top:8px;line-height:1.55">Everything is included &mdash; scheduling, training, recipes, checklists, messages, the lot. No plans to choose between, no limit on how many people you add, and nothing costs extra later.</div>
    </div>
    <button id="bpaybtn" class="btn pri full" style="margin-bottom:10px" onclick="startCheckout('month')">${brandNew?'Start free trial':'Add payment'}</button>
    <div style="display:flex;align-items:center;gap:11px;padding:12px 14px;border:1px solid var(--line2);border-radius:10px;background:var(--bg);text-align:left">
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;font-size:14px">Pay for the year &mdash; $1,990</div>
        <div class="faint" style="font-size:12.5px;margin-top:1px">Two months free. Works out at $165.83 a month.</div>
      </div>
      <button class="btn" style="width:auto;flex:none" onclick="startCheckout('year')">Choose yearly</button>
    </div>`
    :`<div class="muted" style="font-size:14px;line-height:1.6">Ask your restaurant’s owner to reactivate the account.</div>`)+
    `<div style="margin-top:16px"><a href="#" onclick="sb.auth.signOut().then(function(){location.reload();});return false" class="faint" style="font-size:12.5px">Sign out</a></div></div></div>`; }
window.renderPaywall=renderPaywall;

async function boot(){
  const { data:{ session } } = await sb.auth.getSession();
  { const _rh=(__RECOVERY_HASH||location.hash||''); const _hp=new URLSearchParams(_rh.replace(/^#/,'')); const _qp=new URLSearchParams(__RECOVERY_SEARCH||location.search||'');
    if(_hp.get('error')||_qp.get('error')){ __RECOVERY_HASH=''; __RECOVERY_SEARCH=''; try{history.replaceState(null,'',location.pathname);}catch(e){} state.user=null; state.settings={academy_name:DEFAULT_NAME,brand_color:DEFAULT_BRAND,logo_url:DEFAULT_LOGO}; try{applyBrand(DEFAULT_BRAND);}catch(e){} state.authMode='reset'; render(); setTimeout(function(){ try{ amsg('That reset link had expired or was already used. Enter your email and we\'ll send a fresh one.','err'); }catch(e){} },60); return; }
    const _at=_hp.get('access_token'), _rt=_hp.get('refresh_token'), _tp=_hp.get('type'), _code=_qp.get('code');
    if((_tp==='recovery' && _at) || state.recovery){ if(_at){ try{ await sb.auth.setSession({access_token:_at, refresh_token:_rt||''}); }catch(e){} } state.recovery=true; try{history.replaceState(null,'',location.pathname);}catch(e){} renderSetPassword(); return; }
    if(_code){ try{ const _ex=await sb.auth.exchangeCodeForSession(_code); if(_ex && !_ex.error){ state.recovery=true; try{history.replaceState(null,'',location.pathname);}catch(e){} renderSetPassword(); return; } }catch(e){} } }
  if(!session){ state.user=null; state.settings={academy_name:DEFAULT_NAME,brand_color:DEFAULT_BRAND,logo_url:DEFAULT_LOGO}; try{applyBrand(DEFAULT_BRAND);}catch(e){} try{ const _jc=new URLSearchParams(location.search).get('join'); if(_jc){ state.authMode='up'; state._joinPrefill=_jc; } }catch(e){} render(); return; }
  state.user = session.user; state.busy=false;
  window._profileLoadFailed=false;
  await ensureProfile();
  if(window._profileLoadFailed){ root.innerHTML='<div class="auth"><div class="box" style="text-align:center"><h1>Can\u2019t connect</h1><p class="sub">The app could not reach the server. Nothing is lost. Check your signal and try again.</p><button class="btn pri full" onclick="location.reload()">Try again</button></div></div>'; return; }
  if(!state.profile || !state.profile.tenant_id){
    if(window._pendingJoin){ const _c=window._pendingJoin; window._pendingJoin=null; const _r=await sb.rpc('join_restaurant',{p_code:_c}); if(_r&&!_r.error){ state.profile=null; await ensureProfile(); } else { state._joinPrefill=_c; window._joinFailMsg='That join code did not work'+((_r&&_r.error&&_r.error.message)?' ('+_r.error.message+')':'')+'. Check it with your manager and try again.'; } }
    if(!state.profile || !state.profile.tenant_id){ renderNewRestaurant(); return; }
  }
  /* Settings, positions and the whole Academy library were fetched one after another
     before anything drew. They do not depend on each other, so they are asked for at
     once and the app waits one round trip instead of three. */
  const _bootLoads = Promise.all([ loadSettings(), loadPositions().catch(()=>{}), loadAll() ]);
  await _bootLoads;
  /* Nine of thirteen logins had no last name. The app matches people to shifts by name,
     so those staff could not see their own schedule and showed up as a second person on
     the roster. Signup now demands a full name, but existing accounts predate that -- so
     ask once, on the way in, rather than leaving them quietly broken. */
  try{
    const _nm=String((state.profile&&state.profile.name)||'').trim();
    if(_nm && _nm.split(/\s+/).filter(Boolean).length<2){
      const _full=prompt('Your account is saved as "'+_nm+'".\n\nAdd your last name so your shifts and messages reach you. Use the name your manager has on the schedule.', _nm+' ');
      if(_full && _full.trim().split(/\s+/).filter(Boolean).length>=2){
        const _u=await sb.from('profiles').update({name:_full.trim().replace(/\s+/g,' ')}).eq('id',state.profile.id);
        if(!(_u&&_u.error)) state.profile.name=_full.trim().replace(/\s+/g,' ');
      }
    }
  }catch(e){}
  if(BILLING_LIVE){ const bs=billingState(); if(!bs.ok){ renderPaywall(bs); return; } }
  /* fetched above, with the rest */
  // Someone who signs up IS on the team. Put them on the roster as Unassigned so the owner can see
  // they joined and set their position, instead of them existing as an invisible login.
  try{
    const _p=state.profile;
    if(_p && _p.name && _p.role!=='admin' && !rosterKeyFor(_p.name) && !((window._acctLink||{})[_p.id])){
      const _chk=await sb.from('day_items').select('id').eq('kind','pos').limit(1);
      const _mine=await sb.from('day_items').select('id').eq('kind','pos').eq('title',_p.name).limit(1);
      if(_chk.error || _mine.error || !(_chk.data||[]).length && Object.keys(window._posMap||{}).length || (_mine.data||[]).length) throw new Error('skip');
      const _ins=await sb.from('day_items').insert({kind:'pos',title:_p.name,detail:'Unassigned',on_date:null,created_by:state.user.id});
      if(!(_ins&&_ins.error)) await loadPositions();
    }
  }catch(e){}
  /* fetched above, with the rest */
  if(!applyHash()){
    /* Today on the first open of a day, your own place after that. Landing on Today
       every single time meant a refresh in the middle of building a schedule threw the
       page away; reopening wherever you closed it meant somebody who last looked at
       Settings on Tuesday opened on Settings on Wednesday morning. The date is the
       difference between the two. */
    let np='today', nc={};
    try{
      const seen=localStorage.getItem('sw_lastday');
      const todayKey=isoDate(new Date());
      if(seen===todayKey){
        const n=JSON.parse(localStorage.getItem('sw_nav')||'null');
        if(n&&n.p){ np=n.p; nc=n.c||{}; }
      }
      localStorage.setItem('sw_lastday', todayKey);
    }catch(e){}
    if((np==='lesson'||np==='track') && !(nc.tid && state.tracks.find(t=>t.id===nc.tid))){ np='home'; nc={}; }
    state.page=np; state.ctx=nc;
  }
  state._booted=true;
  render();
  try{ updateBillingBanner(); }catch(e){}
  /* Everyone who signs up gives Supabase an email address -- that is how auth works -- but
     the roster never looked at it, so six people who could already be emailed showed as
     unreachable. Copy it across after the app is on screen: it is housekeeping, and nobody
     should wait on it or be asked for something the app is already holding. */
  setTimeout(async function(){
    try{
      const _addr=String((state.user&&state.user.email)||'').trim();
      if(!_addr) return;
      if(!window._profiles) await loadProfiles();
      const _mine=myRosterName(); if(!_mine) return;
      const _pr=window._profiles[_mine]||(window._profiles[_mine]={});
      if(String(_pr.email||'').trim()) return;
      _pr.email=_addr; _saveProfileNow(_mine);
    }catch(e){}
  }, 1500);
}
function updateBillingBanner(){ let el=document.getElementById('billingBanner'); if(!BILLING_LIVE){ if(el)el.remove(); return; } const bs=billingState(); const admin=(state.profile&&state.profile.role==='admin'); let msg='',bg='',fg='',act=''; if(bs.status==='trialing'){ const d=bs.daysLeft; if(d==null||d>5){ if(el)el.remove(); return; } msg=(d<=0?'Your trial ends today':('Trial ends in '+d+' day'+(d===1?'':'s')))+'.'; bg='#FFF7E6'; fg='#8A5A00'; if(admin)act='<button class="btn pri" style="width:auto;padding:4px 12px;font-size:12.5px;margin-left:10px" onclick="startCheckout(\'month\')">Add payment</button>'; }
  else if(bs.status==='past_due'){ msg='Payment didn’t go through — update your card to avoid losing access.'; bg='#FCEBEB'; fg='#8A1C1C'; if(admin)act='<button class="btn" style="width:auto;padding:4px 12px;font-size:12.5px;margin-left:10px" onclick="openBillingPortal()">Update card</button>'; }
  else { if(el)el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='billingBanner'; document.body.appendChild(el); } el.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:9999;display:flex;align-items:center;justify-content:center;gap:6px;padding:9px 14px;font-size:13px;font-weight:600;background:'+bg+';color:'+fg+';border-top:1px solid rgba(0,0,0,.08)'; el.innerHTML='<i class="ti ti-clock"></i> '+msg+act; }
window.updateBillingBanner=updateBillingBanner;
function applyHash(){ const m=(location.hash||'').match(/^#lesson\/([^/]+)\/(.+)$/); if(m){ const tid=decodeURIComponent(m[1]); if(state.tracks.find(t=>t.id===tid)){ state.page='lesson'; state.ctx={tid, lid:decodeURIComponent(m[2])}; return true; } } return false; }
window.addEventListener('hashchange',()=>{ if(state.user && applyHash()) render(); });
/* The self-check is not part of the app. It loads only when the address ends in
   #selftest, so a normal visit never fetches it and no member of staff meets it. */
(function(){
  function fetchSelfTest(){
    if(window._stLoaded) return Promise.resolve();
    window._stLoaded=true;
    return new Promise(function(res,rej){
      const s=document.createElement('script');
      s.src='js/selftest.js?v='+(window.BUILD||'');
      s.onload=res; s.onerror=function(){ window._stLoaded=false; rej(new Error('could not load the checker')); };
      document.head.appendChild(s);
    });
  }
  // The button in Settings. This is how it is actually run -- on a phone there is no
  // address bar to type anything into.
  window.runSelfCheck=async function(){
    const b=document.getElementById('stBtn');
    if(b){ b.disabled=true; b.textContent='Checking\u2026'; }
    try{ await fetchSelfTest(); await window.selfTest(); }
    catch(e){ alert('The check could not start: '+(e&&e.message||e)); }
    // The run walks away from Settings and back, so the button on screen now is a new one.
    const b2=document.getElementById('stBtn');
    if(b2){ b2.disabled=false; b2.textContent='Check every page'; }
  };
  // Still works from a web address, for a laptop.
  function armHash(){ if((location.hash||'').toLowerCase()==='#selftest') fetchSelfTest(); }
  armHash();
  window.addEventListener('hashchange', armHash);
})();
window.shareLesson=function(tid,lid){ const url=location.origin+location.pathname+'#lesson/'+encodeURIComponent(tid)+'/'+encodeURIComponent(lid); try{ navigator.clipboard&&navigator.clipboard.writeText(url); }catch(e){} const b=document.getElementById('sharebtn'); if(b){ b.textContent='Link copied ✓'; setTimeout(()=>{ b.innerHTML='<i class="ti ti-share"></i> Share'; },2000); } };
window.printLesson=function(lid){ let L=null,T=null; state.tracks.forEach(t=>(state.lessons[t.id]||[]).forEach(l=>{ if(l.id===lid){L=l;T=t;} })); if(!L)return; const name=(state.settings&&state.settings.academy_name)||'Academy'; const brand=(state.settings&&state.settings.brand_color)||'#4A9CAD'; const body=L.body&&L.body.trim()?richBody(L.body):('<p>'+esc(L.subtitle||'')+'</p>'); const w=window.open('','_blank'); if(!w)return; w.document.write(`<!doctype html><html><head><meta charset=utf-8><title>${esc(L.title)}</title><style>@page{margin:.7in}body{font-family:Helvetica,Arial,sans-serif;color:#1a1a1a;max-width:720px;margin:0 auto;line-height:1.65}h1{font-size:24px;margin:0 0 6px}.ey{font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${brand};font-weight:700}.hd{border-bottom:3px solid ${brand};padding-bottom:8px;margin-bottom:18px}blockquote{border-left:3px solid ${brand};margin:0 0 14px;padding:8px 16px;background:#f3f8f9;font-style:italic}.pbar{position:fixed;top:10px;right:10px}.pbar button{padding:8px 16px;border:1px solid ${brand};background:${brand};color:#fff;border-radius:6px;cursor:pointer}@media print{.pbar{display:none}}</style></head><body><div class=pbar><button onclick="window.print()">Print</button></div><div class=hd><div class=ey>${esc(name)} · ${esc(T.name)}</div></div><h1>${esc(L.title)}</h1>${L.subtitle?'<p style="font-style:italic;color:#666">'+esc(L.subtitle)+'</p>':''}${body}</body></html>`); w.document.close(); setTimeout(()=>{try{w.focus();w.print();}catch(e){}},400); };
window.printSopCard=function(lid){ let L=null,T=null; state.tracks.forEach(t=>(state.lessons[t.id]||[]).forEach(l=>{ if(l.id===lid){L=l;T=t;} })); if(!L)return; const brand=(state.settings&&state.settings.brand_color)||'#4A9CAD'; const name=(state.settings&&state.settings.academy_name)||'Academy'; const tmp=document.createElement('div'); tmp.innerHTML=L.body||''; const h1=tmp.querySelector('h1'); const title=(h1?h1.textContent:L.title)||L.title; const blocks=[]; let cur=null; const EXC=['why it matters','in practice','rundown','what good looks like','what this lesson installs','take with you','the miss','the move']; tmp.querySelectorAll('h2, ul, ol').forEach(el=>{ if(el.tagName==='H2'){ const low=el.textContent.trim().toLowerCase(); cur=EXC.some(x=>low.indexOf(x)>=0)?null:{label:el.textContent.trim(),items:[]}; if(cur)blocks.push(cur); } else if(cur){ el.querySelectorAll(':scope > li').forEach(li=>cur.items.push(li.textContent.trim())); } }); const secHtml=blocks.filter(b=>b.items.length).map(b=>`<div class=lbl>${esc(b.label)}</div>`+b.items.map(it=>`<div class=ck>&#9744; ${esc(it)}</div>`).join('')).join(''); const w=window.open('','_blank'); if(!w)return; w.document.write(`<!doctype html><html><head><meta charset=utf-8><title>${esc(title)} — SOP Card</title><style>@page{margin:.5in}body{font-family:Helvetica,Arial,sans-serif;color:#111;max-width:420px;margin:0 auto}.hd{background:${brand};color:#fff;padding:16px 20px}.cat{font-size:10px;letter-spacing:2px;text-transform:uppercase;opacity:.9;font-weight:700;margin:0 0 4px}.ttl{font-size:23px;font-weight:800;margin:0;line-height:1.1}.bd{padding:16px 20px;border:1.5px solid #111;border-top:none}.lbl{font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:${brand};font-weight:800;margin:15px 0 6px}.lbl:first-child{margin-top:0}.ck{font-size:13px;line-height:1.85}.sign{font-size:13px;margin-top:16px;border-top:1px solid #111;padding-top:10px}.ft{font-size:9px;color:#999;letter-spacing:.5px;margin-top:14px;text-align:center}.pbar{position:fixed;top:10px;right:10px}.pbar button{padding:8px 14px;border:0;background:${brand};color:#fff;border-radius:6px;cursor:pointer}@media print{.pbar{display:none}}</style></head><body><div class=pbar><button onclick="window.print()">Print</button></div><div class=hd><p class=cat>${esc(T.name)}</p><p class=ttl>${esc(title)}</p></div><div class=bd>${secHtml||'<div class=ck style="color:#888">This lesson has no step-by-step list yet &mdash; add numbered steps to the lesson and this card fills in automatically.</div>'}<div class=sign>Done by: __________________&nbsp;&nbsp;Date: __________</div><div class=ft>${esc(name)} &middot; Post it at the station</div></div></body></html>`); w.document.close(); setTimeout(()=>{try{w.focus();w.print();}catch(e){}},400); };
window.go=go; window.markDone=markDone; window.undo=undo;
try{ sb.auth.onAuthStateChange(function(ev){ if(ev==='PASSWORD_RECOVERY'){ state.recovery=true; renderSetPassword(); } }); }catch(e){}
boot();
