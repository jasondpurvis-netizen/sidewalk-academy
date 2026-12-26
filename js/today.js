
function isoDate(d){ const x=new Date(d); return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0'); }
function weekStart(d){ const x=new Date(d); const off=(x.getDay()+6)%7; x.setDate(x.getDate()-off); x.setHours(0,0,0,0); return x; }
function fmtDay(d){ return new Date(d).toLocaleDateString(undefined,{weekday:'short',month:'numeric',day:'numeric'}); }
function parseClock(t){ if(!t)return null; t=String(t).trim().toLowerCase(); let ap=null; if(/am|a$/.test(t))ap='a'; if(/pm|p$/.test(t))ap='p'; t=t.replace(/[ap]m?$/,'').trim(); let parts=t.split(':'); let hh=parseInt(parts[0]); let mm=parseInt(parts[1]||'0'); if(isNaN(hh))return null; if(ap==='p'&&hh<12)hh+=12; if(ap==='a'&&hh===12)hh=0; return hh+(mm||0)/60; }
/* Paid hours, which is not the same as the length of the shift. An eight-hour shift with
   a half-hour unpaid break is seven and a half paid hours, and every labour figure in the
   app -- weekly cost, percentage of sales, the forty-hour overtime line -- runs off this
   one function. Shifts with no break recorded are unchanged. */
function shiftHours(s){ const a=parseClock(s.start_time),b=parseClock(s.end_time); if(a==null||b==null)return 0; let d=b-a; if(d<0)d+=24; const br=(+((s&&s.break_min)||0))/60; return Math.max(0, d-br); }
function fmtClock(t){ const v=parseClock(t); if(v==null)return esc(t||''); let hh=Math.floor(v),mm=Math.round((v-hh)*60); const ap=hh>=12?'p':'a'; let h12=hh%12||12; return h12+(mm?':'+String(mm).padStart(2,'0'):'')+ap; }
function money(n){ return '$'+(Math.round(n*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2}); }
async function vSchedule(v){
  /* Out of the menu is not the same as closed: a saved link or an old notification still
     opened this for anyone. Same rule as every other page -- no access, back to Today. */
  if(!canSee('schedule')){ go('today'); return; }
  const isAdmin=state.profile&&state.profile.role==='admin';
  let stab=state.ctx.stab||'schedule';   // reassigned below when an old availability/timeoff link arrives
  setTitle('Operations', myRank()>=3?'Scheduling, team & the daily log — one place':'Your shifts, your availability and time off');
  const _w=document.querySelector('.wrap'); if(_w) _w.style.maxWidth='1180px';
  /* Reports is not in the tab bar. Every figure on it -- hours, labour cost, labour
     percentage -- is already on the Schedule tab, and last year already sits under each
     day of the grid, which is where it is useful because that is where you are deciding.
     The page still works and can be pinned; it just no longer costs a tab. */
  const TABS=[['schedule','Schedule',1],['team','Who\u2019s working',3],['whenwork','When people can work',1],['pool','Shift swaps',1],['rules','Staffing rules',5]];
  /* Old links -- saved pages, and the notifications sent when somebody asks for time off
     or an availability change -- still say availability/timeoff. Send them to the tab
     that now answers both rather than dropping them on the schedule. */
  if(stab==='availability'||stab==='timeoff') stab='whenwork';
  const tabs=TABS.filter(t=>myRank()>=t[2]); const allowed=new Set(tabs.map(t=>t[0])); const useTab=(allowed.has(stab)||(stab==='reports'&&myRank()>=3))?stab:'schedule';
  v.innerHTML=`<div class="schtabs">`+tabs.map(t=>`<button class="schtab${useTab===t[0]?' on':''}" onclick="schGo('${t[0]}')">${t[1]}</button>`).join('')+`</div><div id="schbody"><div class="muted">Loading…</div></div>`;
  const body=document.getElementById('schbody');
  /* The footer below used to be appended and then wiped when the board finished drawing. */
  const _tok=(window._schTabTok=(window._schTabTok||0)+1);
  try{ await ({schedule:schBoard, team:schTeam, whenwork:schWhenWork, availability:schWhenWork, timeoff:schWhenWork, pool:schPool, reports:schReports, rules:schBoard}[useTab]||schBoard)(body); } finally { }
  if(_tok!==window._schTabTok || !document.body.contains(body)) return;
  /* Taking Reports off the tab bar should not make it unreachable -- the printable
     week totals still have their use at month end. One quiet line under the schedule
     rather than a permanent tab. */
  if(useTab==='schedule' && myRank()>=3){
    const _f=document.createElement('div');
    _f.className='faint';
    _f.style.cssText='font-size:12.5px;text-align:center;margin:18px 0 4px';
    _f.innerHTML='Need the week on paper? <a href="#" onclick="schGo(\'reports\');return false" style="color:var(--brand)">Week totals &amp; print</a>';
    body.appendChild(_f);
  }
}
window.schGo=function(t){ state.ctx.stab=t; try{ localStorage.setItem('sw_nav',JSON.stringify({p:state.page,c:state.ctx})); }catch(e){} vSchedule(document.getElementById('view')); };
window.startSchedTour=function(){
  window._tour=[
    {el:'schRhythm',title:'The weekly rhythm',text:'Making a schedule is five simple steps, always in the same order. This bar up top shows which step you’re on.'},
    {el:'schWeekNav',title:'1 · Pick the week',text:'Use the arrows to land on the week you are building. “Today” jumps back to this week.'},
    {el:'schAutoDraft',title:'2 · Copy a week',text:'Most weeks look like the last one. Copy week drops a past week onto this one. Auto-draft, beside it, builds a week for you once your staffing rules are set.'},
    {el:'schSales',title:'3 · Enter sales',text:'Put in what you expect to sell each day. The schedule then shows labor as a % of sales while you build, so you can see a heavy day before you publish it.'},
    {el:'schRhythm',title:'4 · Adjust shifts',text:'Tap a shift to change it, or an empty square to add one. Anything worth a look, like overtime or a time-off conflict, shows above the grid.'},
    {el:'schPublish',title:'5 · Publish',text:'When it looks right, Publish shows the week to your team. That is the whole loop.'}
  ];
  window._tourI=0; window._tourShow();
};
window._tourShow=function(){
  var old=document.getElementById('tourOv'); if(old)old.remove();
  var st=window._tour||[]; var s=st[window._tourI]; if(!s){ window._tourEnd(); return; }
  var el=document.getElementById(s.el); var r=null;
  if(el){ try{ el.scrollIntoView({block:'center'}); }catch(e){} r=el.getBoundingClientRect(); }
  var ring; if(r){ ring='<div style="position:fixed;z-index:9998;border:3px solid var(--brand);border-radius:12px;top:'+(r.top-5)+'px;left:'+(r.left-5)+'px;width:'+(r.width+10)+'px;height:'+(r.height+10)+'px;box-shadow:0 0 0 4000px rgba(20,30,35,.55);pointer-events:none"></div>'; } else { ring='<div style="position:fixed;inset:0;background:rgba(20,30,35,.55);z-index:9998"></div>'; }
  var bw=312, boxTop, boxLeft;
  if(r){ boxTop=(r.bottom < window.innerHeight-235)?(r.bottom+14):Math.max(14,r.top-235); boxLeft=Math.min(Math.max(12,r.left), window.innerWidth-bw-12); }
  else { boxTop=Math.max(20,window.innerHeight/2-120); boxLeft=Math.max(12,window.innerWidth/2-bw/2); }
  var last=window._tourI===st.length-1;
  var box='<div style="position:fixed;z-index:10000;width:'+bw+'px;max-width:92vw;background:var(--card);border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.34);padding:17px 19px;top:'+boxTop+'px;left:'+boxLeft+'px"><div style="font-weight:800;font-size:15.5px;color:var(--ink)">'+s.title+'</div><div class="faint" style="font-size:14px;margin-top:7px;line-height:1.55">'+s.text+'</div><div style="display:flex;justify-content:space-between;align-items:center;margin-top:15px"><span class="faint" style="font-size:12.5px">'+(window._tourI+1)+' of '+st.length+'</span><div style="display:flex;gap:7px"><button class="btn" style="width:auto;padding:6px 11px;font-size:12.5px" onclick="window._tourEnd()">Skip tour</button>'+(window._tourI>0?'<button class="btn" style="width:auto;padding:6px 11px;font-size:12.5px" onclick="window._tourNav(-1)">Back</button>':'')+'<button class="btn pri" style="width:auto;padding:6px 13px;font-size:12.5px" onclick="'+(last?'window._tourEnd()':'window._tourNav(1)')+'">'+(last?'Got it':'Next')+'</button></div></div></div>';
  var ov=document.createElement('div'); ov.id='tourOv'; ov.style.cssText='position:fixed;inset:0;z-index:9997'; ov.innerHTML=ring+box; document.body.appendChild(ov);
};
window._tourNav=function(d){ window._tourI=(window._tourI||0)+d; if(window._tourI<0)window._tourI=0; window._tourShow(); };
window._tourEnd=function(){ var o=document.getElementById('tourOv'); if(o)o.remove(); try{localStorage.setItem('sw_schedtour','1');}catch(e){} };
/* ---------- Positions: single source of truth (stored as day_items kind='pos') ---------- */
const POS_ORDER=['OJR','Owner','GM','Manager','Asst. Manager','Supervisor','Trainer','Trainee','Team Member','Unassigned'];
const POS_COL={OJR:'#DC2626',Owner:'#7C3AED',GM:'#6D28D9',Manager:'#2563EB',Supervisor:'#0D9488',Trainer:'#0891B2',Trainee:'#D97706','Team Member':'#64748B',Unassigned:'#94A3B8'};
const POS_PICK=['Owner','GM','Manager','Asst. Manager','Supervisor','Trainer','Trainee','Team Member','Unassigned']; // OJR is a per-day designation, not a stored position
/* Scheduling law rules by jurisdiction — feeds auto-draft flags + time clock. Home store = AZ (minimal, no nagging). Full set for selling to CA/Seattle/NYC owners. Not legal advice. */
const LAW_RULES={"US":{"meal_after_hrs":null,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":null,"advance_notice_days":null},"AZ":{"meal_after_hrs":null,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":null,"advance_notice_days":null},"CA":{"meal_after_hrs":5,"ot_daily_hrs":8,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":null,"advance_notice_days":null},"OR":{"meal_after_hrs":6,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":10,"advance_notice_days":14},"Seattle":{"meal_after_hrs":5,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":10,"advance_notice_days":14},"NYC":{"meal_after_hrs":6,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":11,"advance_notice_days":14},"Chicago":{"meal_after_hrs":7.5,"ot_daily_hrs":null,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":10,"advance_notice_days":14},"LA":{"meal_after_hrs":5,"ot_daily_hrs":8,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":10,"advance_notice_days":null},"SF":{"meal_after_hrs":5,"ot_daily_hrs":8,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":null,"advance_notice_days":14},"Emeryville":{"meal_after_hrs":5,"ot_daily_hrs":8,"ot_weekly_hrs":40,"min_rest_between_shifts_hrs":11,"advance_notice_days":14}};