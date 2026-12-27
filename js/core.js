
/* A stamp so any device can say which version it is actually running. Three times now a
   phone and a laptop on the same address have disagreed about what the app looks like,
   and there was no way to tell them apart except by describing the screen. */
const BUILD = '2026-12-27-3';
window.BUILD = BUILD;
const SUPABASE_URL = "https://wjqcnxnwjqmuzrandgea.supabase.co";
const SUPABASE_KEY = "sb_publishable_DQZclfAnv_MYQJLGcOdzdw_g4vMCiSC";
let __RECOVERY_HASH = (typeof location!=='undefined' && location.hash) ? location.hash : '';
let __RECOVERY_SEARCH = (typeof location!=='undefined' && location.search) ? location.search : '';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false, flowType: 'implicit', persistSession: true, autoRefreshToken: true } });

/* ---------- Make sure the app is not running last week's code ----------
   Everything the page loads is versioned, so the only way to be stale is for the page
   itself to be stale -- which is exactly what happens to an app saved to a home screen:
   its own cache, no address bar, no obvious way to force a reload. version.txt is the
   truth. If it disagrees with what is running, reload once, quietly. The session flag
   stops it looping if a deploy is halfway out and the two disagree for a moment. */
(function(){
  setTimeout(async function(){
    try{
      const r = await fetch('/version.txt?t=' + Date.now(), { cache: 'no-store' });
      if(!r.ok) return;
      const live = (await r.text()).trim();
      if(!live || live === BUILD) { try{ sessionStorage.removeItem('sw_reloaded'); }catch(e){} return; }
      if(sessionStorage.getItem('sw_reloaded') === live) return;
      sessionStorage.setItem('sw_reloaded', live);
      location.reload();
    }catch(e){}
  }, 1500);
})();

/* ---------- When a read fails, say so instead of showing an empty list ----------
   A signed-out or expired session makes every read come back "permission denied", and
   because each screen renders whatever it got, that arrives as a page saying "Nothing on
   the list". Which is indistinguishable from your data being deleted, and is exactly how
   somebody concludes the app lost their work. Writes have been intercepted for a while;
   reads never were.

   One hook on fetch covers every read in the app rather than a hundred call sites. Only
   the data endpoints count -- a failed sign-in is a 400 on the auth endpoint and is
   somebody's password, not a lost session. */
(function(){
  const _f = window.fetch;
  let shown = false;
  window._readFailBanner = function(kind){
    if(shown) return; shown = true;
    let el = document.getElementById('readFailBar');
    if(!el){ el = document.createElement('div'); el.id = 'readFailBar'; document.body.appendChild(el); }
    el.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:10080;display:flex;align-items:center;'
      + 'justify-content:center;gap:12px;flex-wrap:wrap;padding:12px 16px;font-size:14px;font-weight:560;'
      + 'background:#FBECEA;color:#8A2C1A;border-bottom:1px solid #E6BFB6;'
      + 'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
    el.innerHTML = '<span>' + (kind === 'auth'
        ? 'You have been signed out, so nothing can load. <b>Your data is safe.</b>'
        : 'Something did not load. What you can see may be incomplete.')
      + '</span><button style="border:1px solid #C98C7C;background:#fff;color:#8A2C1A;border-radius:8px;'
      + 'padding:7px 15px;font-size:13.5px;font-weight:620;cursor:pointer;font-family:inherit" '
      + 'onclick="location.reload()">' + (kind === 'auth' ? 'Sign in again' : 'Reload') + '</button>';
  };
  window.fetch = function(){
    const args = arguments;
    const url = (typeof args[0] === 'string') ? args[0] : ((args[0] && args[0].url) || '');
    return _f.apply(this, args).then(function(res){
      try{
        if(url.indexOf(SUPABASE_URL + '/rest/') === 0 || url.indexOf(SUPABASE_URL + '/storage/') === 0){
          if(res.status === 401) window._readFailBanner('auth');
          else if(res.status >= 500) window._readFailBanner('server');
        }
      }catch(e){}
      return res;
    });
  };
})();
/* ---------- Never let a save fail in silence ----------
   Most write calls in this app don't check .error, so a failed save used to vanish with no sign
   (that's how a permissions change could look saved and not be). This wraps every insert/update/
   upsert/delete so ANY failure raises a visible notice, whether or not the caller checks. Callers
   that do handle the error still get the normal result object, so nothing else changes. */
(function(){
  try{
    var WRITE_OPS=['insert','update','upsert','delete'];
    var _from=sb.from.bind(sb);
    sb.from=function(table){
      var qb=_from(table);
      WRITE_OPS.forEach(function(op){
        var orig=qb[op];
        if(typeof orig!=='function') return;
        qb[op]=function(){
          var res=orig.apply(qb,arguments);
          try{
            if(res && typeof res.then==='function'){
              var _then=res.then.bind(res);
              res.then=function(ok,bad){
                return _then(function(r){
                  try{ if(r && r.error) window._writeFailed(table,op,r.error); }catch(e){}
                  return ok?ok(r):r;
                },bad);
              };
            }
          }catch(e){}
          return res;
        };
      });
      return qb;
    };
  }catch(e){}
})();
/* ---------- Never let a LOAD fail in silence ----------
   The guard above covers saves. Reads had no equivalent: 142 places in this file do
   `data || []`, so a query that fails returns nothing and the screen renders as though
   the answer were genuinely empty. "No one scheduled today" and "the schedule failed to
   load" looked identical -- which is exactly the kind of thing a manager acts on wrongly.
   Note this only fires on real failures (network, permissions, bad query). Row-level
   security filtering rows out is NOT an error, so ordinary empty results stay quiet. */
(function(){
  try{
    var _from2=sb.from.bind(sb);
    sb.from=function(table){
      var qb=_from2(table);
      var origSel=qb.select;
      if(typeof origSel==='function'){
        qb.select=function(){
          var fb=origSel.apply(qb,arguments);
          try{
            if(fb && typeof fb.then==='function' && !fb.__readGuarded){
              fb.__readGuarded=true;
              var _then=fb.then.bind(fb);
              fb.then=function(ok,bad){
                return _then(function(r){
                  try{ if(r && r.error) window._readFailed(table,r.error); }catch(e){}
                  return ok?ok(r):r;
                },bad);
              };
            }
          }catch(e){}
          return fb;
        };
      }
      return qb;
    };
  }catch(e){}
})();
window._readFailed=function(table,err){
  /* A question asked on purpose ("is this column here yet?") is not a failed load. */
  if(window._probing) return;
  var msg=(err&&err.message)||'Unknown error';
  var key='r|'+table+'|'+msg;
  window._rfSeen=window._rfSeen||{};
  var now=Date.now(); if(window._rfSeen[key] && now-window._rfSeen[key]<8000) return;
  window._rfSeen[key]=now;
  try{ console.error('Load failed on '+table+': '+msg); }catch(e){}
  var box=document.getElementById('rfBar');
  if(!box){ box=document.createElement('div'); box.id='rfBar'; document.body.appendChild(box); }
  box.style.cssText='position:fixed;left:14px;right:14px;top:14px;z-index:10040;background:#78350F;color:#fff;border-radius:12px;padding:12px 15px;box-shadow:0 8px 30px rgba(0,0,0,.3);display:flex;gap:11px;align-items:flex-start;max-width:520px;margin:0 auto';
  box.innerHTML='<i class="ti ti-cloud-off" style="font-size:18px;flex:none;margin-top:1px"></i>'
    +'<div style="flex:1;min-width:0"><div style="font-weight:800;font-size:14px;margin-bottom:2px">Some of this page didn\'t load</div>'
    +'<div style="font-size:12.5px;line-height:1.5;opacity:.95;word-break:break-word">'+esc(msg)+'</div>'
    +'<div style="font-size:12.5px;opacity:.75;margin-top:4px">'+esc(table)+'. What you see may be incomplete &mdash; reload before acting on it.</div></div>'
    +'<button onclick="var b=document.getElementById(\'rfBar\');if(b)b.remove()" style="border:none;background:transparent;color:#fff;font-size:18px;cursor:pointer;line-height:1;flex:none">&times;</button>';
  clearTimeout(window._rfTmr); window._rfTmr=setTimeout(function(){ var b=document.getElementById('rfBar'); if(b) b.remove(); }, 12000);
};
/* ---------- Replace a whole settings record without risking the old one ----------
   Several settings in this app are stored as a single day_items row holding a JSON blob:
   permissions, channel definitions, coverage rules, CostSmart config, station list.
   Saving one meant "delete every row of this kind, then insert the new one". If the
   insert failed after the delete committed, the entire setting was erased -- all
   permissions gone, all channels gone -- and the user saw only "Could not save".
   This snapshots first and puts the old rows back when the insert fails. */
window._replaceKind = async function(kind, rows){
  const snap = await sb.from('day_items').select('*').eq('kind', kind);
  if(snap.error) return {ok:false, stage:'read', error:snap.error, restored:true};
  const prior = snap.data || [];
  const del = await sb.from('day_items').delete().eq('kind', kind);
  if(del.error) return {ok:false, stage:'clear', error:del.error, restored:true};
  const list = Array.isArray(rows) ? rows : (rows ? [rows] : []);
  if(list.length){
    const ins = await sb.from('day_items').insert(list);
    if(ins.error){
      let restored = !prior.length;
      if(prior.length){ const rb = await sb.from('day_items').insert(prior); restored = !rb.error; }
      return {ok:false, stage:'save', error:ins.error, restored:restored};
    }
  }
  return {ok:true};
};
window._replaceMsg = function(r){
  const why = (r.error && r.error.message) || 'unknown error';
  if(r.stage !== 'save') return 'Could not save: ' + why + ' \u2014 nothing was changed.';
  return 'Could not save: ' + why + (r.restored
    ? ' \u2014 your previous settings were put back.'
    : ' \u2014 IMPORTANT: the previous settings could not be restored either. Check them before relying on this.');
};
window._writeFailed=function(table,op,err){
  var msg=(err&&err.message)||'Unknown error';
  var key=table+'|'+op+'|'+msg;
  window._wfSeen=window._wfSeen||{};
  var now=Date.now(); if(window._wfSeen[key] && now-window._wfSeen[key]<6000) return; // don't stack duplicates
  window._wfSeen[key]=now;
  try{ console.error('Write failed on '+table+'.'+op+': '+msg); }catch(e){}
  var box=document.getElementById('wfBar');
  if(!box){ box=document.createElement('div'); box.id='wfBar'; document.body.appendChild(box); }
  box.style.cssText='position:fixed;left:14px;right:14px;bottom:14px;z-index:10050;background:#7F1D1D;color:#fff;border-radius:12px;padding:13px 15px;box-shadow:0 8px 30px rgba(0,0,0,.3);display:flex;gap:11px;align-items:flex-start;max-width:520px;margin:0 auto';
  box.innerHTML='<i class="ti ti-alert-triangle" style="font-size:18px;flex:none;margin-top:1px"></i>'
    +'<div style="flex:1;min-width:0"><div style="font-weight:800;font-size:14px;margin-bottom:2px">That didn\'t save</div>'
    +'<div style="font-size:12.5px;line-height:1.5;opacity:.95;word-break:break-word">'+esc(msg)+'</div>'
    +'<div style="font-size:12.5px;opacity:.75;margin-top:4px">'+esc(table)+' &middot; '+esc(op)+'. Your change was not stored, so try again.</div></div>'
    +'<button onclick="var b=document.getElementById(\'wfBar\');if(b)b.remove()" style="border:none;background:transparent;color:#fff;font-size:18px;cursor:pointer;line-height:1;flex:none">&times;</button>';
  clearTimeout(window._wfTimer); window._wfTimer=setTimeout(function(){ var b=document.getElementById('wfBar'); if(b)b.remove(); },12000);
};

const root = document.getElementById("root");
let state = { user:null, profile:null, tracks:[], lessons:{}, progress:new Set(), responses:{}, settings:{}, glossary:[], assignments:[], page:"home", ctx:{}, authMode:"in", busy:false };
function hexRgb(h){ h=(h||'').replace('#',''); if(h.length===3)h=h.split('').map(c=>c+c).join(''); const n=parseInt(h||'C04A28',16)||12602920; return {r:(n>>16)&255,g:(n>>8)&255,b:n&255}; }
/* ---------- The icon a phone puts on the home screen ----------
   Saved to a home screen, the app arrived as a grey screenshot called "Academy". Every
   restaurant sets a name, a logo and a brand colour already, so there is nothing to ask
   for -- draw the icon from what they have. iOS wants a real raster image for
   apple-touch-icon, so the fallback is painted on a canvas and exported as a PNG rather
   than handed over as an SVG it would ignore.

   One thing worth knowing: iOS copies the icon at the moment somebody adds the app, and
   never looks again. Change the logo afterwards and existing home screens keep the old
   one until they remove it and add it back. */
function _iconLetter(name, brand){
  const c=document.createElement('canvas'); c.width=c.height=180;
  const x=c.getContext('2d');
  /* Edge to edge, square. Rounding the corners here left them transparent, and iOS
     composites transparency onto black before applying its own rounded mask -- which is
     how a teal icon arrives on a phone looking like a black one. The phone does the
     rounding; the icon just has to fill the square. */
  x.fillStyle=brand||'#4A9CAD';
  x.fillRect(0,0,180,180);
  x.fillStyle='#fff';
  x.font='700 96px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif';
  x.textAlign='center'; x.textBaseline='middle';
  x.fillText(String(name||'A').trim().charAt(0).toUpperCase(), 90, 98);
  return c.toDataURL('image/png');
}
function _iconFromLogo(url, brand){
  /* An uploaded logo is usually transparent and rarely square, so it gets centred on the
     brand colour rather than stretched. If the image cannot be read back off the canvas
     -- a cross-origin logo without the right headers -- fall back to the letter. */
  return new Promise(function(resolve){
    if(!url){ resolve(null); return; }
    const img=new Image(); img.crossOrigin='anonymous';
    img.onload=function(){
      try{
        const c=document.createElement('canvas'); c.width=c.height=180;
        const x=c.getContext('2d');
        x.fillStyle=brand||'#4A9CAD';
        x.fillRect(0,0,180,180);
        const pad=26, box=180-pad*2;
        const sc=Math.min(box/img.width, box/img.height);
        const w=img.width*sc, h=img.height*sc;
        x.drawImage(img, (180-w)/2, (180-h)/2, w, h);
        resolve(c.toDataURL('image/png'));
      }catch(e){ resolve(null); }
    };
    img.onerror=function(){ resolve(null); };
    img.src=url;
  });
}
window._appIconUrl=null;
async function applyAppIdentity(){
  try{
    const st=state.settings||{};
    const name=st.academy_name||DEFAULT_NAME;
    const brand=st.brand_color||DEFAULT_BRAND;
    /* A restaurant that has not changed anything keeps the crisp file shipped with the app.
       Redrawing the default logo onto a canvas only makes it slightly worse, and the file
       is the one Safari can actually see when somebody adds the app. */
    /* A restaurant that has uploaded its own logo gets its own icon. One that has not keeps
       the product's mark -- this is Heard, not one restaurant's app, and the default should
       say so.

       This deliberately keeps the product mark even for a restaurant that has uploaded a
       logo. A logo drawn for a sign or a cup does not survive being shrunk to the size of
       a fingernail, and the home screen is the one place the product needs a name. When
       somebody actually wants their own mark there, that should be a choice they make in
       Settings, not something inferred from whether they happened to upload a picture.

       The previous test compared the stored logo against the default constant and looked
       equivalent. It was not: the stored copy is 10,366 characters where the constant is
       281. So every restaurant counted as customised, and the mark was quietly replaced. */
    const _stock = true;
    if(_stock){ const t=document.getElementById('mAppTitle'); if(t) t.setAttribute('content',name); document.title=name; return; }
    const icon=(await _iconFromLogo(st.logo_url, brand)) || _iconLetter(name, brand);
    window._appIconUrl=icon;
    /* Created rather than filled in: a <link> that exists with no destination is a
       request the phone still makes, and it gets the page back instead of a picture. */
    const link=(id,rel,href,type)=>{
      let el=document.getElementById(id);
      if(!el){ el=document.createElement('link'); el.id=id; el.rel=rel; document.head.appendChild(el); }
      if(type) el.type=type;
      el.href=href;
    };
    link('lAppIcon','apple-touch-icon',icon);
    link('lFavicon','icon',icon,'image/png');
    const set=(id,attr,val)=>{ const el=document.getElementById(id); if(el) el.setAttribute(attr,val); };
    set('mAppTitle','content',name);
    set('mTheme','content',brand);
    document.title=name;
    /* Android and desktop Chrome read the manifest instead. Built here rather than shipped
       as a file, because the name and colour differ for every restaurant. */
    const man={ name:name, short_name:name.length>12?name.slice(0,12).trim():name,
      start_url:location.origin+'/', scope:'/', display:'standalone',
      background_color:'#FFFFFF', theme_color:brand,
      icons:[{src:icon, sizes:'180x180', type:'image/png', purpose:'any'}] };
    const blob=new Blob([JSON.stringify(man)],{type:'application/manifest+json'});
    if(window._manUrl){ try{ URL.revokeObjectURL(window._manUrl); }catch(e){} }
    window._manUrl=URL.createObjectURL(blob);
    link('lManifest','manifest',window._manUrl);
  }catch(e){}
}
window.applyAppIdentity=applyAppIdentity;
/* Deferred a tick on purpose: DEFAULT_NAME and DEFAULT_BRAND are declared further down
   this file, and calling straight away would reach them before they exist. */
setTimeout(function(){ try{ applyAppIdentity(); }catch(e){} }, 0);
function applyBrand(color){ if(!color) return; const {r,g,b}=hexRgb(color); const s=document.documentElement.style; s.setProperty('--brand',color); s.setProperty('--brand-soft',`rgba(${r},${g},${b},0.10)`); s.setProperty('--brand-line',`rgba(${r},${g},${b},0.30)`); const dk=c=>Math.round(c*0.62), lt=c=>Math.round(c+(255-c)*0.42); s.setProperty('--tealmid',color); s.setProperty('--tealdark',`rgb(${dk(r)},${dk(g)},${dk(b)})`); s.setProperty('--teallite',`rgb(${lt(r)},${lt(g)},${lt(b)})`); }
const STALL_DAYS=5;
/* The tenant that existed before tenants did. Referenced in exactly one place -- the
   legacy branding fallback in loadSettings -- so it is a named constant rather than a
   magic string buried in a condition. */
const LEGACY_TENANT='11111111-1111-1111-1111-111111111111';
const DEFAULT_BRAND='#4A9CAD';
const DEFAULT_NAME='Sidewalk Academy';
const DEFAULT_LOGO="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='50' r='50' fill='%234A9CAD'/%3E%3Ctext x='50' y='71' font-family='Georgia,serif' font-style='italic' font-size='60' fill='white' text-anchor='middle'%3ES%3C/text%3E%3C/svg%3E";
/* `settings` is a single global row, id=1, from before this was a multi-tenant product.
   Every tenant was reading it and then having a few fields overridden, so any column not
   explicitly overridden bled across restaurants -- including `join_code`, which is the only
   gate on staff signup. A second restaurant would have inherited Sidewalk's code and been
   able to add themselves to Sidewalk's team.

   Per-restaurant values live in `tenants`, which is RLS-scoped and already written
   correctly. So: a tenant reads its own row and nothing else. The global row is read only
   for Sidewalk, whose branding predates the tenants table and still lives there. That is
   the last thing the hardcoded id does, and it can go once Sidewalk's tenant row is
   filled in. */
async function loadSettings(){
  const _isSW=!!(state.profile && state.profile.tenant_id===LEGACY_TENANT);
  const _hasTenant=!!(state.profile && state.profile.tenant_id);
  let s={};
  if(_isSW || !_hasTenant){ const { data } = await sb.from('settings').select('*').eq('id',1).maybeSingle(); s=data||{}; }
  const data=_isSW? s : null;
  /* Which restaurants this person belongs to. One is the normal case and the switcher
     stays hidden; two or more and they get to choose which one they are looking at. */
  try{ const _mm=await sb.from('memberships').select('tenant_id,role');
       state.memberships=(_mm&&_mm.data)||[]; }catch(e){ state.memberships=[]; }
  /* Names for the switcher. A person can only read a restaurant they belong to, so if
     the second one comes back nameless the dropdown still works -- it just says
     "Restaurant" until the read policy lets the name through. */
  window._tenantNames=window._tenantNames||{};
  if((state.memberships||[]).length>1){
    try{ const _tt=await sb.from('tenants').select('id,name,academy_name');
         (_tt.data||[]).forEach(t=>{ window._tenantNames[t.id]=t.academy_name||t.name||'Restaurant'; }); }catch(e){}
  }
  let _tn=null,_tjc=null,_tan=null,_tbc=null,_tlg=null,_tlj=null,_tof=null; if(state.profile && state.profile.tenant_id){ try{ const _tr=await sb.from('tenants').select('*').maybeSingle(); if(_tr.data){ state.tenant=_tr.data; _tn=_tr.data.name; _tjc=_tr.data.join_code; _tan=_tr.data.academy_name; _tbc=_tr.data.brand_color; _tlg=_tr.data.logo_url; _tlj=_tr.data.law_jurisdiction; _tof=_tr.data.open_floor; } }catch(e){} try{ const _su=await sb.from('subscriptions').select('*').maybeSingle(); if(_su.data) state.sub=_su.data; }catch(e){} } state.settings = Object.assign({}, s, { academy_name: _tan||_tn||(_isSW?s.academy_name:null)||DEFAULT_NAME, brand_color: _tbc||(_isSW?s.brand_color:null)||DEFAULT_BRAND, logo_url: (_tlg!=null&&_tlg!=='')?_tlg:(_isSW?(s.logo_url||(data?DEFAULT_LOGO:'')):''), join_code: _tjc||s.join_code||'', law_jurisdiction: _tlj||s.law_jurisdiction||'AZ', open_floor: _tof||s.open_floor||'05:30' }); try{ if(window._refreshBrand) window._refreshBrand(); }catch(e){} /* the name is known now; put it on screen rather than waiting for a full render */ try{ const rs=await sb.from('day_items').select('detail').eq('kind','stations').maybeSingle(); const arr=JSON.parse((rs.data&&rs.data.detail)||'[]'); if(Array.isArray(arr)) state.settings.stations=arr; }catch(e){} try{ const rp=await sb.from('day_items').select('detail').eq('kind','perms').maybeSingle(); state.perms=JSON.parse((rp.data&&rp.data.detail)||'{}'); }catch(e){ state.perms={}; } try{ const rg=await sb.from('day_items').select('title,detail').eq('kind','usergrant'); const gm={}; (rg.data||[]).forEach(x=>{ try{ const d=JSON.parse(x.detail||'{}'); if(x.title&&Array.isArray(d.pages)) gm[x.title]=d.pages; }catch(e){} }); state.grants=gm; }catch(e){ state.grants={}; }
  // explicit login-to-roster links (title = profile id, detail = roster name), for names we can't resolve on our own
  try{ const rl=await sb.from('day_items').select('title,detail').eq('kind','acctlink'); const lm={}; (rl.data||[]).forEach(x=>{ if(x.title&&x.detail) lm[x.title]=x.detail; }); window._acctLink=lm; }catch(e){ window._acctLink={}; } applyBrand(state.settings.brand_color); applyAppIdentity(); }

/* ---------- One rule, every screen: your work first, the form behind a button ----------
   Nearly every page in this app opened with an empty form -- text boxes, pickers, a row of
   name chips -- and put the thing you came to see underneath it. You visit these screens
   far more often to look at what is there than to add to it, and a page that leads with an
   empty form reads as unfinished however well the form is built. It is also the single
   most common reason software feels "busy": the first screenful is all chrome.

   This is the shared toggle so every screen does it the same way, rather than each one
   inventing its own. Consistency is most of what "finished" means. */
window.toggleAdd=function(id,on,focusId){
  const c=document.getElementById(id); if(!c) return;
  c.style.display = on ? 'block' : 'none';
  if(on){
    const f=focusId && document.getElementById(focusId);
    if(f) f.focus();
    c.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
};
/* The button that opens it. Same shape everywhere: one primary action, a quiet count
   beside it so the page says what is waiting before you have read anything. */
window.addBar=function(id,label,countText,focusId){
  return `<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">`
    + `<button class="btn pri" style="width:auto" onclick="toggleAdd('${id}',true${focusId?`,'${focusId}'`:''})"><i class="ti ti-plus"></i> ${label}</button>`
    + (countText?`<span class="faint" style="font-size:14.5px">${countText}</span>`:'')
    + `</div>`;
};
/* The card the form sits in, closed until asked for. */
window.addCard=function(id,title,inner){
  return `<div id="${id}" class="card" style="padding:16px 18px;margin-bottom:16px;display:none">`
    + `<div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:10px">`
    + `<div class="sec" style="margin:0">${title}</div>`
    + `<button onclick="toggleAdd('${id}',false)" style="border:none;background:transparent;font-size:26px;line-height:1;cursor:pointer;color:var(--muted)">&times;</button></div>`
    + inner + `</div>`;
};
function esc(s){ return (s||"").replace(/[&<>"]/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;"}[c])); }
function richBody(html){
  try{
    const d=new DOMParser().parseFromString(html,'text/html');
    [...d.body.querySelectorAll('div')].forEach(dv=>{ if(/Up Next/i.test(dv.textContent) && dv.textContent.length<240) dv.remove(); });
    [...d.body.querySelectorAll('*')].forEach(el=>{ if(el.children.length===0){ const t=(el.textContent||'').trim(); if(t.length<130 && /(·|•)\s*(Module\s*\d+|Example)\s*(·|•)/i.test(t)) el.remove(); } });
    const kids=[...d.body.children];
    // A single wrapper <div> (Hazel / new builder lessons): return it as-is.
    // Otherwise the body is a flat sequence of blocks — return ALL of it, not just the first, so nothing gets dropped.
    if(kids.length===1 && kids[0].tagName==='DIV') return kids[0].outerHTML;
    return d.body.innerHTML;
  }catch(e){ return html; }
}

/* ---------- confetti ---------- */
function confetti(big){
  const c=document.getElementById('fx'),x=c.getContext('2d');
  c.width=innerWidth;c.height=innerHeight;
  const colors=['#C04A28','#1D7A5A','#E0A33A','#3D6FB4','#C9577F']; let parts=[];
  function burst(n){ for(let i=0;i<n;i++)parts.push({x:innerWidth/2+(Math.random()-.5)*170,y:innerHeight/2-20,vx:(Math.random()-.5)*11,vy:Math.random()*-11-3,g:.16,r:Math.random()*7+3,col:colors[(Math.random()*colors.length)|0],rot:Math.random()*6,vr:(Math.random()-.5)*.5,born:0}); }
  burst(big?160:70); if(big){ setTimeout(()=>burst(120),450); setTimeout(()=>burst(110),1000); }
  const LIFE=big?280:160; let t=0;
  (function frame(){ x.clearRect(0,0,c.width,c.height); t++;
    parts.forEach(p=>{p.born++;p.vy+=p.g;p.x+=p.vx;p.y+=p.vy;p.rot+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.rot);x.globalAlpha=Math.max(0,1-p.born/LIFE);x.fillStyle=p.col;x.fillRect(-p.r/2,-p.r/2,p.r,p.r*.62);x.restore();});
    parts=parts.filter(p=>p.born<LIFE&&p.y<c.height+50);
    if(t<LIFE+70)requestAnimationFrame(frame); else x.clearRect(0,0,c.width,c.height);
  })();
}
function celebrate(title,sub,big,emoji){
  const o=document.getElementById('celebrate');
  document.getElementById('ceEmoji').textContent=emoji||'🎉';
  document.getElementById('ceTitle').textContent=title;
  document.getElementById('ceSub').textContent=sub||'';
  o.style.display='flex'; confetti(big);
  clearTimeout(window._ce); window._ce=setTimeout(()=>o.style.display='none', big?4200:1900);
}

/* ---------- data ---------- */
async function loadAll(){
  /* Eight queries, each one waiting for the last to come back, before the app could draw
     anything at all. On a phone that is eight round trips of nothing -- and it was the
     largest part of a fifteen-second blank screen on a cold start. None of them depend
     on each other. */
  const [rt, rl, rp, rr, rg, ra, rta] = await Promise.all([
    sb.from("tracks").select("*").order("position"),
    sb.from("lessons").select("*").order("position"),
    sb.from("progress").select("lesson_id"),
    sb.from("responses").select("lesson_id,text"),
    sb.from('glossary').select('*'),
    sb.from('assignments').select('*'),
    sb.from('day_items').select('title,detail').eq('kind','trackassign')
  ]);
  state.tracks = rt.data||[];
  state.lessons = {};
  (rl.data||[]).forEach(l=>{ (state.lessons[l.track_id]=state.lessons[l.track_id]||[]).push(l); });
  state.progress = new Set((rp.data||[]).map(p=>p.lesson_id));
  state.responses = {}; (rr.data||[]).forEach(r=>{ state.responses[r.lesson_id]=r.text; });
  state.glossary = rg.data||[];
  state.assignments = ra.data||[];
  try{ state.trackAssign={}; (rta.data||[]).forEach(x=>{ let d={};try{d=typeof x.detail==='string'?JSON.parse(x.detail||'{}'):(x.detail||{});}catch(e){} state.trackAssign[x.title]=Array.isArray(d)?d:((d&&d.names)||[]); }); }catch(e){ state.trackAssign={}; }
  /* The unread badge is not worth holding the app closed for. Let it arrive late and
     repaint the nav when it does. */
  loadCommunityUnread().then(function(){ try{ if(!state.user) return; const ae=document.activeElement; const typing=ae&&/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName); if(!typing && !window._dirty && state._booted && document.querySelector('.side')) renderApp(); }catch(e){} }).catch(function(){ window._communityUnread=0; });
}
// Count community posts this person hasn't read, across the channels they can see. Feeds the nav badge
// so a new message is visible the moment they open the app, instead of only inside Community.
async function loadCommunityUnread(){
  window._communityUnread=0;
  const isLeader=(state.profile&&state.profile.role==='admin')||(typeof myRank==='function'&&myRank()>=2);
  const chans=(typeof effectiveChannels==='function'?effectiveChannels():[]).filter(c=>!c.hidden && (isLeader||c.memberVisible)).map(c=>c.id);
  if(!chans.length) return;
  const [rp,rd]=await Promise.all([
    sb.from('posts').select('channel,author_id,created_at').in('channel',chans),
    sb.from('channel_reads').select('channel,last_read_at').eq('user_id',state.user.id)
  ]);
  const lastRead={}; (rd.data||[]).forEach(r=>{ lastRead[r.channel]=new Date(r.last_read_at).getTime(); });
  const byCh={}; let n=0;
  (rp.data||[]).forEach(p=>{ if(p.author_id===state.user.id) return; const t=new Date(p.created_at).getTime(); if(t>(lastRead[p.channel]||0)){ n++; byCh[p.channel]=(byCh[p.channel]||0)+1; } });
  window._communityUnread=n;
  const labels={}; (typeof effectiveChannels==='function'?effectiveChannels():[]).forEach(c=>labels[c.id]=c.label);
  window._communityDigest=Object.keys(byCh).map(id=>({id, label:labels[id]||id, count:byCh[id]})).sort((a,b)=>b.count-a.count);
}
// One compact, tappable line for the Today page. Empty when nothing's unread, so a caught-up day stays clean.
function communityDigestCard(){
  const tot=window._communityUnread||0; const by=window._communityDigest||[];
  if(!tot||!by.length) return '';
  const parts=by.slice(0,4).map(c=>esc(c.label)+' ('+c.count+')').join(', ');
  return `<div class="card" style="padding:11px 15px;margin-bottom:14px;display:flex;align-items:center;gap:11px;cursor:pointer" onclick="go('community')"><div style="width:32px;height:32px;border-radius:8px;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center;flex-shrink:0"><i class="ti ti-messages" style="font-size:18px"></i></div><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14px">${tot} new in Community</div><div class="faint" style="font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${parts}</div></div><i class="ti ti-chevron-right" style="color:var(--muted);flex-shrink:0"></i></div>`;
}
async function saveResponse(lid, text){
  let r; try{ r=await sb.from("responses").upsert({ user_id:state.user.id, lesson_id:lid, text, updated_at:new Date().toISOString() }); }catch(e){ r={error:e}; }
  if(r&&r.error) return false;
  state.responses[lid]=text; return true;
}
window.saveJournal = async function(lid){
  const ta=document.getElementById('jr'); if(!ta) return;
  const _ok=await saveResponse(lid, ta.value);
  const m=document.getElementById('jrmsg'); if(_ok===false){ if(m){ m.textContent='Not saved — check your connection and try again.'; } return; } if(m){ m.textContent='Saved ✓'; setTimeout(()=>{ if(m) m.textContent=''; }, 2500); }
};
async function ensureProfile(){
  /* A dropped connection here used to look like "this person has no profile", and an
     existing member of staff was shown the set-up-a-restaurant screen. A failed read is
     a failed read: say so and let them try again. */
  let data=null, error=null;
  for(let i=0;i<2 && !data;i++){ try{ const r=await sb.from("profiles").select("*").eq("id", state.user.id).maybeSingle(); data=r.data; error=r.error; }catch(e){ error=e; } if(!error) break; await new Promise(function(x){ setTimeout(x,900); }); }
  if(data){ state.profile=data; return; }
  if(error){ state.profile=null; window._profileLoadFailed=true; return; }
  const name = (window._pendingName||'').trim() || state.user.email.split("@")[0];
  const ins=await sb.from("profiles").insert({ id:state.user.id, name, role:"team", title:"Team member" });
  if(ins&&ins.error){ state.profile=null; window._profileLoadFailed=true; return; }
  state.profile = { id:state.user.id, name, role:"team", title:"Team member" };
}
function trackLessons(tid){ return state.lessons[tid]||[]; }
function visibleTracks(){ const admin=state.profile&&state.profile.role==='admin'; const rn=(typeof myRosterName==='function')?myRosterName():''; const ln=(state.profile&&state.profile.name)||''; const isLeader=admin||(typeof myRank==='function'&&myRank()>=2); const ta=state.trackAssign||{}; return state.tracks.filter(t=>{ if(admin) return true; const names=ta[t.id]; if(names&&names.length) return names.indexOf(rn)>=0 || names.indexOf(ln)>=0; /* assigned by roster name, but people log in with a short name */ const aud=(t.audience||'all'); if(aud==='admin') return isLeader; /* "Leaders only" means leaders, not just the owner */ return true; }); }
function isDone(lid){ return state.progress.has(lid); }
function trackPct(tid){ const ls=trackLessons(tid); const d=ls.filter(l=>isDone(l.id)).length; return ls.length?Math.round(d/ls.length*100):0; }
function trackDone(tid){ const ls=trackLessons(tid); return ls.length>0 && ls.every(l=>isDone(l.id)); }
async function markDone(tid,lid){
  if(window._mdBusy) return; window._mdBusy=true;
  let _r; try{ _r=await sb.from("progress").upsert({ user_id:state.user.id, lesson_id:lid, at:new Date().toISOString() }); }catch(e){ _r={error:e}; } window._mdBusy=false;
  /* The confetti used to go off before the save, and whether or not it worked. */
  if(_r&&_r.error){ alert('That did not save, so the lesson is not marked complete yet. Check your connection and tap it again.'); return; }
  state.progress.add(lid);
  const t=state.tracks.find(x=>x.id===tid)||{cert:'',name:''};
  if(trackDone(tid)) celebrate(`${t.cert} certified!`, `${state.profile.name} finished ${t.name}.`, true, '🏆');
  else celebrate('Lesson complete','',false,'✓');
  vLesson(document.getElementById('view'));
  const nb=document.getElementById('nextbtn'); if(nb) nb.scrollIntoView({behavior:'smooth',block:'center'});
}
async function undo(lid){ state.progress.delete(lid); await sb.from("progress").delete().eq("user_id",state.user.id).eq("lesson_id",lid); render(); }

/* ---------- nav ---------- */
/* A name inside a single-quoted onclick. JSON.stringify alone left the apostrophe in
   O'Brien free to end the attribute, and every button for that person went dead. */
function _jq(v){ return JSON.stringify(v==null?'':v).replace(/&/g,'&amp;').replace(/'/g,'&#39;').replace(/</g,'&lt;'); }
function go(page,ctx){ if(window._dirty){ if(!confirm('You have unsaved changes'+(window._dirty.label?' in '+window._dirty.label:'')+'.\n\nLeave without saving?')) return; window.clearDirty(); } try{const _n=document.querySelector('.side .nav'),_s=document.querySelector('.side'); window._navScroll=(_n&&_n.scrollTop)||0; window._sideScroll=(_s&&_s.scrollTop)||0;}catch(e){} state.page=page; state.ctx=ctx||{}; try{ history.pushState({p:page,c:state.ctx},''); localStorage.setItem('sw_nav',JSON.stringify({p:page,c:state.ctx})); }catch(e){} scrollTo(0,0); render(); }



window.addEventListener('popstate',function(e){ if(!state.user) return; if(e.state&&e.state.p){ state.page=e.state.p; state.ctx=e.state.c||{}; } else { state.page='home'; state.ctx={}; } scrollTo(0,0); render(); });
/* Signing out used to leave the last person's page, preview mode and loaded data in the
   tab for whoever signed in next on a shared tablet. Start clean. */
async function signOut(){ try{ const r=await sb.auth.signOut(); if(r&&r.error) await sb.auth.signOut({scope:'local'}); }catch(e){ try{ await sb.auth.signOut({scope:'local'}); }catch(_){} } try{ localStorage.removeItem('sw_nav'); localStorage.removeItem('sched_wk'); }catch(e){} state.user=null; state.profile=null; try{ location.replace(location.pathname); }catch(e){ render(); } }

/* ---------- render ---------- */
function render(){ state.user ? renderApp() : renderAuth(); }

function renderAuth(){
  const m=state.authMode; const s=state.settings||{};
  const logo = s.logo_url?`<img src="${s.logo_url}" style="max-width:230px;max-height:76px;width:auto;height:auto;object-fit:contain;margin:0 auto 16px;display:block"/>`:`<div class="logo">${esc((s.academy_name||'A').charAt(0).toUpperCase())}</div>`;
  const head = m==="in"?"Welcome back":(m==="reset"?"Reset your password":"Create your account");
  const sub = m==="in"?esc(s.academy_name||'Academy'):(m==="reset"?"Enter your email and we'll send you a link to set a new password.":"First set up your login — you'll pick your restaurant next.");
  /* On the sign-in screen too, not just in Settings. Checking which version a phone is
     running should not require signing in first -- that was the one thing we could not do
     while the phone was stuck. */
  root.innerHTML = `<div class="auth"><div class="box">
    <div style="position:absolute;top:10px;right:14px;font-size:11.5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--faint)">${esc(window.BUILD||'?')}</div>
    ${logo}
    <h1>${head}</h1>
    <p class="sub">${sub}</p>
    <div id="amsg"></div>
    ${m==="up"?`<label>Your name</label><input id="nm" type="text" placeholder="First name" autocomplete="given-name"/>`:``}
    <label>Email</label><input id="email" type="email" placeholder="you@email.com" autocomplete="email"/>
    ${m==="reset"?``:`<label>Password</label><input id="pass" type="password" placeholder="••••••••" autocomplete="${m==="in"?"current-password":"new-password"}"/>`}
    ${(m==="up"&&state._joinPrefill)?`<label>Join code</label><input id="jc" type="text" value="${esc(state._joinPrefill||'')}" placeholder="Ask your manager" autocomplete="off"/>`:``}
    <button class="btn pri full" id="go">${m==="in"?"Sign in":(m==="reset"?"Send reset link":"Create account")}</button>
    ${m==="in"?`<div style="text-align:center;margin-top:12px"><b id="fp" style="color:var(--brand);cursor:pointer;font-size:14px;font-weight:600">Forgot password?</b></div>`:``}
    <div class="toggle">${m==="in"?"New here? <b id='tg'>Create an account</b>":(m==="reset"?"<b id='tg'>&larr; Back to sign in</b>":"Have an account? <b id='tg'>Sign in</b>")}</div>
  </div></div>`;
  document.getElementById("tg").onclick=()=>{ state.authMode=(m==="in")?"up":"in"; renderAuth(); };
  document.getElementById("go").onclick=(m==="reset")?sendReset:submitAuth;
  const fp=document.getElementById("fp"); if(fp) fp.onclick=()=>{ state.authMode="reset"; renderAuth(); setTimeout(function(){ const e=document.getElementById("email"); if(e)e.focus(); },30); };
  const passEl=document.getElementById("pass"); if(passEl) passEl.onkeydown=e=>{ if(e.key==="Enter") submitAuth(); };
  const emEl=document.getElementById("email"); if(emEl && m==="reset") emEl.onkeydown=e=>{ if(e.key==="Enter") sendReset(); };
}
async function sendReset(){
  const email=((document.getElementById("email")||{}).value||'').trim();
  if(!email){ amsg("Enter your email first.","err"); return; }
  const btn=document.getElementById("go"); if(btn){ btn.textContent="Sending…"; btn.disabled=true; }
  try{ const { error }=await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin+location.pathname }); if(error){ amsg(error.message,"err"); } else { amsg("Check your email — we sent a link to set a new password. Give it a minute, and check spam/junk if you don't see it.","ok"); } }catch(e){ amsg((e&&e.message)||String(e),"err"); }
  if(btn){ btn.textContent="Send reset link"; btn.disabled=false; }
}
function renderSetPassword(){
  const s=state.settings||{}; const logo = s.logo_url?`<img src="${s.logo_url}" style="max-width:230px;max-height:76px;width:auto;height:auto;object-fit:contain;margin:0 auto 16px;display:block"/>`:`<div class="logo">${esc((s.academy_name||'A').charAt(0).toUpperCase())}</div>`;
  root.innerHTML = `<div class="auth"><div class="box">${logo}<h1>Set a new password</h1><p class="sub">Almost there — pick a new password for your account.</p><div id="amsg"></div><label>New password</label><input id="np1" type="password" placeholder="••••••••" autocomplete="new-password"/><label>Confirm new password</label><input id="np2" type="password" placeholder="••••••••" autocomplete="new-password"/><button class="btn pri full" id="npgo">Save new password</button></div></div>`;
  document.getElementById("npgo").onclick=doSetPassword;
  document.getElementById("np2").onkeydown=e=>{ if(e.key==="Enter") doSetPassword(); };
}
window.doSetPassword=async function(){
  const p1=((document.getElementById("np1")||{}).value)||''; const p2=((document.getElementById("np2")||{}).value)||'';
  if(p1.length<6){ amsg("Use at least 6 characters.","err"); return; }
  if(p1!==p2){ amsg("The two passwords don't match.","err"); return; }
  const btn=document.getElementById("npgo"); if(btn){ btn.textContent="Saving…"; btn.disabled=true; }
  const restore=function(){ if(btn){ btn.textContent="Save new password"; btn.disabled=false; } };
  try{
    // Make sure we actually have the recovery session before updating — re-establish it from the link's tokens if needed (fixes iOS/Gmail cases where it didn't stick).
    let sess=await sb.auth.getSession();
    if(!(sess&&sess.data&&sess.data.session)){
      const _hp=new URLSearchParams((__RECOVERY_HASH||'').replace(/^#/,''));
      const _at=_hp.get('access_token'), _rt=_hp.get('refresh_token');
      if(_at){ try{ await sb.auth.setSession({ access_token:_at, refresh_token:_rt||'' }); }catch(e){} sess=await sb.auth.getSession(); }
    }
    if(!(sess&&sess.data&&sess.data.session)){ amsg("Your reset link has expired. Go back and request a new one — it only takes a second.","err"); restore(); return; }
    const { error }=await sb.auth.updateUser({ password:p1 });
    if(error){ amsg(error.message,"err"); restore(); return; }
    // Password changed. Clear the recovery session and drop straight to the sign-in screen
    // (don't rely on boot()/session state — on iOS the recovery session doesn't persist and the screen would hang).
    state.recovery=false; state.user=null; __RECOVERY_HASH=''; __RECOVERY_SEARCH='';
    try{ history.replaceState(null,'',location.pathname); }catch(e){}
    try{ await sb.auth.signOut({ scope:'local' }); }catch(e){}
    state.authMode='in'; render();
    setTimeout(function(){ try{ amsg("Password updated. Sign in with your new password.","ok"); }catch(e){} },60);
  }catch(e){ amsg((e&&e.message)||String(e),"err"); restore(); }
};
function renderNewRestaurant(){
  /* Joining comes first: almost everybody who lands here is staff, and the old order put
     "create a restaurant" under the cursor with Enter wired to it. */
  const _pre=esc(state._joinPrefill||'');
  root.innerHTML = `<div class="auth"><div class="box"><div class="logo">🏪</div><h1>Welcome</h1><p class="sub">Joining your team, or setting up a new restaurant?</p><div id="nrmsg"></div><div style="border:1px solid var(--line2);border-radius:12px;padding:16px;margin-bottom:14px;text-align:left"><div style="font-weight:800;font-size:15.5px">Join my team</div><div class="muted" style="font-size:12.5px;margin:3px 0 12px;line-height:1.5">For team members. Enter the join code your manager gave you.</div><label>Join code</label><input id="nrJoin" type="text" value="${_pre}" placeholder="Ask your manager for it" autocomplete="off" autocapitalize="characters"/><button class="btn pri full" id="nrJoinGo" style="margin-top:8px">Join my team</button></div><div style="text-align:center;font-size:12.5px;color:var(--muted);margin:2px 0 14px;font-weight:800;letter-spacing:.05em">— OR —</div><div style="border:1px solid var(--line2);border-radius:12px;padding:16px;text-align:left"><div style="font-weight:800;font-size:15.5px">Set up a new restaurant</div><div class="muted" style="font-size:12.5px;margin:3px 0 12px;line-height:1.5">Owners only. This creates a brand-new, empty restaurant.</div><label>Restaurant name</label><input id="nrName" type="text" placeholder="e.g. Main Street Diner" autocomplete="organization"/><button class="btn" id="nrGo" style="margin-top:8px">Create my restaurant</button></div><div class="toggle" style="margin-top:16px"><b id="nrOut">Sign out</b></div></div></div>`;
  const j=document.getElementById('nrJoin'); if(j){ j.focus(); j.onkeydown=function(e){ if(e.key==='Enter') joinRestaurant(); }; }
  if(window._joinFailMsg){ const m=document.getElementById('nrmsg'); if(m) m.innerHTML='<div class="msg err">'+esc(window._joinFailMsg)+'</div>'; window._joinFailMsg=null; }
  document.getElementById('nrGo').onclick=createRestaurant;
  document.getElementById('nrJoinGo').onclick=joinRestaurant;
  document.getElementById('nrOut').onclick=signOut;
}
window.createRestaurant=async function(){
  const el=document.getElementById('nrName'); const name=(el&&el.value||'').trim(); const msg=document.getElementById('nrmsg');
  if(!name){ if(msg) msg.innerHTML='<div class="msg err">Give your restaurant a name.</div>'; return; }
  if(!confirm('Create a brand-new restaurant called "'+name+'"?\n\nOnly do this if you are the owner. If you work here, tap Cancel and use the join code instead.')) return;
  const btn=document.getElementById('nrGo'); if(btn&&btn.disabled) return; if(btn){ btn.textContent='Creating…'; btn.disabled=true; }
  try{ const r = await sb.rpc('new_restaurant',{ p_name:name }); if(r&&r.error){ if(msg) msg.innerHTML='<div class="msg err">'+esc(r.error.message)+'</div>'; if(btn){ btn.textContent='Create my restaurant'; btn.disabled=false; } return; } window._pendingName=null; state.profile=null; try{ localStorage.setItem('sw_nav', JSON.stringify({p:'setup',c:{}})); }catch(_){} await boot(); }catch(e){ if(msg) msg.innerHTML='<div class="msg err">'+esc(e.message)+'</div>'; if(btn){ btn.textContent='Create my restaurant'; btn.disabled=false; } }
};
window.joinRestaurant=async function(){
  const el=document.getElementById('nrJoin'); const code=(el&&el.value||'').trim(); const msg=document.getElementById('nrmsg');
  if(!code){ if(msg) msg.innerHTML='<div class="msg err">Enter your team’s join code.</div>'; return; }
  const btn=document.getElementById('nrJoinGo'); if(btn&&btn.disabled) return; if(btn){ btn.textContent='Joining…'; btn.disabled=true; }
  try{ const r = await sb.rpc('join_restaurant',{ p_code:code }); if(r&&r.error){ if(msg) msg.innerHTML='<div class="msg err">'+esc(r.error.message)+'</div>'; if(btn){ btn.textContent='Join my team'; btn.disabled=false; } return; } window._pendingJoin=null; state.profile=null; try{ localStorage.setItem('sw_nav', JSON.stringify({p:'home',c:{}})); }catch(_){} await boot(); }catch(e){ if(msg) msg.innerHTML='<div class="msg err">'+esc(e.message)+'</div>'; if(btn){ btn.textContent='Join my team'; btn.disabled=false; } }
};
function amsg(t,cls){ document.getElementById("amsg").innerHTML=`<div class="msg ${cls}">${esc(t)}</div>`; }
async function submitAuth(){
  if(state.busy) return; state.busy=true;
  const email=document.getElementById("email").value.trim();
  const pass=document.getElementById("pass").value;
  if(!email||!pass){ amsg("Enter your email and password.","err"); state.busy=false; return; }
  document.getElementById("go").textContent="Working…";
  try{
    if(state.authMode==="up"){
      const nm=(document.getElementById('nm')?document.getElementById('nm').value.trim().replace(/\s+/g,' '):'');
      const jc=(document.getElementById('jc')?document.getElementById('jc').value.trim():'');
      /* First name only creates a person the roster cannot match. One team member signed
         up as "Jessica" while her 27 shifts sat under "Jessica Scheller", so the app made
         a second roster entry and her own schedule was invisible to her. Names must match
         the roster to be useful, and the roster uses full names. */
      if(nm.split(' ').filter(Boolean).length < 2){
        amsg("Please enter your first and last name, exactly as your manager has it on the schedule.","err");
        document.getElementById("go").textContent="Create account"; state.busy=false; return;
      }
      window._pendingName=nm; window._pendingJoin=jc;
      const { data, error } = await sb.auth.signUp({ email, password:pass });
      if(error){ amsg(error.message,"err"); }
      else if(!data.session){ amsg("Account created. Check your email to confirm, then sign in.","ok"); state.authMode="in"; }
      else { await boot(); return; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password:pass });
      if(error){ amsg(error.message,"err"); } else { await boot(); return; }
    }
  }catch(e){ amsg(e.message,"err"); }
  state.busy=false; if(document.getElementById("go")) document.getElementById("go").textContent = state.authMode==="in"?"Sign in":"Create account";
}

/* ---------- Access levels (permissions) ---------- */
const ROLE_LABELS={5:'Owner',4:'GM',3:'Manager',2:'Supervisor',1:'Team member'};
/* Defaults follow how workforce apps actually behave: everyone can SEE the schedule and run the
   checklists; only leaders can build or change them. Editing is gated inside each page by rank,
   so opening a page is not the same as being able to change it. */
const PERM_DEFAULT={prep:5,coract_write:2,coract_view:3,catering:3,recipes:1,brain:3,whiteboard:1,home:1,ask:1,journal:1,build:4,setup:4,team:3,ownership:2,onboarding:3,today:1,rm:1,schedule:1,checklists:1,sales:4,saleshist:4,costsmart:4,calendar:3,lists:1,recovery:1,community:1,resources:1,downloads:1,settings:5,pay:5,clock:5};
const PERM_LABELS_EXTRA={coract_write:'Write-ups \u2014 who can write one',coract_view:'Write-ups \u2014 who can read them',setup:'Getting started',onboarding:'New hires',ownership:'Who owns what',saleshist:'Sales history import',costsmart:'Right-size the labour',pay:'Pay rates',today:'Today',checklists:'Open & close',lists:'Supply lists',recovery:'Guest recovery',build:'Create training',logbook:'Shift log',community:'Messages',rm:'Fix-it list'};
/* A person exists twice: the login they created (profiles.name, often just a first name) and the roster
   record the owner entered (e.g. "Presley Elizondo"). Matching those by exact string silently demoted
   every leader to rank 1. Resolve the roster name properly: an explicit link wins, then exact, then
   case-insensitive, then a UNIQUE first-name match. Ambiguous names (two Jessicas) resolve to nothing
   and get surfaced for the owner to link by hand rather than guessed at. */
function rosterKeyFor(nm){
  const m=window._posMap||{}; if(!nm) return '';
  if(m[nm]!=null) return nm;
  const low=String(nm).trim().toLowerCase(); const keys=Object.keys(m);
  let hit=keys.filter(k=>String(k).trim().toLowerCase()===low);
  if(hit.length===1) return hit[0];
  hit=keys.filter(k=>String(k).trim().toLowerCase().split(/\s+/)[0]===low);
  if(hit.length===1) return hit[0];
  return '';
}
function myRosterName(){
  const p=state.profile||{};
  const lk=(window._acctLink&&p.id)?window._acctLink[p.id]:null;
  if(lk&&lk!=='__none__') return lk;      // they told us who they are
  if(lk==='__none__') return p.name||'';  // they said they're not on the roster; stop asking
  return rosterKeyFor(p.name||'')||(p.name||'');
}
function myRank(){ if(state.previewLIT) return state.previewRank||1; if(state.profile&&state.profile.role==='admin') return 5; /* Rank comes from the link an owner made, never from the name typed at sign-up. The database uses the same rule. */ const _lk=(window._acctLink&&state.profile&&state.profile.id)?window._acctLink[state.profile.id]:null; const pos=(_lk&&_lk!=='__none__'&&window._posMap&&window._posMap[_lk])||''; if(pos==='Owner')return 5; if(pos==='GM'||pos==='General Manager')return 4; if(pos==='Manager'||pos==='Asst. Manager'||pos==='Assistant Manager')return 3; if(pos==='Supervisor')return 2; return 1; }
function permOf(page){ const o=state.perms&&state.perms[page]; return (o&&+o)||PERM_DEFAULT[page]||1; }
// Per-person "extra access" — lets a specific person (e.g. a scheduler who's still a team member) into an area beyond their role. Ignored while previewing as a Leader in Training.
function hasGrant(page){ if(state.previewLIT)return false; const _lk=(window._acctLink&&state.profile&&state.profile.id)?window._acctLink[state.profile.id]:null; const nm=(_lk&&_lk!=='__none__')?_lk:''; const g=nm&&state.grants&&state.grants[nm]; return !!(g&&g.indexOf(page)>=0); }
function canSee(page){ return myRank()>=permOf(page)||hasGrant(page); }
/* These three were declared inside renderApp(), so nothing outside that function
   could see them. The page header quietly fell back to a generic dot on every
   screen because its icon lookup ran at load time and found no NAV_ALL. They are
   plain constants with no dependency on renderApp's locals, so they live here. */
const NAV_MAIN=[["today","Today","ti-sun"],["schedule","Schedule","ti-calendar-week"],["team","Team","ti-users"]];
/* Resources, Create training and Progress are tiles on the Academy page, so they get no
   sidebar line of their own. Recipes is the exception and moved out: the Academy is for
   training, and a recipe is something a cook looks up mid-shift. One door for it: here. */
const NAV_ACADEMY=[["home","The Academy","ti-school"],["recipes","Recipes","ti-book"]];
const NAV_OPS=[["logbook","Shift log","ti-clipboard-check"],["lists","Supply lists","ti-list-details"],["rm","Fix-it list","ti-tool"],["recovery","Guest recovery","ti-heart-handshake"],["catering","Catering","ti-tools-kitchen-2"],["prep","Prep list","ti-bowl-spoon"]];
const NAV_TALK=[["community","Messages","ti-messages"]];
/* Getting started is a one-time thing and Settings is already three tiles of its own.
   Both belong inside the Brain rather than beside it. */
const NAV_SETUP=[["brain","The Brain","ti-brain"]];
/* Groups named after what you came to do, not where a thing is filed. "Operations" and
   "Set up" were cabinet labels. And The Brain is a place now rather than one page inside
   a setup list -- what the restaurant knows about itself is the thing everything else is
   built from, so it gets a section. */
const NAV_ALL=[["",NAV_MAIN],["",NAV_ACADEMY],["Running the shift",NAV_OPS],["",NAV_TALK],["",NAV_SETUP]];

/* Every page that can be pinned, including the ones with no door of their own.
   A page with no label here cannot be pinned, which is the intent for the
   internal ones (lesson, track, acat) that only make sense from somewhere else. */
const PAGE_LABEL={
  today:'Today', schedule:'Schedule', team:'Team', home:'The Academy', recipes:'Recipes',
  resources:'Resources', build:'Create training', logbook:'Shift log', lists:'Supply lists',
  rm:'Fix-it list', recovery:'Guest recovery', catering:'Catering', prep:'Prep list', community:'Messages',
  brain:'The Brain', setup:'Getting started', settings:'Settings',
  /* no door in the sidebar any more -- reachable by pinning, or from the page they belong to */
  ownership:'Who owns what', onboarding:'New hires', ask:'Find an answer',
  downloads:'Downloads', sales:'Sales', saleshist:'Sales history',
  costsmart:'Right-size the labour', calendar:'Calendar', summary:'Your progress'
};
/* These used to be a second, older set of names: the sidebar said Shift log and this
   table said 'Log (shift close-out)'; Messages was 'Community'; Fix-it list was
   'Fix-it list (R&M)'. Somebody setting permissions was reading about areas they
   could not find. The door's name wins; only pages with no door keep a name here. */
const PERM_LABELS=(function(){ const m=Object.assign({},PERM_LABELS_EXTRA);
  try{ Object.keys(PAGE_LABEL).forEach(k=>{ m[k]=PAGE_LABEL[k]; }); }catch(e){}
  return m; })();

/* Pins are additive. The old Favourites feature lifted pinned items OUT of the main
   list into a group of their own, so pinning four of six destinations left a sidebar
   showing two things and looking broken. A pin now adds a shortcut at the top and
   changes nothing else. */
/* A page that is already a door in the sidebar cannot be pinned to the sidebar -- doing it
   put a second "Messages" above the first one, which is the duplicate-listing problem in
   miniature. Pinning is for the pages that are NOT doors: Recipes, Pay, Catering and the
   rest that came off the nav when it went from twenty-two to eleven. Anything saved before
   this that names a door is ignored rather than migrated. */
function _inNav(p){ return NAV_ALL.some(function(g){ return g[1].some(function(r){ return r[0]===p; }); }); }
function myPins(){
  try{ const a=JSON.parse(localStorage.getItem('sw_pins')||'[]');
       return Array.isArray(a)?a.filter(p=>PAGE_LABEL[p]&&canSee(p)&&!_inNav(p)):[]; }catch(e){ return []; }
}
function isPinned(p){ return myPins().indexOf(p)>=0; }
window.togglePin=function(p){
  if(!PAGE_LABEL[p]) return;
  let a=[]; try{ a=JSON.parse(localStorage.getItem('sw_pins')||'[]')||[]; }catch(e){}
  const i=a.indexOf(p);
  if(i>=0) a.splice(i,1); else a.push(p);
  try{ localStorage.setItem('sw_pins', JSON.stringify(a)); }catch(e){}
  renderApp();
};

/* Switching restaurant changes one column on your own row. The database only accepts
   it for a restaurant you are actually a member of, so this cannot be used to reach
   somebody else's data even if the dropdown were tampered with. */
window.switchRestaurant=async function(tid){
  if(!tid || !(state.memberships||[]).some(m=>m.tenant_id===tid)) return;
  const r=await sb.from('profiles').update({active_tenant_id:tid}).eq('id',state.user.id);
  if(r&&r.error){ alert('Could not switch restaurants \u2014 '+r.error.message); return; }
  /* everything cached belongs to the restaurant you were just in */
  ['settings','tenant','profile','tracks','lessons','progress','calCache','_recipes','_recToneMap','_recipeCount','perms','grants','memberships','community','sub']
    .forEach(k=>{ try{ delete state[k]; }catch(e){} });
  try{ localStorage.setItem('sw_nav', JSON.stringify({p:'today',c:{}})); }catch(e){}
  location.reload();
};
/* The sidebar said "Sidewalk Academy" with "Training" under it. The app stopped being a
   training tool a long time ago -- it runs the schedule, the shift and the team -- so it
   wears the restaurant's own name and nothing else. The training programme keeps its name
   where it belongs, on the Academy page. */
function _brandName(){
  const t=state.tenant||{};
  const s=state.settings||{};
  return t.name || s.academy_name || 'Restaurant';
}
/* The sidebar is drawn once, and on some paths it is drawn before the restaurant's name
   has come back -- so it said "Restaurant" and stayed that way for the whole session even
   though the name was sitting in memory a moment later. Whoever loads the name puts it on
   screen, rather than hoping the order happens to work out. */
window._refreshBrand=function(){
  try{
    const b=document.querySelector('.side .brand b'); if(!b) return;
    const n=_brandName(); if(b.textContent===n) return;
    b.textContent=n;
    const lg=document.querySelector('.side .brand .lg');
    if(lg && !document.querySelector('.side .brand img')) lg.textContent=(n||'A').charAt(0).toUpperCase();
  }catch(e){}
};
function renderApp(){
  const isAdmin = state.profile && state.profile.role==="admin";
  const realAdmin = state.previewLIT ? (state._realRole==='admin') : isAdmin;
  /* Names a new manager can read without being told what they mean. 'Build', 'Ask' and
   'Recovery' each described how the feature was made rather than what it does -- Build
   creates training, Ask searches your own training, Recovery is for guests who had a bad
   visit. And a group called Lists containing an item called Lists helps nobody.
   Group labels now say when you would use the thing, not what kind of thing it is. */
  /* Six doors, not twenty-one.

   The old nav was six groups over twenty-one destinations, which is a menu a busy GM
   bounces off rather than reads. Nothing is deleted -- everything still exists and still
   works -- but the sidebar now shows only the loop the product is actually about:
   you schedule somebody onto a station, they get told, and they learn to run it.

   The rest moves inside the screen it belongs to, or behind More. Fix-its, checklists,
   guest recovery and the daily log are all things that happen during a shift, so they
   live on Today. Who owns what and New Hires are people, so they live on Team. Creating
   a lesson and searching your own training are both Training. The Brain, Getting started
   and Settings are all setup.

   Anything added back should have to earn a door, rather than get one by existing. */
  window.toggleNavGroup=function(g){
    let shut={}; try{ shut=JSON.parse(localStorage.getItem('sw_navshut')||'null')||{}; }catch(e){}
    shut[g]=shut[g]?0:1;
    try{ localStorage.setItem('sw_navshut', JSON.stringify(shut)); }catch(e){}
    /* Show or hide the group's links where they already are. Re-rendering the whole app
       repainted every page and made the sidebar jump around on each click. */
    const id='navg-'+g.replace(/[^a-z0-9]/gi,'');
    const shutNow=!!shut[g];
    document.querySelectorAll('[data-navgrp="'+id+'"]').forEach(function(a){ a.style.display=shutNow?'none':'flex'; });
    const chev=document.getElementById(id+'-chev'); if(chev) chev.className='ti ti-chevron-'+(shutNow?'right':'down');
    const cnt=document.getElementById(id+'-n'); if(cnt) cnt.style.display=shutNow?'':'none';
  };
  let nav = NAV_ALL.map(([g,items])=>[g, items.filter(([p])=>canSee(p))]).filter(([g,items])=>items.length);
  const _pinned=myPins();
  if(_pinned.length){
    const _icon=p=>{ for(const [,items] of NAV_ALL){ const r=items.find(x=>x[0]===p); if(r) return r[2]; } return HEROICON[p]||'ti-bookmark'; };
    nav=[['Pinned', _pinned.map(p=>[p, PAGE_LABEL[p], _icon(p)])]].concat(nav);
  }
  /* Favourites are gone. They existed to make twenty-one destinations survivable: pin the
     four you use and scroll past the rest. With six destinations the trade is all cost --
     pinning lifted four items out of the main list into a collapsed group, so the sidebar
     showed two things and looked broken. Anything saved from before is ignored rather than
     migrated; six items do not need shortcuts to six items. */
  const _pins=[];
  root.innerHTML = `<div class="app">
    <aside class="side">
      <div class="brand" onclick="go('whiteboard')" style="cursor:pointer${state.settings&&state.settings.logo_url?';flex-direction:column;align-items:flex-start;gap:9px;padding:20px 18px':''}">${state.settings&&state.settings.logo_url?`<img src="${state.settings.logo_url}" style="max-width:190px;max-height:64px;width:auto;height:auto;object-fit:contain;display:block" alt="logo"/><div><b>${esc(_brandName())}</b></div>`:`<div class="lg">${esc((_brandName()||'A').charAt(0).toUpperCase())}</div><div><b>${esc(_brandName())}</b></div>`}</div>
      ${(function(){
        const ms=(state.memberships||[]);
        if(ms.length<2) return '';
        const names=(window._tenantNames||{});
        const active=(state.profile&&(state.profile.active_tenant_id||state.profile.tenant_id))||'';
        return `<div style="padding:10px 14px 4px"><div class="faint" style="font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;margin-bottom:5px">Restaurant</div>
          <select onchange="switchRestaurant(this.value)" style="width:100%;font-weight:600">
            ${ms.map(m=>`<option value="${m.tenant_id}"${m.tenant_id===active?' selected':''}>${esc(names[m.tenant_id]||'Restaurant')}</option>`).join('')}
          </select></div>`;
      })()}
      <nav class="nav" id="nav"></nav>
      <div class="me"><div style="display:flex;align-items:center;gap:10px;margin-bottom:11px"><div onclick="document.getElementById('avup').click()" title="Change your photo" style="width:42px;height:42px;border-radius:50%;flex-shrink:0;cursor:pointer;overflow:hidden;background:var(--brand-soft);color:var(--brand);display:flex;align-items:center;justify-content:center;font-size:15.5px;font-weight:700;border:2px solid var(--line)">${state.profile&&state.profile.avatar_url?`<img src="${state.profile.avatar_url}" style="width:100%;height:100%;object-fit:cover"/>`:esc(((state.profile&&state.profile.name)||'?').charAt(0).toUpperCase())}</div><div style="min-width:0"><div class="who">${esc(state.profile?state.profile.name:"")}</div></div></div><input type="file" id="avup" accept="image/*" style="display:none" onchange="uploadAvatar(this)"/>${state.previewLIT?`<button class="btn" style="margin-bottom:8px;font-size:14px;gap:6px" onclick="togglePreviewLIT()"><i class="ti ti-eye"></i> Exit preview</button>`:''}<button class="btn" id="out">Sign out</button></div>
    </aside>
    <main class="main">${(typeof isQuiet==='function'&&isQuiet())?`<div style="background:#3A2B00;color:var(--accent);padding:9px 16px;font-size:14px;font-weight:600;display:flex;align-items:center;gap:9px;flex-wrap:wrap"><i class="ti ti-bell-off"></i><span>Practice mode \u2014 nobody is being notified of anything.</span>${(state.profile&&state.profile.role==='admin')||myRank()>=4?`<button onclick="toggleQuiet()" style="margin-left:auto;background:var(--accent);color:#3A2B00;border:none;border-radius:999px;padding:5px 14px;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit">Start notifying the team</button>`:''}</div>`:''}${state.previewLIT?`<div style="background:var(--brand);color:#fff;padding:9px 16px;font-size:14px;font-weight:600;display:flex;align-items:center;gap:9px;flex-wrap:wrap"><i class="ti ti-eye"></i> Previewing as <select onchange="setPreviewRank(this.value)" style="padding:3px 7px;border-radius:8px;border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff;font-family:inherit;font-size:14px;font-weight:700">${[[1,'Team member'],[2,'Supervisor'],[3,'Manager'],[4,'GM']].map(o=>`<option value="${o[0]}"${(state.previewRank||1)===o[0]?' selected':''} style="color:#1A1A1A">${o[1]}</option>`).join('')}</select> — this is what they see. <span onclick="togglePreviewLIT()" style="margin-left:auto;text-decoration:underline;cursor:pointer">Exit preview</span></div>`:''}<div class="mtop"><button class="mburger" onclick="toggleNav(true)" aria-label="Open menu"><i class="ti ti-menu-2"></i></button>${state.settings&&state.settings.logo_url?`<img class="mlogo" onclick="go('whiteboard')" style="cursor:pointer" src="${state.settings.logo_url}" alt="${esc((state.settings&&state.settings.academy_name)||'Academy')}"/>`:`<span class="mnm" onclick="go('whiteboard')" style="cursor:pointer">${esc((state.settings&&state.settings.academy_name)||'Academy')}</span>`}</div><div id="pagehero"></div><div class="wrap" id="view"></div></main>
    <div class="navscrim" id="scrim" onclick="toggleNav(false)"></div>
  </div>`;
  /* Twenty-one items is a wall. Renaming them made each one clearer and the wall exactly
     as tall. Groups now collapse: whatever you are in stays open, Favourites and the
     always-on items stay open, and the rest fold to a single heading you can click. A
     manager who lives in Today and Schedule sees six or seven lines instead of twenty-one,
     and nothing is hidden -- one click brings any group back. Choices are remembered. */
  /* More starts closed, and stays closed for people whose browser still remembers the old
     six groups -- their saved choices have no opinion about a group that did not exist,
     and defaulting an unknown group to open would put all fifteen back on screen. */
  let _navShut={}; try{ _navShut=JSON.parse(localStorage.getItem('sw_navshut')||'null')||{}; }catch(e){ _navShut={}; }
  /* 'More' is gone; the named groups start open, and Pinned always is. */
  delete _navShut['More']; _navShut['Pinned']=0;
  const _curGroup=(nav.find(([g,items])=>items.some(([p])=>p===state.page))||[])[0];
  document.getElementById("nav").innerHTML = nav.map(([g,items])=>{
    const _shut = g && _navShut[g] && g!==_curGroup;
    const _gid0 = g? 'navg-'+g.replace(/[^a-z0-9]/gi,'') : '';
    const gl=g?`<div class="navgroup" onclick="toggleNavGroup('${esc(g)}')" style="cursor:pointer;display:flex;align-items:center;gap:6px;user-select:none">${esc(g)}<i class="ti ti-chevron-${_shut?'right':'down'}" id="${_gid0}-chev" style="font-size:14px;opacity:.55"></i><span id="${_gid0}-n" style="opacity:.5;font-weight:500;${_shut?'':'display:none'}">${items.length}</span></div>`:'';
    const _gid = g? 'navg-'+g.replace(/[^a-z0-9]/gi,'') : '';
    return gl+items.map(([p,l,i])=>{ const _drag='';
    const _grip='';
    return `<a${_drag} data-navgrp="${_gid}" style="display:${_shut?'none':'flex'};align-items:center;gap:3px;${p==='setup'?'margin-top:auto':''}" class="${state.page===p||(state.page==='lesson'||state.page==='track'||state.page==='acat')&&p==='home'?'active':''}" onclick="go('${p}');toggleNav(false)">${_grip}<i class="ti ${i}" aria-hidden="true"></i><span style="flex:1;min-width:0">${l}</span>${(p==='community'&&window._communityUnread>0)?`<span class="commbadge" style="background:#DC2626;color:#fff;font-size:11.5px;font-weight:800;min-width:18px;height:18px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;padding:0 5px;flex-shrink:0">${window._communityUnread>99?'99+':window._communityUnread}</span>`:''}</a>`; }).join(''); }).join("");
  try{ const _n=document.querySelector('.side .nav'); if(_n&&window._navScroll)_n.scrollTop=window._navScroll; const _s=document.querySelector('.side'); if(_s&&window._sideScroll)_s.scrollTop=window._sideScroll; }catch(e){}
  document.getElementById("out").onclick=signOut;
  const PI={whiteboard:'ti-layout-dashboard',home:'ti-school',summary:'ti-chart-bar',team:'ti-users',onboarding:'ti-user-plus',ask:'ti-bulb',build:'ti-tools',today:'ti-clipboard-list',schedule:'ti-calendar-week',calendar:'ti-calendar-month',community:'ti-messages',resources:'ti-files',downloads:'ti-download',settings:'ti-settings',journal:'ti-notebook',track:'ti-book-2',lesson:'ti-book-2',feedback:'ti-message-2',ownership:'ti-sitemap'};
  const _ti=document.getElementById('topicon'); if(_ti)_ti.innerHTML='<i class="ti '+(PI[state.page]||'ti-point')+'"></i>';
  const v=document.getElementById("view");
  /* ---------- A screen that fails should say so ----------
   Eighteen views printed "Loading…" and then ran database queries with no error handling.
   One failed query -- an expired session, a dropped connection, a slow night -- and the
   screen sat on "Loading…" for ever. No message, no retry, nothing to do but reload and
   hope. That is most of what "it hangs" means in practice, and it was never one screen's
   bug: it was the shape of every screen.

   Rather than eighteen try/catch blocks that the nineteenth screen would forget, the router
   catches it once, here, for anything that throws or rejects. */
  const _view = ({whiteboard:vToday, home:vHome, acat:vAcat, track:vTrack, lesson:vLesson, summary:vSummary, team:vTeam, ownership:vOwnership, journal:vJournal, community:vCommunity, feedback:vFeedback, downloads:vDownloads, settings:vSettings, brain:vBrain, resources:vResources, ask:vAsk, build:vBuild, today:vToday, logbook:schLogbook, rm:vRM, lists:vLists, recovery:vRecovery, schedule:vSchedule, onboarding:vOnboarding, calendar:vCalendar, catering:vCatering, prep:vPrep, recipes:vRecipes, sales:vSales, checklists:vChecklists, setup:vSetup, pay:vPay, clock:vClock, saleshist:vSalesHist, costsmart:vCostSmart}[state.page]||vHome);
  const _failed = function(err){
    const v2=document.getElementById('view'); if(!v2) return;
    const why=(err&&(err.message||err.error_description))||'';
    /* A fault in the page's own code was being reported as "could not fetch its data",
       which sent the search in the wrong direction -- an availability page that threw a
       TypeError looked like a database problem for as long as anyone believed the message.
       Say which of the two it is. */
    const _code=!!(err && (err instanceof TypeError || err instanceof ReferenceError || err instanceof SyntaxError));
    const _lead=_code
      ? 'Nothing has been lost \u2014 this is a fault in the app, not in your data. Reloading may get you past it; tell Jason if it keeps happening.'
      : 'Nothing has been lost \u2014 the page could not fetch its data.';
    v2.innerHTML='<div class="card" style="padding:26px 24px;max-width:520px">'
      +'<div style="font-size:18px;font-weight:600;letter-spacing:-.02em;margin-bottom:6px">This didn\u2019t load</div>'
      +'<div class="faint" style="font-size:15px;line-height:1.55;margin-bottom:16px">'
      +_lead
      +(why?' <span style="opacity:.8">('+esc(why)+')</span>':'')+'</div>'
      +'<button class="btn pri" style="width:auto" onclick="render()">Try again</button></div>';
    try{ console.error('view failed:', state.page, err); }catch(e){}
  };
  try{
    const _pg=state.page;
    const _locked=(_pg!=='schedule' && _pg!=='home' && _pg!=='whiteboard' && (PERM_DEFAULT[_pg]!=null || (state.perms&&state.perms[_pg]!=null)) && !canSee(_pg));
    const _r = _locked ? (state.page='home', vHome(v)) : _view(v);
    if(_r && typeof _r.then==='function') _r.catch(_failed);
  }catch(err){ _failed(err); }
}
/* The banner used to run on 26 screens. On every one of them it spent about
   140px of the top of the page -- the most valuable space there is -- restating
   the name of the page you had just clicked, plus a slogan. Today opened with
   "Good afternoon, Jason" above the fold and the thing that actually needed
   Jason below it.

   The Academy home keeps a banner because it has a real job there: it carries
   the Resume button. Everywhere else falls back to the compact header, which
   already existed and was always the better one. */
/* A page named here gets the Academy's band as its header instead of the plain title row.
   The value is the small line above the title. Added one section at a time. */
const PAGE_HERO={community:'Your team',logbook:'Running the shift',lists:'Running the shift',checklists:'Running the shift',
  rm:'Running the shift',recovery:'Running the shift',catering:'Running the shift',prep:'Running the shift',
  schedule:'Your people',team:'Your people',brain:'Setup',recipes:'The kitchen'};
const HEROICON=(function(){
  const m={home:'ti-school',acat:'ti-school',whiteboard:'ti-sun',track:'ti-book-2',lesson:'ti-book-2',
           summary:'ti-chart-bar',pay:'ti-lock',clock:'ti-clock',feedback:'ti-message-2',
           saleshist:'ti-chart-line',costsmart:'ti-scale',checklists:'ti-list-check'};
  /* the sidebar already chose an icon for every destination; reuse it so the
     header and the nav entry you clicked are the same picture */
  try{ NAV_ALL.forEach(g=>g[1].forEach(r=>{ if(!m[r[0]]) m[r[0]]=r[2]; })); }catch(e){}
  return m;
})();
/* ---------- One search box, three pages ----------
   Recipes, Training, Resources and Downloads each had a search. Team, the Fix-it list and
   Checklists -- the three that actually grow without limit -- had none, so finding a name
   on a roster of seventeen meant scrolling. Rather than three more bespoke filters, this
   one hides rows whose text does not match, which needs no re-render and no per-page
   knowledge of what a row contains. */
/* The Academy's pages should reach each other the way Settings' sections do. Built from
   one list so a new one cannot be added to the Academy and forgotten here. */
const ACADEMY_PAGES=[['home','The Academy'],['summary','Progress'],
                     ['resources','Resources'],['build','Create training']];
function academySibs(current){
  const rows=ACADEMY_PAGES.filter(([p])=>p==='home'||canSee(p));
  if(rows.length<2) return '';
  return `<div class="sibs">`+rows.map(([p,l])=>
    `<a onclick="go('${p}')"${p===current?' class="on"':''}>${esc(l)}</a>`).join('')+`</div>`;
}
/* ---------- What a week of shifts actually costs ----------
   Six places worked this out as hours x hourly rate, which silently leaves salaried
   people out of it entirely: Sidewalk's GM is on $55,000 and contributed nothing to the
   week's labour figure or the labour percentage -- about $1,184 a week missing, and a
   percentage that read 28% when it was nearer 37%.

   A salaried person costs the same whether they work 30 hours or 50, so their year is
   divided by 52 and spread across the hours they are actually on that week. Each day and
   each shift then adds up to the right weekly total, which is what the grid already did
   per row but the totals never did. */
function weekHoursByPerson(weekShifts){
  const h={};
  (weekShifts||[]).forEach(function(s){ if(!s||!s.person_name) return; h[s.person_name]=(h[s.person_name]||0)+shiftHours(s); });
  return h;
}
function effectiveRate(name, wage, weekHours){
  const sal=+(((typeof profileOf==='function' && profileOf(name))||{}).salary)||0;
  if(sal>0) return (weekHours>0) ? (sal/52)/weekHours : 0;
  return (wage && wage[name]) || 0;
}
/* list = the shifts you want costed; weekShifts = the whole week they sit in, so a
   salaried person's day is the right slice of their week rather than a guess. */
const OT_AFTER = 40;      // federal weekly threshold; Arizona has no daily rule
const OT_MULTIPLIER = 1.5;
function laborCost(list, wage, weekShifts){
  const wh=weekHoursByPerson(weekShifts||list);
  /* Hours past forty cost half as much again, and nothing here was charging for that --
     a 45-hour week was billed as 45 straight hours, so the figure Jason staffs against
     was low by exactly the overtime he was about to owe. Salaried people are left out of
     it: their cost does not move with hours, which is the whole point of a salary. */
  const otShare={};
  Object.keys(wh).forEach(function(n){
    const sal=+(((typeof profileOf==='function' && profileOf(n))||{}).salary)||0;
    otShare[n] = (!sal && wh[n]>OT_AFTER) ? (wh[n]-OT_AFTER)/wh[n] : 0;
  });
  return (list||[]).reduce(function(a,s){
    if(!s||!s.person_name) return a;
    const h=shiftHours(s), r=effectiveRate(s.person_name, wage, wh[s.person_name]||0);
    const ot=otShare[s.person_name]||0;
    return a + h*r*(1 + ot*(OT_MULTIPLIER-1));
  },0);
}
/* Who is heading past forty this week, so it can be said before the week is published
   rather than discovered on the payroll run. */
function overtimePeople(weekShifts){
  const wh=weekHoursByPerson(weekShifts);
  return Object.keys(wh).filter(function(n){
    if(n==='__OPEN__') return false;
    if(+(((typeof profileOf==='function' && profileOf(n))||{}).salary)>0) return false;
    return wh[n]>OT_AFTER;
  }).map(function(n){ return {name:n, hours:Math.round(wh[n]*10)/10}; })
    .sort(function(a,b){ return b.hours-a.hours; });
}
function searchBox(id,placeholder,targetId){
  return `<div style="position:relative;margin:0 0 13px"><i class="ti ti-search" style="position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--muted);font-size:15.5px;pointer-events:none"></i><input id="${id}" type="search" autocomplete="off" oninput="filterRows('${id}','${targetId}')" placeholder="${placeholder}" style="width:100%"/></div>`;
}
window.filterRows=function(inputId,targetId){
  const el=document.getElementById(inputId), box=document.getElementById(targetId);
  if(!el||!box) return;
  const q=(el.value||'').trim().toLowerCase();
  const hit=node=>!q || ((node.textContent||'').toLowerCase().indexOf(q)>=0);
  let shown=0;
  /* A page that groups its rows -- the roster bands people by position -- must be filtered
     at the row, not the block. Filtering the blocks matched every Manager for "ryen"
     because Ryen sits in that block. Rows carry data-srow, their wrapper data-sgroup. */
  const rows=box.querySelectorAll('[data-srow]');
  if(rows.length){
    rows.forEach(function(r){ const ok=hit(r); r.style.display=ok?'':'none'; if(ok) shown++; });
    box.querySelectorAll('[data-sgroup]').forEach(function(g){
      const any=Array.prototype.some.call(g.querySelectorAll('[data-srow]'),x=>x.style.display!=='none');
      g.style.display=any?'':'none';
    });
  } else {
    Array.prototype.forEach.call(box.children,function(row){
      if(row.dataset && row.dataset.nofilter!==undefined) return;
      const ok=hit(row); row.style.display=ok?'':'none'; if(ok) shown++;
    });
  }
  const none=document.getElementById(targetId+'-none');
  if(none) none.style.display=(q && !shown) ? '' : 'none';
};
function searchEmpty(targetId){
  return `<div id="${targetId}-none" style="display:none;padding:22px;text-align:center" class="muted">Nothing matches.</div>`;
}
function setTitle(t,s){
  const ph=document.getElementById('pagehero'); if(!ph) return;
  /* The sidebar said Schedule and the page said Operations; Messages opened Community;
     Shift log opened Log; Getting started opened Setup. Five places where the door and
     the room had different names, which is how somebody decides an app is untrustworthy.
     A page with a door owns the door's name -- it cannot set its own any more. Screens
     with no door (a lesson, a track) still title themselves. */
  if(PAGE_LABEL[state.page]) t=PAGE_LABEL[state.page];
  /* Today opens with its own band, which already carries the greeting and the date. A
     title row above it said Today twice and cost a phone a fifth of its first screen. */
  if(state.page==='today'){ ph.innerHTML=''; return; }
  if(PAGE_HERO[state.page]){ ph.innerHTML=heroBanner(PAGE_HERO[state.page], esc(t||''), s?esc(s):'', '', HEROICON[state.page]); }
  else {
    /* It was a bare bookmark icon whose only explanation was a tooltip, and a tooltip
       needs a mouse -- on a phone there is no way to find out what it does. It says what
       it does now, and says it back to you once it is done. */
    const _canPin=!!PAGE_LABEL[state.page] && !_inNav(state.page);
    const _on=_canPin&&isPinned(state.page);
    const _pin=_canPin?`<button onclick="togglePin('${state.page}')" aria-label="${_on?'Remove from the sidebar':'Add to the sidebar'}" style="margin-left:auto;flex:none;display:inline-flex;align-items:center;gap:6px;white-space:nowrap;border:1px solid ${_on?'var(--brand)':'var(--line2)'};background:${_on?'var(--brand-soft)':'var(--card)'};color:${_on?'var(--brand)':'var(--muted)'};border-radius:999px;padding:7px 13px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit"><i class="ti ti-${_on?'bookmark-filled':'bookmark'}" style="font-size:15px"></i>${_on?'In your sidebar':'Add to sidebar'}</button>`:'';
    ph.innerHTML=`<div class="top" style="display:flex;align-items:center;gap:13px"><span class="topicon"><i class="ti ${HEROICON[state.page]||'ti-point'}"></i></span><div style="min-width:0;flex:1"><h1 id="ttl">${esc(t||'')}</h1><div class="sub" id="tsub">${esc(s||'')}</div></div>${_pin}</div>`;
  }
}
window.toggleNav=function(open){ const s=document.querySelector('.side'); const sc=document.getElementById('scrim'); if(!s)return; s.classList.toggle('open',open); if(sc)sc.classList.toggle('open',open); };
window.togglePreviewLIT=function(){ if(state.previewLIT){ if(state._realRole!==undefined && state.profile) state.profile.role=state._realRole; state._realRole=undefined; state.previewLIT=false; } else { if(state.profile){ state._realRole=state.profile.role; state.profile.role='team'; } state.previewLIT=true; } state.page='whiteboard'; state.ctx={}; renderApp(); };
window.uploadAvatar=async function(inp){ const f=inp.files&&inp.files[0]; if(!f){return;} if(!f.type.startsWith('image')){ alert('Please choose an image.'); inp.value=''; return; } if(f.size>10*1024*1024){ alert('Please pick an image under 10 MB.'); inp.value=''; return; } const url=await uploadMedia(f); inp.value=''; if(!url)return; const r=await sb.from('profiles').update({avatar_url:url}).eq('id',state.user.id); if(r&&r.error){ alert('Could not save your photo — a quick database permission is needed. Error: '+r.error.message); return; } if(state.profile) state.profile.avatar_url=url; state.community=null; renderApp(); };
function wkDate(s){ return new Date(String(s)+'T00:00'); }
const BADGE_THEMES=[
{g:'radial-gradient(circle at 34% 26%,#8FE0EC,#4A9CAD 46%,#2A6E7A)',ic:'ti-medal',s:'74,156,173'},
{g:'radial-gradient(circle at 34% 26%,#C9AEFF,#8A5CF6 48%,#5A2FC2)',ic:'ti-crown',s:'138,92,246'},
{g:'radial-gradient(circle at 34% 26%,#FFC98A,#F2820A 48%,#BF5E00)',ic:'ti-trophy',s:'242,130,10'},
{g:'radial-gradient(circle at 34% 26%,#93E6B6,#22A05B 48%,#137A44)',ic:'ti-shield-check',s:'34,160,91'},
{g:'radial-gradient(circle at 34% 26%,#93BBFF,#3B6FE0 48%,#254F9E)',ic:'ti-star-filled',s:'59,111,224'},
{g:'radial-gradient(circle at 34% 26%,#FFA6CC,#E84A8A 48%,#AE2463)',ic:'ti-diamond',s:'232,74,138'},
{g:'radial-gradient(circle at 34% 26%,#FFE58A,#F2B705 48%,#BF8F00)',ic:'ti-award',s:'242,183,5'},
{g:'radial-gradient(circle at 34% 26%,#FFAE8F,#F2542D 48%,#BE3413)',ic:'ti-flame',s:'242,84,45'}];
const TRACK_GRADS=['linear-gradient(135deg,#4A9CAD,#2F7C8C)','linear-gradient(135deg,#57A9B9,#3E8493)','linear-gradient(135deg,#3E8493,#245F69)','linear-gradient(135deg,#5FB0C0,#42909F)','linear-gradient(135deg,#2F7C8C,#1C5A64)'];
function _hash(s){ let h=0; s=String(s||'x'); for(let i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))>>>0; } return h; }
function trackGrad(t){ return TRACK_GRADS[_hash(t.id||t.name)%TRACK_GRADS.length]; }
function trackIcon(t){ const id=(t.id||'').toLowerCase(); const map={fol:'ti-users-group',positioncert:'ti-clipboard-check',decisiontoolkit:'ti-bulb'}; if(map[id])return map[id]; const n=(t.name||'').toLowerCase(); if(/lead/.test(n))return 'ti-users-group'; if(/cert|position/.test(n))return 'ti-clipboard-check'; if(/decision|toolkit/.test(n))return 'ti-bulb'; if(/safe|clean|sanit/.test(n))return 'ti-shield-check'; if(/coffee|drink|barista|bar\b/.test(n))return 'ti-coffee'; if(/food|prep|kitchen|recipe|bagel|bake/.test(n))return 'ti-chef-hat'; if(/serv|guest|custom|host/.test(n))return 'ti-mood-smile'; if(/cash|money|register|pos/.test(n))return 'ti-cash-register'; return 'ti-book-2'; }
function trackBanner(t,pct,done){ return `<div style="height:96px;background:${trackGrad(t)};position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden"><i class="ti ${trackIcon(t)}" style="font-size:40px;color:#fff;opacity:.97"></i><i class="ti ${trackIcon(t)}" style="position:absolute;right:-14px;bottom:-18px;font-size:96px;color:#fff;opacity:.11"></i>${done?`<span class="pill" style="position:absolute;top:10px;right:10px;background:rgba(255,255,255,.94);color:var(--green);font-size:12.5px;gap:4px;font-weight:600"><i class="ti ti-rosette-discount-check"></i>Certified</span>`:`<span style="position:absolute;top:10px;right:11px;background:rgba(255,255,255,.92);color:var(--brand);font-size:12.5px;font-weight:700;padding:3px 9px;border-radius:999px">${pct}%</span>`}</div>`; }

async function vWhiteboard(v){
  const isAdmin=state.profile&&state.profile.role==='admin';
  const ops = isAdmin || myRank()>=3;
  const name=state.profile?state.profile.name:''; const _f=((name||'').split(/\s+/)[0]||name);
  const hr=new Date().getHours(); const greet=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening';
  const today=new Date(); const iso=isoDate(today);
  setTitle(`${greet}, ${_f?_f.charAt(0).toUpperCase()+_f.slice(1):'team'}`, today.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}));
  v.innerHTML='<div class="muted">Loading…</div>';
  const [rsh,rit,rrot,rmv]=await Promise.all([
    sb.from('shifts').select('*').eq('on_date',iso),
    sb.from('day_items').select('*').eq('on_date',iso).order('created_at'),
    sb.from('rotations').select('*'),
    sb.from('day_items').select('*').in('kind',['mission','vision']),
    loadDates(), loadArchived()
  ]);
  const td=ops?await loadTodoData(iso,today):{todoItems:[],todos:[],allRems:[],dueRems:[],openCount:0};
  const shifts=(rsh.data||[]).sort((a,b)=>(a.start_time||'').localeCompare(b.start_time||''));
  const items=rit.data||[]; const rots=rrot.data||[];
  const ojrItem=items.find(i=>i.kind==='ojr');
  const dueRots=rots.filter(r=>{ if(!r.last_done) return true; const d=new Date(r.last_done); d.setDate(d.getDate()+(r.cadence_days||7)); return isoDate(d)<=iso; });
  const mv={}; (rmv.data||[]).forEach(x=>mv[x.kind]=x);
  const hol=usHolidays(today.getFullYear()).find(x=>x.date===iso);
  const mtext=(mv.mission&&mv.mission.detail)||''; const vtext=(mv.vision&&mv.vision.detail)||'';
  const wnote=(label,text)=>`<div style="flex:1;min-width:210px;background:#FBF9F5;border:1px solid #EBE5DB;border-radius:12px;padding:15px 17px;box-shadow:0 3px 12px rgba(60,50,30,.07);position:relative"><div style="position:absolute;top:-6px;left:20px;width:12px;height:12px;border-radius:50%;background:var(--brand);box-shadow:0 2px 4px rgba(0,0,0,.3)"></div><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:6px">${label}</div><div style="font-size:15.5px;line-height:1.45;font-weight:600;color:var(--ink)">${esc(text)}</div></div>`;
  let h='';
  if(mtext||vtext||isAdmin){
    if(mtext||vtext){
      h+=`<div class="phero" style="padding:26px 28px;margin-bottom:20px">${heroTile()}<div class="phero-in"><div class="row" style="align-items:center;margin-bottom:18px"><span style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent)">Our Why</span>${isAdmin?`<button onclick="toggleWhyEdit()" style="margin-left:auto;border:1px solid rgba(255,255,255,.55);background:rgba(255,255,255,.15);color:#fff;border-radius:8px;padding:6px 12px;font-size:12.5px;cursor:pointer;font-family:inherit"><i class="ti ti-pencil"></i> Edit</button>`:''}</div>${mtext?`<div style="margin-bottom:${vtext?'20px':'0'}"><div style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:7px">Mission</div><div class="mvtext" style="font-size:26px;font-weight:800;line-height:1.3;color:#fff">${esc(mtext)}</div></div>`:''}${vtext?`<div><div style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:7px">Vision</div><div class="mvtext" style="font-size:26px;font-weight:800;line-height:1.3;color:#fff">${esc(vtext)}</div></div>`:''}</div></div>`;
    } else if(isAdmin){
      h+=`<div class="card" style="padding:16px 18px;margin-bottom:18px"><div class="row" style="align-items:center;margin-bottom:8px"><span style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink)">Our Why</span><button class="btn" style="width:auto;margin-left:auto;padding:5px 12px;font-size:12.5px" onclick="toggleWhyEdit()"><i class="ti ti-pencil"></i> Edit</button></div><div class="faint" style="font-size:14px">Add your mission and vision — they anchor the whole team, front and center.</div></div>`;
    }
    if(isAdmin) h+=`<div id="whyEdit" style="display:${(mtext||vtext)?'none':'block'};margin:-10px 0 18px"><div class="card" style="padding:14px 16px"><textarea id="wbmission" placeholder="Mission — why we exist" style="width:100%;min-height:50px;margin-bottom:8px">${esc(mtext)}</textarea><textarea id="wbvision" placeholder="Vision — where we're going" style="width:100%;min-height:50px">${esc(vtext)}</textarea><div class="row" style="margin-top:8px"><button class="btn pri" style="width:auto;margin-left:auto" onclick="saveMV()">Save</button></div></div></div>`;
  }
  if(hol) h+=`<div class="card" style="padding:13px 16px;margin-bottom:16px;background:var(--amber-soft);border-color:var(--amber)"><b style="color:var(--amber)">🎉 ${esc(hol.name)}</b> <span class="muted" style="font-size:14px">${hol.closed?'— closed today. Any perishables prepped today are waste after close.':'— banks/gov closed, expect it busier. Bump prep and staffing.'}</span></div>`;
  if(ops&&ojrItem&&ojrItem.detail) h+=`<div class="card" style="padding:12px 16px;margin-bottom:16px;background:var(--brand-soft);border-color:var(--brand-line)"><b style="color:var(--brand)"><i class="ti ti-user-star"></i> Today's OJR: ${esc(ojrItem.detail)}</b> <span class="muted" style="font-size:14px">— in charge of the shift today.</span></div>`;
  const celebs=upcomingCelebrations(7);
  if(celebs.length) h+=`<div class="card" style="padding:13px 16px;margin-bottom:16px;background:#FCEBF1;border-color:#F3C6D7"><b style="color:#C43D66"><i class="ti ti-cake"></i> Celebrations coming up</b><div style="margin-top:7px;font-size:14px;line-height:1.75">`+celebs.map(c=>`${c.emoji} ${celebLabel(c)}${c.days<=3?' <b style="color:#C43D66">·</b>':''}`).join('<br>')+`</div><div class="faint" style="font-size:12.5px;margin-top:7px">Plan a little something ahead of time.</div></div>`;
  if(ops) h+=`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(148px,1fr));margin-bottom:18px"><div class="otile" style="cursor:pointer" onclick="go('schedule')"><div class="ol"><i class="ti ti-users"></i>On today</div><div class="ov">${shifts.length}</div></div><div class="otile" style="cursor:pointer" onclick="document.getElementById('todocard').scrollIntoView({behavior:'smooth',block:'center'})"><div class="ol"><i class="ti ti-checkbox"></i>To-dos</div><div class="ov">${td.openCount}</div></div><div class="otile" style="cursor:pointer" onclick="go('checklists')"><div class="ol"><i class="ti ti-spray"></i>Cleanings due</div><div class="ov">${dueRots.length}</div></div></div>`;
  if(ops) h+=buildTodoCard(td);
  if(ops){
    h+=`<div class="sec">On the floor today</div>`;
    if(!shifts.length) h+=`<div class="card" style="padding:20px;text-align:center"><div class="faint">No one scheduled today.</div></div>`;
    else h+=`<div class="card">`+shifts.map(s=>{ const inits=(s.person_name||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase(); return `<div class="row" style="padding:10px 15px;border-bottom:1px solid var(--line)"><span class="av">${esc(inits)}</span><div style="flex:1;min-width:0"><div style="font-weight:600;font-size:14px">${esc(s.person_name||'—')}</div><div class="faint" style="font-size:12.5px">${esc(s.role||'Team')}</div></div><div style="font-size:14px;font-weight:600;color:var(--brand)">${s.start_time?fmtClock(s.start_time):''}${s.end_time?'–'+fmtClock(s.end_time):''}</div></div>`; }).join('')+`</div>`;
  } else {
    if(state.progress && state.progress.size===0){ h+=`<div class="card" style="padding:18px 20px;margin-bottom:16px;background:var(--brand-soft);border-color:var(--brand-line)"><div style="font-weight:700;font-size:15.5px;margin-bottom:5px">👋 Welcome to ${esc((state.settings&&state.settings.academy_name)||'the Academy')}</div><div class="muted" style="font-size:14px;line-height:1.62">This is your space to grow as a leader. Start with <b>Foundations of Leadership</b> below — read each module, jot a quick reflection at the end, and use <b>Community</b> to talk it through with the team. Take it at your own pace.</div></div>`; }
    let _c=null; for(const t of visibleTracks()){ for(const l of trackLessons(t.id)){ if(!isDone(l.id)){ _c={t,l}; break; } } if(_c) break; }
    if(_c){ h+=`<div class="sec">Continue your training</div><div class="card" style="padding:18px 20px;display:flex;align-items:center;gap:16px;margin-bottom:6px"><div style="width:46px;height:46px;border-radius:12px;background:var(--brand);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0"><i class="ti ti-player-play"></i></div><div style="flex:1;min-width:0"><div class="faint" style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;font-weight:600">${esc(_c.t.name)}</div><div style="font-weight:600;font-size:15.5px;margin:3px 0 10px">${esc(_c.l.title)}</div><div class="bar"><i style="width:${trackPct(_c.t.id)}%"></i></div></div><button class="btn pri" style="width:auto;gap:6px" onclick="go('lesson',{tid:'${_c.t.id}',lid:'${_c.l.id}'})">Resume <i class="ti ti-arrow-right"></i></button></div>`; }
    else if(visibleTracks().length){ h+=`<div class="sec">Your training</div><div class="card" style="padding:22px;text-align:center"><div style="font-size:26px;margin-bottom:8px">🎓</div><div style="font-weight:600;margin-bottom:4px">You're all caught up</div><div class="muted" style="font-size:14px">Every module you've been assigned is complete. Nice work.</div></div>`; }
  }
  const _jump = ops ? [['home','Academy','ti-school'],['community','Community','ti-messages'],['schedule','Schedule','ti-calendar-week'],['today','Today','ti-sun']] : [['home','Academy','ti-school'],['journal','Journal','ti-notebook'],['community','Community','ti-messages'],['downloads','Downloads','ti-download']];
  h+=`<div class="sec">Jump in</div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">`+_jump.filter(t=>canSee(t[0])).map((t,i)=>{ const gold=i%2===1; const g=gold?'linear-gradient(135deg,var(--accent),var(--accent-2))':'linear-gradient(135deg,var(--tealmid),var(--tealdark))'; const ic=gold?'#3A2B00':'#fff'; const sh=gold?'rgba(229,168,0,.38)':'rgba(46,125,138,.34)'; return `<div class="entrycard card" style="padding:18px 16px;cursor:pointer;text-align:center" onclick="go('${t[0]}')"><div style="width:50px;height:50px;margin:0 auto 11px;border-radius:12px;background:${g};color:${ic};display:flex;align-items:center;justify-content:center;font-size:26px;box-shadow:0 8px 18px ${sh}"><i class="ti ${t[2]}"></i></div><div style="font-weight:700;font-size:14px">${t[1]}</div></div>`; }).join('')+`</div>`;
  v.innerHTML=`<div class="wbframe">`+h+`</div>`;
}
window.toggleWhyEdit=function(){ const e=document.getElementById('whyEdit'); if(e) e.style.display = (e.style.display==='none'?'block':'none'); };
window.refreshView=async function(){ const v=document.getElementById('view'); if(!v)return; const fn=({whiteboard:vToday,today:vToday})[state.page]; if(fn){ await fn(v); } else { render(); } };
window.addTodo=async function(){ const el=document.getElementById('todoinput'); if(!el)return; const v=(el.value||'').trim(); if(!v)return; el.value=''; await sb.from('day_items').insert({kind:'todo',on_date:isoDate(new Date()),detail:v,done:false,created_by:state.user.id}); await refreshView(); const ne=document.getElementById('todoinput'); if(ne)ne.focus(); };
window.toggleTodo=async function(id,done){ await sb.from('day_items').update({done:!!done, on_date:isoDate(new Date())}).eq('id',id); await refreshView(); };
window.delTodo=async function(id){ await sb.from('day_items').delete().eq('id',id); await refreshView(); };
const REM_UNITS={day:'Days',week:'Weeks',month:'Months',year:'Years'};
function remAdvance(iso,n,unit){ const p=String(iso).split('-').map(Number); let dt=new Date(p[0],p[1]-1,p[2]); n=n||1; if(unit==='day')dt.setDate(dt.getDate()+n); else if(unit==='week')dt.setDate(dt.getDate()+7*n); else if(unit==='year')dt.setFullYear(dt.getFullYear()+n); else { const day=dt.getDate(); dt.setDate(1); dt.setMonth(dt.getMonth()+n); const dim=new Date(dt.getFullYear(),dt.getMonth()+1,0).getDate(); dt.setDate(Math.min(day,dim)); } return isoDate(dt); }
function remDue(r,t){ if(r.active===false) return false; if(!r.next_due) return false; return isoDate(t)>=r.next_due; }
function remPrettyDate(iso){ if(!iso) return ''; const p=String(iso).split('-').map(Number); return new Date(p[0],p[1]-1,p[2]).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}); }
function remCadenceLabel(r){ const n=r.every_n||1; const u=r.unit||'month'; if(n===1) return ({day:'Daily',week:'Weekly',month:'Monthly',year:'Yearly'})[u]||'Recurring'; return 'Every '+n+' '+(REM_UNITS[u]||'Months').toLowerCase(); }
window.toggleRemPanel=function(){ const e=document.getElementById('remPanel'); if(e) e.style.display=(e.style.display==='none'?'block':'none'); };
window.addReminder=async function(){ const ti=document.getElementById('remTitle'); if(!ti)return; const t=(ti.value||'').trim(); if(!t)return; const n=Math.max(1,parseInt((document.getElementById('remEvery')||{}).value)||1); const u=(document.getElementById('remUnit')||{}).value||'month'; const nd=(document.getElementById('remNext')||{}).value||isoDate(new Date()); await sb.from('reminders').insert({title:t,every_n:n,unit:u,next_due:nd,cadence:u,created_by:state.user.id}); await refreshView(); const p=document.getElementById('remPanel'); if(p)p.style.display='block'; };
window.delReminder=async function(id){ await sb.from('reminders').delete().eq('id',id); await refreshView(); const p=document.getElementById('remPanel'); if(p)p.style.display='block'; };
window.doneReminder=async function(id){ const r=(await sb.from('reminders').select('*').eq('id',id)).data[0]; if(!r)return; const todayIso=isoDate(new Date()); let nd=r.next_due||todayIso; let g=0; do{ nd=remAdvance(nd,r.every_n||1,r.unit||'month'); g++; }while(nd<=todayIso&&g<400); await sb.from('reminders').update({next_due:nd,last_done:todayIso}).eq('id',id); await refreshView(); };
async function loadTodoData(iso,today){ const [rtodo,rrem]=await Promise.all([ sb.from('day_items').select('*').eq('kind','todo').order('created_at'), sb.from('reminders').select('*').order('next_due') ]); const allTodos=(rtodo.data||[]); const todoItems=allTodos.filter(t=>!t.done||t.on_date===iso).sort((a,b)=>((a.done?1:0)-(b.done?1:0))||(a.created_at||'').localeCompare(b.created_at||'')); const todos=allTodos.filter(t=>!t.done); const allRems=(rrem.data||[]); const dueRems=allRems.filter(r=>remDue(r,today)); return {todoItems,todos,allRems,dueRems,openCount:todos.length+dueRems.length}; }
function buildTodoCard(d){ const dueRems=d.dueRems,todoItems=d.todoItems,allRems=d.allRems,openCount=d.openCount;
  const remRows=dueRems.map(r=>`<div class="row" style="align-items:center;gap:11px;padding:8px 0;border-bottom:1px solid var(--line)"><span onclick="doneReminder('${r.id}')" title="Mark done for this cycle" style="width:22px;height:22px;border-radius:8px;border:2px solid var(--accent-2);background:transparent;cursor:pointer;flex-shrink:0"></span><span style="flex:1;min-width:0;font-size:14px;color:var(--ink)">${esc(r.title||'')}</span><span style="flex-shrink:0;display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:700;color:var(--accent-ink);background:var(--accent-soft);border:1px solid var(--accent-line);border-radius:999px;padding:2px 8px"><i class="ti ti-repeat" style="font-size:12.5px"></i>${remCadenceLabel(r)}</span></div>`).join('');
  const todoRows=todoItems.map(t=>`<div class="row" style="align-items:center;gap:11px;padding:8px 0;border-bottom:1px solid var(--line)"><span onclick="toggleTodo('${t.id}',${t.done?0:1})" style="width:22px;height:22px;border-radius:8px;border:2px solid ${t.done?'var(--brand)':'var(--line2)'};background:${t.done?'var(--brand)':'transparent'};color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;font-size:14px">${t.done?'<i class="ti ti-check"></i>':''}</span><span style="flex:1;min-width:0;font-size:14px;${t.done?'text-decoration:line-through;color:var(--muted)':'color:var(--ink)'}">${esc(t.detail||'')}</span><span onclick="delTodo('${t.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;flex-shrink:0" title="Remove"><i class="ti ti-x"></i></span></div>`).join('');
  const remList=allRems.length?allRems.map(r=>`<div class="row" style="align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--line)"><span style="flex:1;min-width:0;font-size:14px;color:var(--ink)">${esc(r.title||'')}</span><span style="font-size:12.5px;color:var(--muted);flex-shrink:0">${remCadenceLabel(r)}${r.next_due?' · next '+remPrettyDate(r.next_due):''}</span><span onclick="delReminder('${r.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;flex-shrink:0" title="Delete reminder"><i class="ti ti-trash"></i></span></div>`).join(''):`<div class="faint" style="font-size:14px">No reminders yet. Add one below.</div>`;
  const remPanel=`<div id="remPanel" style="display:none;margin-top:14px;padding-top:14px;border-top:1px dashed var(--line2)"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:10px"><i class="ti ti-repeat"></i> Recurring reminders</div>${remList}<div style="margin-top:12px;display:flex;flex-direction:column;gap:8px"><input id="remTitle" placeholder="Reminder — e.g. Change the water filter" onkeydown="if(event.key==='Enter')addReminder()" style=""/><div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><span style="font-size:14px;color:var(--muted)">Repeats every</span><input id="remEvery" type="number" min="1" value="1" style="width:60px"/><select id="remUnit" style=""><option value="day">Days</option><option value="week">Weeks</option><option value="month" selected>Months</option><option value="year">Years</option></select><span style="font-size:14px;color:var(--muted)">next due</span><input id="remNext" type="date" value="${isoDate(new Date())}" style=""/><button class="btn pri" style="width:auto;padding:9px 17px;margin-left:auto" onclick="addReminder()">Add reminder</button></div></div></div>`;
  const empty=(!todoItems.length&&!dueRems.length)?`<div class="faint" style="font-size:14px;padding:2px 0 4px">Nothing on the list. Add a to-do below, or set a recurring reminder.</div>`:'';
  return `<div id="todocard" style="border:1px solid #C0DD97;border-left:5px solid #639922;background:#F3F8EA;border-radius:12px;padding:15px 17px;margin-bottom:18px"><div class="row" style="align-items:center;margin-bottom:${(todoItems.length||dueRems.length)?'11':'6'}px"><span style="display:inline-flex;align-items:center;gap:7px;font-size:14px;font-weight:800;color:#27500A"><i class="ti ti-checkbox" style="font-size:18px;color:#3B6D11"></i>To-dos today</span><span style="margin-left:auto;display:inline-flex;gap:10px;align-items:center">${openCount?`<span style="font-size:12.5px;font-weight:700;color:var(--muted)">${openCount} open</span>`:''}<button onclick="toggleRemPanel()" class="btn" style="width:auto;padding:5px 11px;font-size:12.5px;gap:5px"><i class="ti ti-repeat"></i> Reminders</button></span></div>${empty}${remRows}${todoRows}<div class="row" style="gap:8px;margin-top:12px"><input id="todoinput" placeholder="Add a to-do for today…" onkeydown="if(event.key==='Enter')addTodo()" style="flex:1;min-width:0"/><button class="btn pri" style="width:auto;padding:9px 17px" onclick="addTodo()">Add</button></div>${remPanel}</div>`;
}
// The why, shown once at the start of each person's day. Seen every open it becomes wallpaper; seen once, at the top of a shift, it lands.
window.showWhyMoment=function(mtext,vtext,force){
  if(!mtext&&!vtext) return;
  var k,today;
  try{ k='sw_why_seen_'+((state.user&&state.user.id)||'anon'); today=isoDate(new Date()); if(!force && localStorage.getItem(k)===today) return; }catch(e){ if(!force) return; }
  if(document.getElementById('whyMoment')) return;
  var dstr=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  var lab='font-size:11px;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--accent);margin-bottom:10px';
  var stmt='font-size:clamp(24px,5.2vw,34px);font-weight:800;line-height:1.18;letter-spacing:-.01em;color:#fff';
  var m=document.createElement('div'); m.id='whyMoment';
  m.style.cssText='position:fixed;inset:0;z-index:10000;overflow:hidden;background:linear-gradient(135deg,var(--tealdark) 0%,var(--tealmid) 52%,var(--teallite) 100%)';
  // the hero's tile SVG is sized for a short banner; on a full screen it would stretch huge, so scale the viewBox to keep the same tile density
  var _sc=2.1, _vw=Math.max(160,Math.round((window.innerWidth||900)/_sc)), _vh=Math.max(160,Math.round((window.innerHeight||700)/_sc));
  var _tile='<svg class="phero-svg" width="100%" height="100%" viewBox="0 0 '+_vw+' '+_vh+'" preserveAspectRatio="none"><defs><pattern id="swtilewhy" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M20 0 L40 20 L20 40 L0 20 Z" fill="none" stroke="#EAF7FA" stroke-width="1.1"/><circle cx="20" cy="20" r="2.2" fill="#EAF7FA"/><path d="M20 6 L20 34 M6 20 L34 20" stroke="#EAF7FA" stroke-width=".7"/></pattern></defs><rect width="'+_vw+'" height="'+_vh+'" fill="url(#swtilewhy)" opacity=".13"/></svg>'
    /* The heart outline behind the hero went the same way as the sparkles: one more mark
       competing with the greeting in front of it, and doing no work. */
      m.innerHTML=_tile
    +'<div style="position:relative;z-index:2;min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 28px;overflow:auto;box-sizing:border-box">'
    +'<div style="width:100%;max-width:600px">'
    +'<div style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:7px">Every shift</div><div style="color:#DCEEF1;font-size:14px;margin-bottom:40px">'+esc(dstr)+'</div>'
    +(mtext?'<div style="'+lab+'">Mission</div><div style="'+stmt+'">'+esc(mtext)+'</div>':'')
    +((mtext&&vtext)?'<div style="height:1px;background:rgba(255,255,255,.3);margin:30px 0"></div>':'')
    +(vtext?'<div style="'+lab+'">Vision</div><div style="'+stmt+'">'+esc(vtext)+'</div>':'')
    +'<button id="whyGo" style="width:100%;margin-top:44px;border:none;background:var(--accent);color:#3A2B00;font-weight:800;border-radius:999px;padding:14px;font-size:14px;font-family:inherit;cursor:pointer;box-shadow:0 6px 16px rgba(244,196,60,.42)">Start my shift</button>'
    +'</div></div>';
  document.body.appendChild(m);
  try{ localStorage.setItem(k,today); }catch(e){}
  m.querySelector('#whyGo').onclick=function(){ var e=document.getElementById('whyMoment'); if(e)e.remove(); };
};
// Drag a shift to another person or another day. Desktop drag-and-drop; the click-to-edit behaviour is untouched.
window.schDragStart=function(e){
  var c=e.target&&e.target.closest?e.target.closest('.scard'):null; if(!c) return;
  var sid=c.getAttribute('data-sid'); if(!sid) return;
  window._schDragSid=sid;
  try{ e.dataTransfer.setData('text/plain',sid); e.dataTransfer.effectAllowed='move'; }catch(_){}
  c.classList.add('dragging');
};
window.schDragEnd=function(e){
  var c=e.target&&e.target.closest?e.target.closest('.scard'):null; if(c) c.classList.remove('dragging');
  window._schDragSid=null;
  try{ document.querySelectorAll('.daycell.dragover').forEach(function(x){ x.classList.remove('dragover'); }); }catch(_){}
};
window.schDragOver=function(e){
  if(!window._schDragSid) return;
  e.preventDefault(); try{ e.dataTransfer.dropEffect='move'; }catch(_){}
  var c=e.currentTarget; if(!c) return;
  // red target if this person can't work that day, so you see it before you let go
  c.classList.add(c.getAttribute('data-bad')?'dragover-bad':'dragover');
};
window.schDragLeave=function(e){ var c=e.currentTarget; if(c){ c.classList.remove('dragover'); c.classList.remove('dragover-bad'); } };
window.schDrop=async function(e){
  e.preventDefault();
  var cell=e.currentTarget; if(cell){ cell.classList.remove('dragover'); cell.classList.remove('dragover-bad'); }
  var sid=window._schDragSid; if(!sid){ try{ sid=e.dataTransfer.getData('text/plain'); }catch(_){} }
  window._schDragSid=null;
  if(!sid||!cell) return;
  var nm=cell.getAttribute('data-nm'), iso=cell.getAttribute('data-iso');
  if(!nm||!iso) return;
  // move it in the UI straight away so it lands where you dropped it, instead of snapping back while the save round-trips
  var chip=document.querySelector('.scard[data-sid="'+sid+'"]'), from=chip&&chip.parentNode;
  if(chip){ chip.classList.remove('dragging'); var hint=cell.querySelector('.addhint'); if(hint) cell.insertBefore(chip,hint); else cell.appendChild(chip);
    // reflect the conflict immediately so it turns red the moment it lands, not after the refresh
    if(cell.getAttribute('data-bad')){ chip.classList.add('conflict'); chip.title=cell.getAttribute('data-badwhy')||''; } else { chip.classList.remove('conflict'); chip.removeAttribute('title'); }
  }
  var r=await sb.from('shifts').update({person_name:nm,on_date:iso}).eq('id',sid);
  if(r&&r.error){ if(chip&&from) from.appendChild(chip); alert('Could not move that shift: '+r.error.message); return; }
  var b=document.getElementById('schbody'); if(b&&typeof schBoard==='function') schBoard(b);
};
window.saveMV=async function(){ const m=(document.getElementById('wbmission')||{}).value||''; const vv=(document.getElementById('wbvision')||{}).value||''; for(const [k,val] of [['mission',m.trim()],['vision',vv.trim()]]){
    const _rk=await window._replaceKind(k, val? {kind:k,detail:val,title:k,created_by:state.user.id} : []);
    if(!_rk.ok){ alert(window._replaceMsg(_rk)); return; }
  } go('today'); };
async function vCostSmart(v){
  const today=new Date();
  setTitle('Cost-Smart Schedule','Staff to your real demand, hour by hour');
  v.innerHTML='<div class="muted">Crunching your history…</div>';
  const [rs,rp,rc,rbet]=await Promise.all([
    sb.from('day_items').select('on_date,detail').eq('kind','hourly'),
    sb.from('day_items').select('on_date,detail').eq('kind','punch'),
    sb.from('day_items').select('*').eq('kind','csconfig').limit(1),
    sb.from('day_items').select('detail').eq('kind','laborbet')
  ]);
  let cfg={}; try{ if(rc.data&&rc.data[0]) cfg=JSON.parse(rc.data[0].detail||'{}'); }catch(e){}
  const _bets=(rbet.data||[]).map(r=>{try{const dd=JSON.parse(r.detail||'{}');const _hh=t=>t?(+t.slice(0,2))+(+t.slice(3,5))/60:0;return {days:dd.days||[],sh:_hh(dd.start),eh:_hh(dd.end)};}catch(e){return null;}}).filter(Boolean);
  const isProt=(dw,H)=>_bets.some(b=>b.days.indexOf(dw)>=0 && b.eh>b.sh && H>=Math.floor(b.sh) && H<Math.ceil(b.eh));
  const protCount=_bets.reduce((a,b)=>a+(b.days.length*Math.max(0,Math.ceil(b.eh)-Math.floor(b.sh))),0);
  const parseHM=s=>{ if(!s||String(s).length<16) return null; const h=+String(s).slice(11,13), m=+String(s).slice(14,16); if(isNaN(h)||isNaN(m))return null; return h*60+m; };
  // punches are stored in UTC; restaurant runs America/Phoenix = UTC-7 year-round (no DST). Convert to local minutes.
  const toLoc=s=>{ const m=parseHM(s); return m==null?null:((((m-420)%1440)+1440)%1440); };
  const sAgg={}, sDays={}, lAgg={}, lDays={}, tAgg={}, tDays={};
  (rs.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); (sDays[dw]=sDays[dw]||new Set()).add(row.on_date); const A=(sAgg[dw]=sAgg[dw]||{}); const bh=d.byHour||{}; for(const hh in bh){ A[+hh]=(A[+hh]||0)+(+bh[hh]||0); } if(d.byHourTxns){ (tDays[dw]=tDays[dw]||new Set()).add(row.on_date); const T=(tAgg[dw]=tAgg[dw]||{}); for(const hh in d.byHourTxns){ T[+hh]=(T[+hh]||0)+(+d.byHourTxns[hh]||0); } } });
  (rp.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); const A=(lAgg[dw]=lAgg[dw]||{}); let any=false; (d.sessions||[]).forEach(s=>{ const a=toLoc(s.in), b=toLoc(s.out); if(a==null||b==null)return; let bb=b; if(bb<a)bb+=1440; for(let H=0;H<24;H++){ const hs=H*60,he=hs+60; const ov=Math.max(0,Math.min(bb,he)-Math.max(a,hs)); if(ov>0){A[H]=(A[H]||0)+ov/60; any=true;} } }); if(any)(lDays[dw]=lDays[dw]||new Set()).add(row.on_date); });
  const DOWS=[['Mon',1],['Tue',2],['Wed',3],['Thu',4],['Fri',5],['Sat',6],['Sun',0]];
  const dow=(state.ctx.csDow!=null)?+state.ctx.csDow:today.getDay();
  const sd=(sDays[dow]?sDays[dow].size:0), ld=(lDays[dow]?lDays[dow].size:0);
  const avgSalesH={}, avgLaborH={}; let totSales=0, totLabor=0;
  for(let H=0;H<24;H++){ const s=sd?((sAgg[dow]||{})[H]||0)/sd:0; const l=ld?((lAgg[dow]||{})[H]||0)/ld:0; avgSalesH[H]=s; avgLaborH[H]=l; totSales+=s; totLabor+=l; }
  const tdc=(tDays[dow]?tDays[dow].size:0); const avgTxnsH={}; let totTxns=0;
  for(let H=0;H<24;H++){ const t=tdc?((tAgg[dow]||{})[H]||0)/tdc:0; avgTxnsH[H]=t; totTxns+=t; }
  const overallTPLH= totLabor>0? totTxns/totLabor : 0;
  const openHours=[]; for(let H=0;H<24;H++){ if(avgSalesH[H]>2) openHours.push(H); }
  const maxSales=Math.max(1,...openHours.map(H=>avgSalesH[H]));
  const overallSPLH= totLabor>0? totSales/totLabor : 0;
  const target = +cfg.splhTarget || (overallSPLH>0?Math.round(overallSPLH/5)*5:40);
  const fmt$=n=>'$'+Math.round(n).toLocaleString();
  const hourLbl=H=>{ const ap=H<12?'a':'p'; let h12=H%12; if(h12===0)h12=12; return h12+ap; };
  const dowName=DOWS.find(d=>d[1]===dow)[0];
  let helpHidden=false; try{ helpHidden=localStorage.getItem('cs_help_hidden')==='1'; }catch(e){}
  const helpCard=`<div class="card" style="padding:0;margin-bottom:16px;overflow:hidden;border-color:var(--brand-line)"><div onclick="csToggleHelp()" style="cursor:pointer;display:flex;align-items:center;gap:8px;padding:12px 16px;background:var(--brand-soft)"><i class="ti ti-help" style="color:var(--brand);font-size:18px"></i><span style="font-weight:800;font-size:14px;color:var(--brand)">How to read this</span><i id="csHelpChev" class="ti ti-chevron-${helpHidden?'down':'up'}" style="margin-left:auto;color:var(--brand)"></i></div><div id="csHelpBody" style="display:${helpHidden?'none':'block'};padding:15px 18px;font-size:14px;line-height:1.62;color:var(--ink)"><p style="margin:0 0 11px">This looks at your real Toast history &mdash; about a year of sales and who was clocked in &mdash; <b>hour by hour</b>, for the day you pick up top.</p><p style="margin:0 0 6px">Every row is one hour. Three numbers to watch:</p><div style="margin:0 0 12px"><div style="padding:6px 0;border-bottom:1px solid var(--line)"><b>Avg sales</b> &mdash; what you rang up that hour, on a typical ${dowName}.</div><div style="padding:6px 0;border-bottom:1px solid var(--line)"><b>Now</b> &mdash; how many people you actually had working.</div><div style="padding:6px 0"><b style="color:#6D3FD6">Smart</b> &mdash; how many you'd need to hit the target you set.</div></div><p style="margin:0 0 12px"><span style="display:inline-block;width:12px;height:12px;border-radius:5px;background:linear-gradient(90deg,#E8A33C,#F0C05A);vertical-align:middle;margin-right:6px"></span><b>An amber hour</b> means you had more people on than the sales needed. That&rsquo;s where you can trim a shift or send someone home a little early.</p><div style="background:var(--bg);border-radius:12px;padding:13px 15px"><div style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;font-weight:600;color:var(--ink);margin-bottom:8px">Do this</div><div style="margin-bottom:5px"><b>1.</b> Pick a day at the top.</div><div style="margin-bottom:5px"><b>2.</b> Set your target &mdash; how hard you want each hour of labor to work. Not sure? Start with the number it fills in.</div><div><b>3.</b> Look at the amber rows, and the weekly savings at the bottom.</div></div><p style="margin:11px 0 0;color:var(--muted);font-size:12.5px">It&rsquo;s a guide, not a boss &mdash; always protect your rush and your service.</p></div></div>`;
  let h='';
  if(!sd){ h+=`<div class="card" style="padding:22px;text-align:center"><div class="faint">No sales history for ${dowName} yet.</div></div>`; v.innerHTML=h; return; }
  const avgWage=+cfg.avgWage||15; const minCov=+cfg.minCov||2; const minClose=+cfg.minClose||3; const mode=['pct','tplh'].includes(cfg.mode)?cfg.mode:'splh'; const pctTarget=+cfg.pctTarget||25; const tplhTarget=+cfg.tplhTarget||(overallTPLH>0?Math.max(1,Math.round(overallTPLH)):6);
  const needMetric=(s,t)=> mode==='pct'?Math.round((pctTarget/100*s)/avgWage) : mode==='tplh'?Math.round((t||0)/tplhTarget) : Math.round(s/target);
  const floorFor=(H,oh)=> (oh&&oh.length&&H>=oh[oh.length-2])?Math.max(minCov,minClose):minCov;
  const needFor=(s,t,H,oh)=> Math.max(needMetric(s,t), floorFor(H,oh));
  const tgtLabel=mode==='pct'?pctTarget+'% labor target':mode==='tplh'?tplhTarget+' transactions/labor-hr target':'$'+target+'/hr target';
  const _inp='padding:7px 9px;border:1px solid var(--line2);border-radius:8px;font-family:inherit;font-size:14px;background:var(--card);color:var(--ink)';
  const _pill=on=>`padding:6px 13px;border-radius:999px;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit;border:1px solid ${on?'transparent':'var(--line2)'};${on?'background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff':'background:var(--card);color:var(--ink)'}`;
  const idealH={}; let idealPH=0;
  openHours.forEach(H=>{ const need=needFor(avgSalesH[H], avgTxnsH[H], H, openHours); idealH[H]=need; idealPH+=need; });
  const idealCost=idealPH*avgWage, actualCost=totLabor*avgWage, gap=actualCost-idealCost;
  const actPct=totSales>0?actualCost/totSales*100:0, idealPct=totSales>0?idealCost/totSales*100:0;
  let wkCutHrs=0, wkSalesTot=0, wkLaborTot=0; const fixes=[]; const dowShort={0:'Sun',1:'Mon',2:'Tue',3:'Wed',4:'Thu',5:'Fri',6:'Sat'};
  [0,1,2,3,4,5,6].forEach(dw=>{ const sdw=(sDays[dw]?sDays[dw].size:0), ldw=(lDays[dw]?lDays[dw].size:0), tdw=(tDays[dw]?tDays[dw].size:0); if(!sdw)return; const oh=[]; for(let H=0;H<24;H++){ if(((sAgg[dw]||{})[H]||0)/sdw>2) oh.push(H); } let cur=null; oh.forEach(H=>{ const s=((sAgg[dw]||{})[H]||0)/sdw; const l=ldw?((lAgg[dw]||{})[H]||0)/ldw:0; const t=tdw?((tAgg[dw]||{})[H]||0)/tdw:0; wkSalesTot+=s; wkLaborTot+=l; const need=needFor(s,t,H,oh); const over=l-need; if(ldw&&over>=0.5&&!isProt(dw,H)){ wkCutHrs+=over; if(cur&&cur.endH===H-1){ cur.endH=H; cur.overSum+=over; cur.sales+=s; } else { cur={dw,startH:H,endH:H,overSum:over,sales:s}; fixes.push(cur); } } else { cur=null; } }); });
  fixes.forEach(f=>{ f.saveWk=f.overSum*avgWage; }); fixes.sort((a,b)=>b.saveWk-a.saveWk); const topFixes=fixes.filter(f=>f.overSum>=1).slice(0,5); // only surface real windows (≥1 labor-hour) — don't nag over a half-shift
  const wkGap=wkCutHrs*avgWage; const wkLaborCost=wkLaborTot*avgWage; const wkPct=wkSalesTot>0?wkLaborCost/wkSalesTot*100:0; const wkSPLH=wkLaborTot>0?wkSalesTot/wkLaborTot:0; const hrRange=(a,b)=>hourLbl(a)+'&ndash;'+hourLbl(b+1);
  // ---- default view: one number + one action; everything else behind a toggle ----
  const _M3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const _ws0=weekStart(new Date()); const _wkOpt=o=>{ const d=new Date(_ws0); d.setDate(d.getDate()+o*7); return isoDate(d); };
  const _wkLab=iso=>{ const d=new Date(iso+'T00:00'), e=new Date(d); e.setDate(e.getDate()+6); return _M3[d.getMonth()]+' '+d.getDate()+' &ndash; '+_M3[e.getMonth()]+' '+e.getDate(); };
  if(!state.ctx.csBuildWk) state.ctx.csBuildWk=_wkOpt(1);
  const _selWk=state.ctx.csBuildWk;
  const _wkOptHtml=[[0,'This week'],[1,'Next week'],[2,'Week after']].map(o=>`<option value="${_wkOpt(o[0])}" ${_selWk===_wkOpt(o[0])?'selected':''}>${o[1]} &mdash; ${_wkLab(_wkOpt(o[0]))}</option>`).join('');
  const _big=(topFixes&&topFixes.length)?topFixes[0]:null;
  h+=`<div class="card" style="padding:0;overflow:hidden;margin-bottom:12px;border-color:var(--brand-line)"><div style="padding:16px 18px 15px;background:linear-gradient(135deg,var(--brand-soft),#FFFDF9)"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">Your biggest opportunity</div>${!ld?`<div class="faint" style="font-size:14px">Labor history is still loading &mdash; your top move shows up once it's in.</div>`:(_big?`<div style="font-size:18px;font-weight:800;color:var(--ink);line-height:1.3">${dowShort[_big.dw]} ${hrRange(_big.startH,_big.endH)} &mdash; trim about ${_big.overSum.toFixed(1)} labor-hours</div><div style="font-size:15.5px;color:var(--accent-ink);font-weight:800;margin-top:4px">&asymp; ${fmt$(_big.saveWk)}/week &middot; ~${fmt$(_big.saveWk*52)}/yr</div>`:`<div style="font-size:18px;font-weight:800;color:var(--tealdark)"><i class="ti ti-circle-check"></i> You're dialed in &mdash; nothing worth trimming right now.</div>`)}${ld?`<div class="faint" style="font-size:12.5px;margin-top:10px">This week you're running <b>${wkPct.toFixed(0)}% of sales</b> on labor &middot; <b>$${Math.round(wkSPLH)}</b> per labor hour, against your ${tgtLabel}.</div>`:''}</div></div>`;
  h+=`<div class="card" style="padding:16px 18px;margin-bottom:12px;border-color:var(--brand-line)"><div class="row" style="align-items:center;gap:12px"><div style="width:46px;height:46px;border-radius:12px;background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff;display:flex;align-items:center;justify-content:center;font-size:26px;flex-shrink:0"><i class="ti ti-calendar-plus"></i></div><div style="flex:1;min-width:0"><div style="font-weight:800;font-size:15.5px;color:var(--ink)">Preview the leaner week</div><div style="font-size:14px;color:var(--muted);margin-top:2px">Builds a proposal to this target with your real team &mdash; <b>without touching your current schedule</b>. See it, then apply it or throw it away.</div></div></div><div class="row" style="align-items:center;gap:9px;margin-top:12px"><span style="font-size:14px;color:var(--muted);font-weight:700;white-space:nowrap">Preview for</span><select id="csBuildWkSel" onchange="state.ctx.csBuildWk=this.value" style="flex:1">${_wkOptHtml}</select></div><button class="btn pri" style="width:100%;margin-top:10px;padding:11px" onclick="csBuildSchedule()"><i class="ti ti-eye"></i> Preview my schedule</button></div>`;
  let _csDetOpen=false; try{ _csDetOpen=localStorage.getItem('cs_detail_open')==='1'; }catch(e){}
  h+=`<div onclick="csToggleDetail()" style="cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;padding:11px;margin-bottom:10px;border:1px solid var(--line2);border-radius:12px;background:var(--card)"><span style="font-weight:700;font-size:14px;color:var(--brand)">Show the full breakdown</span><i id="csDetChev" class="ti ti-chevron-${_csDetOpen?'up':'down'}" style="color:var(--brand)"></i></div>`;
  h+=`<div id="csDetail" style="display:${_csDetOpen?'block':'none'}">`;
  h+=helpCard;
  h+=`<div class="card" style="padding:16px 18px;margin-bottom:14px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">Where you are</div><div style="font-size:15.5px;line-height:1.6;color:var(--ink)">In an average week you do <b>${fmt$(wkSalesTot)}</b> in sales on <b>${wkLaborTot.toFixed(0)} labor hours</b>${ld?` &mdash; about <b>${fmt$(wkLaborCost)}</b>, or <b>${wkPct.toFixed(0)}%</b> of sales, at <b>$${Math.round(wkSPLH)}</b> of sales for every hour of staff.`:`. <span class="faint">(Labor history is still loading.)</span>`}</div></div>`;
  h+=`<div class="card" style="padding:16px 18px;margin-bottom:14px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:10px">Your biggest fixes</div>`+(!ld?`<div class="faint" style="font-size:14px">Labor history is still loading &mdash; the ranked fixes show up once it's in.</div>`:(!topFixes.length?`<div style="font-size:14px;color:var(--tealdark)"><i class="ti ti-circle-check"></i> <b>You're dialed in.</b> Nothing worth changing this week. Cutting past this starts to risk your service and your growth &mdash; a schedule run this well is worth protecting.</div>`:topFixes.map((f,i)=>`<div class="row" style="align-items:flex-start;gap:11px;padding:9px 0;border-bottom:1px solid var(--line)"><div style="width:24px;height:24px;border-radius:50%;background:var(--accent-soft);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12.5px;flex-shrink:0">${i+1}</div><div style="flex:1;min-width:0"><div style="font-size:14px;color:var(--ink);line-height:1.5"><b>${dowShort[f.dw]} ${hrRange(f.startH,f.endH)}</b> &mdash; you carry about <b>${f.overSum.toFixed(1)} more labor-hours</b> than the ${fmt$(f.sales)} of sales needs.</div><div style="font-size:14px;color:var(--accent-ink);font-weight:700;margin-top:2px">Trimming it &asymp; ${fmt$(f.saveWk)}/week (~${fmt$(f.saveWk*52)}/yr).</div></div></div>`).join('')))+`</div>`;
  h+=`<div class="card" style="padding:14px 16px;margin-bottom:14px;border-left:4px solid var(--brand)"><div style="font-size:14px;color:var(--ink);line-height:1.6"><b>Before you trim:</b> not all labor is cost. Some of it is an investment in growth &mdash; a daypart you're building, or service that turns guests into regulars. Cost-Smart sees the cost; it can't see your strategy. Cut the waste, and protect the bets on purpose.${protCount?` <b style="color:var(--tealdark)">Right now it's protecting ${protCount} investment hour${protCount!==1?'s':''} you've declared &mdash; those won't show as waste.</b>`:''}</div><div class="row" style="margin-top:9px;gap:16px;flex-wrap:wrap"><span onclick="csLearnLabor()" style="color:var(--brand);font-weight:700;cursor:pointer;font-size:14px">&#9788; Learn how to think about labor &rarr;</span><span onclick="csInvest()" style="color:var(--accent-ink);font-weight:700;cursor:pointer;font-size:14px">&#127793; Plan a labor investment &rarr;</span></div></div>`;
  if(ld){ h+=`<div class="row" style="margin-bottom:14px"><button class="btn" style="width:auto;padding:10px 16px;font-size:14px" onclick="csReport()"><i class="ti ti-file-text"></i> Print these as a report for your team</button></div>`; }
  if(ld && wkGap>1){ h+=`<div class="card" style="padding:16px 18px;margin-bottom:14px;background:linear-gradient(135deg,var(--accent-soft),#FFFDF6);border-color:var(--accent-line)"><div class="row" style="align-items:center;gap:12px"><div style="width:46px;height:46px;border-radius:12px;background:linear-gradient(135deg,var(--accent),var(--accent-2));color:#3A2B00;display:flex;align-items:center;justify-content:center;font-size:26px;flex-shrink:0"><i class="ti ti-coin"></i></div><div><div style="font-size:26px;font-weight:800;color:var(--accent-ink)">~${fmt$(wkGap)} a week</div><div style="font-size:14px;color:var(--ink)">of labor is above your ${tgtLabel} &mdash; roughly <b>${fmt$(wkGap*52)} a year</b>. Fix the spots above and that's what you get back.</div></div></div></div>`; }
  h+=`<div class="card" style="padding:14px 16px;margin-bottom:14px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:10px">What you're aiming for</div><div class="row" style="gap:7px;margin-bottom:11px"><button onclick="csSaveTarget('splh')" style="${_pill(mode==='splh')}">Sales / labor hr</button><button onclick="csSaveTarget('pct')" style="${_pill(mode==='pct')}">Labor % of sales</button><button onclick="csSaveTarget('tplh')" style="${_pill(mode==='tplh')}">Transactions / labor hr</button></div><div class="row" style="align-items:center;gap:8px;flex-wrap:wrap"><span id="csSplhWrap" style="display:${mode==='splh'?'inline-flex':'none'};align-items:center;gap:8px"><span style="font-size:14px;color:var(--muted)">Aim for $</span><input id="csTarget" type="number" min="1" value="${target}" style="width:64px;${_inp}"/><span style="font-size:14px;color:var(--muted)">/ labor hr</span></span><span id="csPctWrap" style="display:${mode==='pct'?'inline-flex':'none'};align-items:center;gap:8px"><span style="font-size:14px;color:var(--muted)">Keep labor at</span><input id="csPct" type="number" min="1" max="60" value="${pctTarget}" style="width:54px;${_inp}"/><span style="font-size:14px;color:var(--muted)">% of sales</span></span><span id="csTplhWrap" style="display:${mode==='tplh'?'inline-flex':'none'};align-items:center;gap:8px"><span style="font-size:14px;color:var(--muted)">Aim for</span><input id="csTplh" type="number" min="1" value="${tplhTarget}" style="width:54px;${_inp}"/><span style="font-size:14px;color:var(--muted)">transactions / labor hr</span></span><span style="font-size:14px;color:var(--muted)">&middot; never below</span><input id="csMin" type="number" min="1" value="${minCov}" style="width:40px;${_inp}"/><span style="font-size:14px;color:var(--muted)">&middot; close with</span><input id="csMinClose" type="number" min="1" value="${minClose}" style="width:40px;${_inp}"/><span style="font-size:14px;color:var(--muted)">&middot; wage $</span><input id="csWage" type="number" min="1" step="0.5" value="${avgWage}" style="width:58px;${_inp}"/><button class="btn pri" style="width:auto;padding:7px 15px;margin-left:auto" onclick="csSaveTarget('${mode}')">Update</button></div><div class="faint" style="font-size:12.5px;margin-top:8px">Amber hours run heavier than your ${tgtLabel}. &ldquo;Smart&rdquo; is the staffing that hits it.</div></div>`;
  if(mode==='tplh' && !tdc){ h+=`<div class="card" style="padding:13px 16px;margin-bottom:14px;background:var(--accent-soft);border-color:var(--accent-line)"><div style="font-size:14px;color:var(--accent-ink);line-height:1.5"><i class="ti ti-clock"></i> Transaction counts for ${dowName} are still loading from Toast — the backfill runs over the next couple hours. Sales-per-labor-hour and Labor-% work fully right now.</div></div>`; }
  // (model + week scan computed above, before the report sections)
  const rows=openHours.map(H=>{ const s=avgSalesH[H], l=avgLaborH[H]; const splh=l>0?s/l:0; const need=idealH[H]; const w=Math.round(s/maxSales*100); const over=l>0&&(l-need)>=0.5; const good=l>0&&!over; const barc=good?'linear-gradient(90deg,var(--tealmid),var(--teallite))':(l>0?'linear-gradient(90deg,#E8A33C,#F0C05A)':'linear-gradient(90deg,var(--tealmid),var(--teallite))'); const splhTxt=l>0?'$'+Math.round(splh):'—'; const splhColor=l>0?(good?'var(--tealdark)':'#B45309'):'var(--muted)';
    return `<div class="row" style="align-items:center;gap:9px;padding:7px 0;border-bottom:1px solid var(--line)"><div style="width:40px;font-size:14px;font-weight:700;color:var(--ink);flex-shrink:0">${hourLbl(H)}</div><div style="flex:1;min-width:0;background:var(--bg);border-radius:8px;height:26px;position:relative;overflow:hidden"><div style="position:absolute;left:0;top:0;bottom:0;width:${w}%;background:${barc};border-radius:8px"></div><span style="position:absolute;left:8px;top:50%;transform:translateY(-50%);font-size:12.5px;font-weight:700;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.3)">${fmt$(s)}</span></div><div style="width:44px;text-align:right;font-size:12.5px;flex-shrink:0;color:${over?'#B45309':'var(--muted)'};font-weight:${over?'700':'400'}">${l>0?l.toFixed(1):'—'}</div><div style="width:44px;text-align:right;font-size:14px;font-weight:800;color:var(--tealdark);flex-shrink:0">${need}</div><div style="width:44px;text-align:right;font-size:14px;font-weight:800;color:${splhColor};flex-shrink:0">${splhTxt}</div></div>`;
  }).join('');
  h+=`<div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin:22px 0 10px">The hour-by-hour detail</div>`;
  h+=`<div class="row" style="gap:7px;flex-wrap:wrap;margin-bottom:12px">`+DOWS.map(([lbl,dw])=>`<button onclick="csDay(${dw})" style="padding:7px 13px;border-radius:999px;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit;border:1px solid ${dow===dw?'transparent':'var(--line2)'};${dow===dw?'background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff':'background:var(--card);color:var(--ink)'}">${lbl}</button>`).join('')+`</div>`;
  h+=`<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-bottom:14px"><div class="otile"><div class="ol"><i class="ti ti-cash"></i>Avg ${dowName} sales</div><div class="ov">${fmt$(totSales)}</div></div><div class="otile"><div class="ol"><i class="ti ti-clock"></i>Avg labor</div><div class="ov">${totLabor?totLabor.toFixed(1)+'h':'—'}</div></div><div class="otile"><div class="ol"><i class="ti ti-trending-up"></i>Sales / labor hr</div><div class="ov">${overallSPLH?'$'+Math.round(overallSPLH):'—'}</div></div><div class="otile"><div class="ol"><i class="ti ti-receipt"></i>Transactions / labor hr</div><div class="ov">${overallTPLH?(Math.round(overallTPLH*10)/10):'—'}</div></div></div>`;
  h+=`<div class="card" style="padding:16px 18px"><div class="row" style="align-items:center;margin-bottom:8px;padding-bottom:8px;border-bottom:2px solid var(--line)"><div style="width:40px;font-size:15.5px;font-weight:600;color:var(--ink);text-transform:none;letter-spacing:-.012em">Hour</div><div style="flex:1;font-size:15.5px;font-weight:600;color:var(--ink);text-transform:none;letter-spacing:-.012em">Avg sales</div><div style="width:44px;text-align:right;font-size:15.5px;font-weight:600;letter-spacing:-.012em;color:var(--ink);text-transform:none">Now</div><div style="width:44px;text-align:right;font-size:15.5px;font-weight:600;letter-spacing:-.012em;color:var(--ink);text-transform:none">Smart</div><div style="width:44px;text-align:right;font-size:15.5px;font-weight:600;letter-spacing:-.012em;color:var(--ink);text-transform:none">$/LH</div></div>`+rows+`</div>`;
  if(ld){
    h+=`<div class="card" style="padding:0;margin-top:16px;overflow:hidden"><div style="padding:13px 18px;background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;opacity:.9">${dowName} — your schedule vs cost-smart</div></div><div class="row" style="align-items:stretch;gap:0;border-bottom:1px solid var(--line)"><div style="flex:1;padding:14px 18px;border-right:1px solid var(--line)"><div class="faint" style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;font-weight:600;margin-bottom:6px">Your schedule now</div><div style="font-size:18px;font-weight:800;color:var(--ink)">${totLabor.toFixed(1)}h · ${fmt$(actualCost)}</div><div class="faint" style="font-size:12.5px;margin-top:2px">${actPct.toFixed(1)}% of sales</div></div><div style="flex:1;padding:14px 18px"><div style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;font-weight:600;margin-bottom:6px;color:var(--ink)">Cost-smart to target</div><div style="font-size:18px;font-weight:800;color:var(--tealdark)">${idealPH}h · ${fmt$(idealCost)}</div><div class="faint" style="font-size:12.5px;margin-top:2px">${idealPct.toFixed(1)}% of sales</div></div></div><div style="padding:13px 18px;background:${gap>0?'var(--accent-soft)':'var(--bg)'};display:flex;align-items:center;gap:10px"><i class="ti ${gap>0?'ti-scissors':'ti-circle-check'}" style="font-size:18px;color:${gap>0?'var(--accent-ink)':'var(--tealdark)'};flex-shrink:0"></i><div style="font-size:14px;color:var(--ink);line-height:1.5">${gap>0?`<b>About ${fmt$(gap)} of labor this ${dowName}</b> is above what your ${tgtLabel} needs — mostly the amber hours.`:(gap<0?`This ${dowName} already runs leaner than your ${tgtLabel} — room to add ${Math.abs(gap/avgWage).toFixed(1)}h if service feels stretched.`:`This ${dowName} is right on your target.`)}</div></div></div>`;
  }
  h+=`<div class="faint" style="font-size:12.5px;margin-top:12px">&ldquo;Now&rdquo; = your real avg staffing (from clock-ins); &ldquo;Smart&rdquo; = people to hit your ${tgtLabel}, but never below ${minCov} on the floor and ${minClose} to close — a recommendation, not a rule. Based on ${sd} ${dowName}${sd>1?'s':''}${ld?' + '+ld+' with labor':''} of Toast history.</div>`;
  h+='</div>';
  v.innerHTML=h;
}
// Turn the Cost-Smart per-hour target into a coverage matrix the scheduler understands.
// Matrix blocks carry an n[] array indexed Mon=0..Sun=6; our aggregates are keyed by JS weekday (Sun=0..Sat=6), so map i -> (i+1)%7.
// Forecast expected hourly sales/txns for a specific upcoming week.
// Tested against a full year of real days before it went in. The method:
//   1. LEVEL: the average of the last six of that weekday (a freak day is dropped).
//   2. SEASON: half of the answer also follows how this week moved last year against the weeks before it.
//   3. HOLIDAYS: a named holiday averages two reads of that same holiday last year: its lift over a normal
//      day then, and what it actually sold scaled to this year's level (closed last year = closed this year).
// Hours of the day come from the recent same-weekday shape, or last year's holiday shape on a holiday.
async function _fcLoadRec(){
  if(window._hourlyRec) return window._hourlyRec;
  const rec={}; let from=0;
  while(true){ const r=await sb.from('day_items').select('on_date,detail').eq('kind','hourly').order('on_date').range(from,from+999); const rows=r.data||[];
    rows.forEach(x=>{ let d; try{ d=typeof x.detail==='string'?JSON.parse(x.detail||'{}'):(x.detail||{}); }catch(e){ return; } const bh=d.byHour||{}; let tot=+d.total||0; if(!tot){ for(const k in bh) tot+=(+bh[k]||0); } rec[x.on_date]={bh, bt:d.byHourTxns||{}, tot}; });
    if(rows.length<1000) break; from+=1000; }
  window._hourlyRec=rec; return rec;
}
function _fcHolidays(y){
  const N=(mo,da)=>new Date(y,mo,da,12).getTime(); const DAY=864e5;
  const nth=(mo,dow,n)=>{ const d=new Date(y,mo,1,12); const off=(dow-d.getDay()+7)%7; return N(mo,1+off+7*(n-1)); };
  const last=(mo,dow)=>{ const d=new Date(y,mo+1,0,12); const off=(d.getDay()-dow+7)%7; return N(mo,d.getDate()-off); };
  const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const easter=N(Math.floor((h+l-7*m+114)/31)-1,((h+l-7*m+114)%31)+1);
  const tg=nth(10,4,4);
  return {"New Year's Day":N(0,1),"Easter":easter,"Mother's Day":nth(4,0,2),"Memorial Day":last(4,1),"Father's Day":nth(5,0,3),"July 4th":N(6,4),"Labor Day":nth(8,1,1),"the day before Thanksgiving":new Date(new Date(tg).getFullYear(),10,new Date(tg).getDate()-1,12).getTime(),"Thanksgiving":tg,"the day after Thanksgiving":new Date(new Date(tg).getFullYear(),10,new Date(tg).getDate()+1,12).getTime(),"Christmas Eve":N(11,24),"Christmas Day":N(11,25),"the day after Christmas":N(11,26),"New Year's Eve":N(11,31)};
}
// One day's forecast total, using only sales on or before cutMs. Returns null when there is nothing to go on.
function _fcDay(rec, dMs, cutMs){
  const W=7*864e5; const K=ms=>isoDate(new Date(ms)); const v=ms=>{ const r=rec[K(ms)]; return r?r.tot:0; };
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  const med=a=>{ if(!a.length) return 0; const s=a.slice().sort((x,y)=>x-y); const m=Math.floor(s.length/2); return s.length%2?s[m]:(s[m-1]+s[m])/2; };
  const trimKeys=keys=>{ const m=med(keys.map(k=>rec[k].tot)); const kp=keys.filter(k=>rec[k].tot>=m*0.45&&rec[k].tot<=m*1.9); return kp.length?kp:keys; };
  // the last n open days of this weekday, on or before the cutoff
  const recentKeys=(fromMs,limitMs,n)=>{ const out=[]; let t=fromMs-W, g=0; while(out.length<n && g<n+6){ if(t<=limitMs && v(t)>0) out.push(K(t)); t-=W; g++; } return out; };
  const rk=trimKeys(recentKeys(dMs,cutMs,6)); if(!rk.length) return null;
  const r6=mean(rk.map(k=>rec[k].tot));
  const c=dMs-52*W; // same weekday a year ago
  let season=1, usedLY=false;
  { const lyT=[c-W,c,c+W].map(v).filter(x=>x>0); const lag=Math.max(1,Math.round((dMs-cutMs)/W+0.49)); const lyB=[]; for(let i=0;i<6;i++){ const x=v(c-W*(lag+i)); if(x>0) lyB.push(x); }
    if(lyT.length>=2 && lyB.length>=3){ const m=med(lyB); const kb=lyB.filter(x=>x>=m*0.45&&x<=m*1.9); season=Math.max(0.8,Math.min(1.25,mean(lyT)/mean(kb.length?kb:lyB))); usedLY=true; } }
  let total=r6*(1+season)/2, how='recent', holiday=null, shapeKeys=rk;
  const y=new Date(dMs).getFullYear(); const hs=_fcHolidays(y);
  for(const name in hs){ if(hs[name]!==dMs) continue; const ly=_fcHolidays(y-1)[name]; if(rec[K(ly)]===undefined && !(v(ly-W)>0)) break; // no record of last year at all
    const bl=med(recentKeys(ly,ly,6).map(k=>rec[k].tot)); if(!(bl>0)) break;
    const r=v(ly)/bl; holiday=name;
    if(r<0.15){ total=0; how='closed'; }
    else { // two reads of the holiday, averaged: its lift over a normal day last year, and what it actually sold last year at this year's level
      let lv=0, lv0=0; for(let t=cutMs-27*864e5; t<=cutMs; t+=864e5){ lv+=v(t); lv0+=v(t-52*W); }
      const lvl=(lv>0&&lv0>0)?Math.max(0.7,Math.min(1.4,lv/lv0)):1;
      total=(r6*Math.min(2,r) + v(ly)*lvl)/2; how='holiday'; if(v(ly)>0) shapeKeys=[K(ly)]; }
    break; }
  return {total, how, holiday, usedLY, season, r6, shapeKeys};
}
window.csForecast=async function(weekStartISO, cutISO){
  const rec=await _fcLoadRec();
  const dates=Object.keys(rec).filter(k=>rec[k].tot>0).sort(); if(!dates.length) return null;
  const DAY=864e5; const D=iso=>new Date(iso+'T12:00:00').getTime();
  const ws=D(weekStartISO); const lastData=D(dates[dates.length-1]);
  const cut=cutISO?D(cutISO):Math.min(ws-DAY,lastData);
  const sumTot=(aMs,bMs)=>{ let s=0; for(const k in rec){ const t=D(k); if(t>=aMs&&t<=bMs) s+=rec[k].tot; } return s; };
  const recentLevel=sumTot(cut-27*DAY,cut), lyLevel=sumTot(cut-27*DAY-364*DAY,cut-364*DAY);
  const yoy=(lyLevel>0&&recentLevel>0)?recentLevel/lyLevel:1;
  const perJsw={}; let haveLY=false; const holidays=[];
  for(let i=0;i<7;i++){
    const dt=new Date(ws); dt.setDate(dt.getDate()+i); dt.setHours(12,0,0,0); const dMs=dt.getTime(); const jsw=dt.getDay();
    const f=_fcDay(rec,dMs,cut); if(!f){ perJsw[jsw]=null; continue; }
    if(f.usedLY) haveLY=true; if(f.holiday) holidays.push({name:f.holiday,how:f.how,iso:isoDate(dt)});
    // hours of the day: the average shape of the days we leaned on, scaled to the day's total
    const s={},t={}; let st=0,tt=0; const sh={},th={};
    f.shapeKeys.forEach(k=>{ for(let H=0;H<24;H++){ sh[H]=(sh[H]||0)+(+rec[k].bh[H]||0); th[H]=(th[H]||0)+(+rec[k].bt[H]||0); } });
    for(let H=0;H<24;H++){ st+=sh[H]||0; tt+=th[H]||0; }
    const tPerDollar=st>0?tt/st:0;
    for(let H=0;H<24;H++){ s[H]=st>0?(sh[H]/st)*f.total:0; t[H]=s[H]*tPerDollar; }
    perJsw[jsw]={s,t,usedLY:f.usedLY,shapeN:f.shapeKeys.length,total:f.total,how:f.how,holiday:f.holiday,season:f.season};
  }
  return {perJsw, basis:{v:2,yoy,nudge:1,haveLY,recentLevel,lyLevel,weekStart:weekStartISO,through:isoDate(new Date(cut)),holidays}};
};
// How close the forecast has actually been: re-run it for each of the last 8 full weeks using only the
// sales known a week before that week started (when the schedule would have been written), against what really sold.
window.fcAccuracy=async function(){
  if(window._fcAcc && (Date.now()-window._fcAcc.at<300000)) return window._fcAcc.val;
  let val=null;
  try{
    const rec=await _fcLoadRec(); const DAY=864e5;
    const dates=Object.keys(rec).filter(k=>rec[k].tot>0).sort();
    if(dates.length>=60){
      const lastMs=new Date(dates[dates.length-1]+'T12:00:00').getTime();
      let ws=weekStart(new Date(lastMs)); ws.setHours(12,0,0,0); let wsMs=ws.getTime(); if(wsMs+6*DAY>lastMs) wsMs-=7*DAY;
      let dE=0,dA=0,n=0,within=0,wE=0,wA=0,weeks=0;
      for(let w=0;w<8;w++){ const s=wsMs-w*7*DAY; const cut=s-8*DAY; let f=0,a=0,ok=0;
        for(let i=0;i<7;i++){ const dt=new Date(s); dt.setDate(dt.getDate()+i); dt.setHours(12,0,0,0); const k=isoDate(dt); const act=rec[k]?rec[k].tot:0; const fc=_fcDay(rec,dt.getTime(),cut); if(!fc) continue; if(!(act>0)&&fc.total>0&&!rec[k]) continue;
          dE+=Math.abs(fc.total-act); dA+=act; f+=fc.total; a+=act; ok++; if(act>0){ n++; if(Math.abs(fc.total-act)/act<=0.10) within++; } }
        if(ok>=5&&a>0){ wE+=Math.abs(f-a); wA+=a; weeks++; } }
      if(n>=14&&dA>0&&wA>0) val={mape:Math.round(dE/dA*100), n, within:Math.round(within/n*100), wk:Math.round(wE/wA*100), weeks};
    }
  }catch(e){}
  window._fcAcc={at:Date.now(), val}; return val;
};
// Info-dot popover: teaches the method in a few words and sets the goal (close enough for an ~80% first draft, not perfect).
window.fcGoalInfo=async function(){
  let acc=null; try{ acc=await fcAccuracy(); }catch(e){}
  const accLine = acc ? `<div style="margin-top:12px;padding:10px 12px;background:var(--brand-soft);border-radius:8px;font-size:12.5px;color:var(--ink)">Track record: over your last ${acc.weeks} weeks this forecast, made a week ahead, was off by about <b>${acc.wk}%</b> for the week and <b>${acc.mape}%</b> on a typical day.</div>` : '';
  const html=`<div style="font-size:14px;line-height:1.65;color:var(--ink)"><div style="font-weight:800;font-size:15.5px;margin-bottom:8px">How the forecast works</div>Each day starts from your last six of that weekday. Then it leans on how this same week moved last year, and on what a holiday did last year.<div style="margin-top:10px">It will not nail every day. Big surprises happen, like a sudden 40% day, and that is fine. The goal is to get close, close enough that your first draft schedule is about <b>80%</b> right and you adjust from there.</div><div style="margin-top:10px">Type your own number on any day to override. Yours always wins.</div>${accLine}</div>`;
  const wrap=document.createElement('div'); wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
  wrap.onclick=function(e){ if(e.target===wrap) wrap.remove(); };
  const box=document.createElement('div'); box.className='card'; box.style.cssText='max-width:420px;width:100%;padding:20px 22px';
  box.innerHTML=html+`<div style="text-align:right;margin-top:16px"><button class="btn" style="width:auto">Got it</button></div>`;
  wrap.appendChild(box); document.body.appendChild(wrap);
  box.querySelector('button').onclick=function(){ wrap.remove(); };
};
window.csTargetMatrix=async function(weekStartISO){
  if(!weekStartISO){ const _d=weekStart(new Date()); _d.setDate(_d.getDate()+7); weekStartISO=isoDate(_d); }
  const [rs,rp,rc]=await Promise.all([
    sb.from('day_items').select('on_date,detail').eq('kind','hourly'),
    sb.from('day_items').select('on_date,detail').eq('kind','punch'),
    sb.from('day_items').select('*').eq('kind','csconfig').limit(1)
  ]);
  let cfg={}; try{ if(rc.data&&rc.data[0]) cfg=JSON.parse(rc.data[0].detail||'{}'); }catch(e){}
  const parseHM=s=>{ if(!s||String(s).length<16) return null; const h=+String(s).slice(11,13), m=+String(s).slice(14,16); if(isNaN(h)||isNaN(m))return null; return h*60+m; };
  const toLoc=s=>{ const m=parseHM(s); return m==null?null:((((m-420)%1440)+1440)%1440); }; // punches are UTC; restaurant runs America/Phoenix = UTC-7
  const fc=await csForecast(weekStartISO); if(!fc) return null;
  const sAgg={}, sDays={}, tAgg={}, tDays={}, lAgg={}, lDays={};
  (rs.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); (sDays[dw]=sDays[dw]||new Set()).add(row.on_date); const A=(sAgg[dw]=sAgg[dw]||{}); const bh=d.byHour||{}; for(const hh in bh){ A[+hh]=(A[+hh]||0)+(+bh[hh]||0); } if(d.byHourTxns){ (tDays[dw]=tDays[dw]||new Set()).add(row.on_date); const T=(tAgg[dw]=tAgg[dw]||{}); for(const hh in d.byHourTxns){ T[+hh]=(T[+hh]||0)+(+d.byHourTxns[hh]||0); } } });
  (rp.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); const A=(lAgg[dw]=lAgg[dw]||{}); let any2=false; (d.sessions||[]).forEach(s=>{ const a=toLoc(s.in),b=toLoc(s.out); if(a==null||b==null)return; let bb=b; if(bb<a)bb+=1440; for(let H=0;H<24;H++){ const hs=H*60,he=hs+60; const ov=Math.max(0,Math.min(bb,he)-Math.max(a,hs)); if(ov>0){A[H]=(A[H]||0)+ov/60; any2=true;} } }); if(any2)(lDays[dw]=lDays[dw]||new Set()).add(row.on_date); });
  const avgWage=+cfg.avgWage||15, minCov=+cfg.minCov||2, minClose=+cfg.minClose||3;
  const mode=['pct','tplh'].includes(cfg.mode)?cfg.mode:'splh', pctTarget=+cfg.pctTarget||25, splhTarget=+cfg.splhTarget||40, tplhTarget=+cfg.tplhTarget||6;
  const perDow={}; let any=false;
  for(let jsw=0; jsw<7; jsw++){
    const f=fc.perJsw[jsw]; if(!f) continue; const ld=lDays[jsw]?lDays[jsw].size:0;
    const avgS={}, avgT={}, avgL={}, openH=[];
    for(let H=0;H<24;H++){ const s=f.s[H]||0; avgS[H]=s; if(s>2) openH.push(H); avgT[H]=f.t[H]||0; avgL[H]=ld?((lAgg[jsw]||{})[H]||0)/ld:0; }
    if(!openH.length) continue;
    const needMetric=(s,t)=> mode==='pct'?Math.round((pctTarget/100*s)/avgWage) : mode==='tplh'?Math.round((t||0)/tplhTarget) : Math.round(s/splhTarget);
    const floorFor=H=> (H>=openH[openH.length-2])?Math.max(minCov,minClose):minCov;
    const HARDCAP=8; // never build more than you've actually staffed that hour — this tool only trims, it doesn't inflate peaks off raw sales math
    const D={}; openH.forEach(H=>{ const cap= ld? Math.max(1,Math.round(avgL[H])) : HARDCAP; let n=Math.min(needMetric(avgS[H],avgT[H]), cap, HARDCAP); n=Math.max(n, floorFor(H)); D[H]=n; any=true; }); perDow[jsw]=D;
  }
  if(!any) return null;
  const p2=x=>String(x).padStart(2,'0');
  const blocks=[];
  for(let H=0;H<24;H++){ const n=[]; let has=false; for(let i=0;i<7;i++){ const jsw=(i+1)%7; const v=(perDow[jsw]&&perDow[jsw][H])||0; n.push(v); if(v>0)has=true; } if(has){ const eh=H+1; blocks.push({s:p2(H)+':00', e:(eh>=24?'23:59':p2(eh)+':00'), n}); } }
  return blocks.length?{blocks, basis:fc.basis}:null;
};
window.csBuildSchedule=async function(){
  const btn=document.querySelector('[onclick="csBuildSchedule()"]');
  if(btn){ btn._html=btn.innerHTML; btn.innerHTML='<i class="ti ti-loader"></i> Building your preview…'; btn.style.opacity='.7'; btn.style.pointerEvents='none'; }
  const _sel=document.getElementById('csBuildWkSel'); const wk=(_sel&&_sel.value)||state.ctx.csBuildWk||(function(){ const d=weekStart(new Date()); d.setDate(d.getDate()+7); return isoDate(d); })();
  state.ctx.csBuildWk=wk;
  const m=await csTargetMatrix(wk);
  if(!m){ alert('Cost-Smart needs your Toast sales history before it can build a schedule to target.'); if(btn){ btn.innerHTML=btn._html; btn.style.opacity=''; btn.style.pointerEvents=''; } return; }
  window._csFcBasis=m.basis||null;
  // preview:true builds the proposal WITHOUT touching your real schedule, then shows the comparison
  if(typeof autoDraft==='function'){ await autoDraft({matrix:m, week:wk, preview:true, source:'costsmart'}); }
};
window.csRenderPreview=function(){
  const p=window._csPreview; const v=document.getElementById('view'); if(!p||!v){ return; }
  const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const dl=iso=>{ const d=new Date(iso+'T00:00'); return MON[d.getMonth()]+' '+d.getDate(); };
  const wkLab=dl(p.isoDays[0])+' &ndash; '+dl(p.isoDays[6]);
  const M$=n=>'$'+Math.round(n||0).toLocaleString();
  const saveCost=(p.cur.cost||0)-(p.prop.cost||0); const savePts=(p.cur.pct!=null&&p.prop.pct!=null)?(p.cur.pct-p.prop.pct):null;
  const clk=t=>{ if(!t)return''; let hh=+String(t).slice(0,2); const mm=String(t).slice(3,5); const ap=hh<12?'a':'p'; let h12=hh%12; if(h12===0)h12=12; return h12+(mm==='00'?'':':'+mm)+ap; };
  let h=`<div style="background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff;border-radius:12px;padding:18px 20px;margin-bottom:16px"><div style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:6px">Cost-Smart proposal</div><div style="font-size:26px;font-weight:800">Week of ${wkLab}</div><div style="font-size:14px;opacity:.9;margin-top:4px">Nothing has changed yet. Look it over, then apply it or throw it away.</div></div>`;
  const fb=window._csFcBasis; if(fb){ const yoyPct=Math.round((fb.yoy-1)*100); const ndgPct=Math.round((fb.nudge-1)*100); const parts=['your last six of each weekday']; if(fb.haveLY) parts.push('how this week moved last year'); if(fb.holidays&&fb.holidays.length) parts.push('last year\'s '+fb.holidays.map(function(x){return x.name;}).join(', ')); h+='<div class="card" style="padding:12px 15px;margin-bottom:14px;border-left:4px solid var(--tealmid)"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:5px">Built to your forecast</div><div style="font-size:14px;color:var(--ink);line-height:1.55">'+parts.join(' &middot; ')+'.</div></div>'; }
  const col=(lbl,o,accent)=>`<div style="flex:1;padding:14px 16px${accent?';background:var(--brand-soft)':''}"><div style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;font-weight:600;color:${accent?'var(--brand)':'var(--faint)'};margin-bottom:8px">${lbl}</div><div style="font-size:26px;font-weight:800;color:var(--ink)">${o.hrs?o.hrs.toFixed(1):'0'}h</div><div style="font-size:14px;color:var(--muted);margin-top:2px">${o.cost?M$(o.cost):'&mdash;'}${o.pct!=null?' &middot; '+o.pct.toFixed(1)+'% of sales':''}</div></div>`;
  h+=`<div class="card" style="padding:0;overflow:hidden;margin-bottom:14px"><div class="row" style="align-items:stretch;gap:0">${col('Your schedule now',p.cur,false)}<div style="width:1px;background:var(--line)"></div>${col('Cost-Smart proposal',p.prop,true)}</div></div>`;
  const dHrs=(p.cur.hrs||0)-(p.prop.hrs||0);
  if(dHrs>0.5){ h+=`<div class="card" style="padding:13px 16px;margin-bottom:14px"><div style="font-size:15.5px;color:var(--ink)">The proposal runs <b>${dHrs.toFixed(1)} fewer labor-hours</b> this week than your current schedule &mdash; the day-by-day cuts are shown below.</div></div>`; }
  else if(p.cur.n){ h+=`<div class="card" style="padding:13px 16px;margin-bottom:14px"><div style="font-size:14px;color:var(--tealdark)"><i class="ti ti-circle-check"></i> This proposal isn't leaner than your current week &mdash; you're already running tight.</div></div>`; }
  if(p.flags&&p.flags.length){ h+=`<div class="card" style="padding:14px 16px;margin-bottom:14px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">A look at the proposal</div>`+p.flags.map(f=>`<div style="font-size:14px;color:var(--ink);white-space:pre-line;line-height:1.6;padding:2px 0">${esc(f)}</div>`).join('')+`</div>`; }
  h+=`<div class="sec" style="margin-bottom:8px">The proposed week <span class="faint" style="font-weight:400;font-size:12.5px">&mdash; same grid as your schedule; "was" shows what changed</span></div>`;
  const todayIso=isoDate(new Date());
  const names=[...new Set(p.draft.filter(d=>d.person_name!=='__OPEN__').map(d=>d.person_name))];
  const roster={}; names.forEach(n=>{ const r=posOf(n); (roster[r]=roster[r]||[]).push(n); });
  const POS_ORDER=['OJR','Owner','GM','Manager','Asst. Manager','Supervisor','Trainer','Trainee','Team Member','Unassigned']; const POS_COL={OJR:'#DC2626',Owner:'#7C3AED',Manager:'#2563EB','Asst. Manager':'#3B82F6',Supervisor:'#0D9488',Trainer:'#0891B2',Trainee:'#D97706','Team Member':'#64748B',Unassigned:'#94A3B8'};
  const byPD={}; p.draft.forEach(s=>{ (byPD[s.person_name+'|'+s.on_date]=byPD[s.person_name+'|'+s.on_date]||[]).push(s); });
  h+=`<div class="board"><div class="board-grid"><div class="bh bh-team">Team</div>`+p.isoDays.map(iso=>{ const dt=new Date(iso+'T00:00'); return `<div class="bh ${iso===todayIso?'bh-today':''}">${DN[dt.getDay()]}<span>${dt.getDate()}</span></div>`; }).join('');
  Object.keys(roster).sort((a,b)=>{const ia=POS_ORDER.indexOf(a),ib=POS_ORDER.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib)||a.localeCompare(b);}).forEach(role=>{
    const bc=POS_COL[role]||'#94A3B8';
    h+=`<div class="band" style="background:${bc}14;color:${bc};border-left:4px solid ${bc}">${esc(role)}</div>`;
    roster[role].forEach(n=>{ let wHrs=0; const cells=p.isoDays.map(iso=>{ const list=(byPD[n+'|'+iso]||[]).slice().sort((a,b)=>(a.start_time||'').localeCompare(b.start_time||'')); let c=''; list.forEach(s=>{ wHrs+=shiftHours(s); c+=`<div class="scard">${clk(s.start_time)}&ndash;${clk(s.end_time)}</div>`; }); return `<div class="daycell${iso===todayIso?' today':''}">${c}</div>`; }).join(''); const inits=(n||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase(); h+=`<div class="pcell"><span class="av">${esc(inits)}</span><span style="min-width:0"><span class="nm">${esc(n)}</span><span class="mt">${wHrs.toFixed(1)} h</span></span></div>${cells}`; });
  });
  h+=`<div class="bt bt-team" style="font-weight:600">On the floor</div>`+p.isoDays.map((iso,i)=>{ const pp=new Set(p.draft.filter(s=>s.on_date===iso&&s.person_name!=='__OPEN__').map(s=>s.person_name)).size; const cp=p.curByDay?p.curByDay[i].ppl:null; return `<div class="bt" style="font-weight:600">${pp||'—'}${(cp!=null&&cp!==pp)?`<div style="font-size:11.5px;font-weight:700;color:${pp<cp?'var(--tealdark)':'var(--muted)'}">was ${cp}</div>`:''}</div>`; }).join('');
  h+=`<div class="bt bt-team">Hours</div>`+p.isoDays.map((iso,i)=>{ const ph=p.draft.filter(s=>s.on_date===iso).reduce((a,s)=>a+shiftHours(s),0); const ch=p.curByDay?p.curByDay[i].hrs:null; return `<div class="bt">${ph?ph.toFixed(1)+'h':'—'}${(ch!=null&&Math.abs(ch-ph)>0.4)?`<div style="font-size:11.5px;font-weight:700;color:${ph<ch?'var(--tealdark)':'var(--muted)'}">was ${ch.toFixed(1)}h</div>`:''}</div>`; }).join('')+`</div></div>`;
  h+=`<div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:22px"><button class="btn pri" style="width:auto;padding:12px 22px" onclick="csApplyPreview()"><i class="ti ti-check"></i> Apply to the week of ${dl(p.isoDays[0])}</button><button class="btn" style="width:auto;padding:12px 18px" onclick="csDiscardPreview()">Discard</button></div>`;
  v.innerHTML=h; window.scrollTo(0,0);
};
window.csApplyPreview=async function(){ const p=window._csPreview; if(!p)return; const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; const dl=iso=>{ const d=new Date(iso+'T00:00'); return MON[d.getMonth()]+' '+d.getDate(); }; if(!confirm('Apply this schedule to the week of '+dl(p.isoDays[0])+' – '+dl(p.isoDays[6])+'?'+(p.cur.n?'\n\nThis replaces the '+p.cur.n+' shifts you have that week.':''))) return;
  /* Replacing a week means clearing what is there before inserting the new plan. If the
     insert fails after the delete has already landed, the week is wiped and there is no
     way back -- a manager would lose a whole week of shifts. So: snapshot first, and put
     the old shifts back if anything goes wrong. */
  const _snap = await sb.from('shifts').select('*').gte('on_date',p.isoDays[0]).lte('on_date',p.isoDays[6]);
  if(_snap.error){ alert('Could not read the current schedule, so nothing was changed.\n\n'+_snap.error.message); return; }
  const _prior = _snap.data || [];
  const _del = await sb.from('shifts').delete().gte('on_date',p.isoDays[0]).lte('on_date',p.isoDays[6]);
  if(_del.error){ alert('Could not clear that week, so nothing was changed.\n\n'+_del.error.message); return; }
  if(p.draft.length){
    const _ins = await sb.from('shifts').insert(p.draft);
    if(_ins.error){
      let _restored = false;
      if(_prior.length){ const _rb = await sb.from('shifts').insert(_prior); _restored = !_rb.error; }
      alert('The new schedule could not be saved.\n\n'+_ins.error.message+'\n\n'+(
        !_prior.length ? 'That week was already empty, so nothing was lost.'
        : _restored ? 'Your previous schedule for that week has been put back.'
        : 'IMPORTANT: the previous schedule could not be restored either. Check that week before anyone works it.'));
      return;
    }
  }
  state.ctx.wk=p.week; state.ctx.stab='schedule'; window._csPreview=null; go('schedule'); };
window.csDiscardPreview=function(){ window._csPreview=null; go('costsmart'); };
// Opportunities math — SAME target + scan as the Cost-Smart page, so the report always agrees with the screen
window.csOpportunities=async function(){
  const [rs,rp,rc,rbet]=await Promise.all([
    sb.from('day_items').select('on_date,detail').eq('kind','hourly'),
    sb.from('day_items').select('on_date,detail').eq('kind','punch'),
    sb.from('day_items').select('*').eq('kind','csconfig').limit(1),
    sb.from('day_items').select('detail').eq('kind','laborbet')
  ]);
  let cfg={}; try{ if(rc.data&&rc.data[0]) cfg=JSON.parse(rc.data[0].detail||'{}'); }catch(e){}
  const _bets=(rbet.data||[]).map(r=>{try{const d=JSON.parse(r.detail||'{}');const _hh=t=>t?(+t.slice(0,2))+(+t.slice(3,5))/60:0;return {days:d.days||[],sh:_hh(d.start),eh:_hh(d.end)};}catch(e){return null;}}).filter(Boolean);
  const isProt=(dw,H)=>_bets.some(b=>b.days.indexOf(dw)>=0 && b.eh>b.sh && H>=Math.floor(b.sh) && H<Math.ceil(b.eh)); // labor you declared a growth bet — don't flag it as waste
  const parseHM=s=>{ if(!s||String(s).length<16) return null; const h=+String(s).slice(11,13), m=+String(s).slice(14,16); if(isNaN(h)||isNaN(m))return null; return h*60+m; };
  const toLoc=s=>{ const m=parseHM(s); return m==null?null:((((m-420)%1440)+1440)%1440); };
  const sAgg={},sDays={},tAgg={},tDays={},lAgg={},lDays={};
  (rs.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); (sDays[dw]=sDays[dw]||new Set()).add(row.on_date); const A=(sAgg[dw]=sAgg[dw]||{}); const bh=d.byHour||{}; for(const hh in bh){A[+hh]=(A[+hh]||0)+(+bh[hh]||0);} if(d.byHourTxns){(tDays[dw]=tDays[dw]||new Set()).add(row.on_date); const T=(tAgg[dw]=tAgg[dw]||{}); for(const hh in d.byHourTxns){T[+hh]=(T[+hh]||0)+(+d.byHourTxns[hh]||0);}} });
  (rp.data||[]).forEach(row=>{ let d; try{d=JSON.parse(row.detail||'{}')}catch(e){return;} const dw=new Date(row.on_date+'T12:00:00').getDay(); const A=(lAgg[dw]=lAgg[dw]||{}); let any=false; (d.sessions||[]).forEach(s=>{ const a=toLoc(s.in),b=toLoc(s.out); if(a==null||b==null)return; let bb=b; if(bb<a)bb+=1440; for(let H=0;H<24;H++){ const hs=H*60,he=hs+60; const ov=Math.max(0,Math.min(bb,he)-Math.max(a,hs)); if(ov>0){A[H]=(A[H]||0)+ov/60; any=true;} } }); if(any)(lDays[dw]=lDays[dw]||new Set()).add(row.on_date); });
  const avgWage=+cfg.avgWage||15, minCov=+cfg.minCov||2, minClose=+cfg.minClose||3;
  const mode=['pct','tplh'].includes(cfg.mode)?cfg.mode:'splh', pctTarget=+cfg.pctTarget||25, splhTarget=+cfg.splhTarget||40, tplhTarget=+cfg.tplhTarget||6;
  const needMetric=(s,t)=> mode==='pct'?Math.round((pctTarget/100*s)/avgWage) : mode==='tplh'?Math.round((t||0)/tplhTarget) : Math.round(s/splhTarget);
  const dowShort={0:'Sun',1:'Mon',2:'Tue',3:'Wed',4:'Thu',5:'Fri',6:'Sat'};
  const hourLbl=H=>{ const ap=H<12?'a':'p'; let h12=H%12; if(h12===0)h12=12; return h12+ap; };
  const hrRange=(a,b)=>hourLbl(a)+'–'+hourLbl(b+1);
  let wkSales=0, wkLabor=0, wkCutHrs=0; const fixes=[]; let hasLabor=false;
  [0,1,2,3,4,5,6].forEach(dw=>{ const sdw=sDays[dw]?sDays[dw].size:0, ldw=lDays[dw]?lDays[dw].size:0, tdw=tDays[dw]?tDays[dw].size:0; if(!sdw)return; if(ldw)hasLabor=true; const oh=[]; for(let H=0;H<24;H++){ if(((sAgg[dw]||{})[H]||0)/sdw>2) oh.push(H); } const floorFor=H=>(oh.length&&H>=oh[oh.length-2])?Math.max(minCov,minClose):minCov; let cur=null; oh.forEach(H=>{ const s=((sAgg[dw]||{})[H]||0)/sdw; const l=ldw?((lAgg[dw]||{})[H]||0)/ldw:0; const t=tdw?((tAgg[dw]||{})[H]||0)/tdw:0; wkSales+=s; wkLabor+=l; const need=Math.max(needMetric(s,t),floorFor(H)); const over=l-need; if(ldw&&over>=0.5&&!isProt(dw,H)){ wkCutHrs+=over; if(cur&&cur.endH===H-1){cur.endH=H;cur.overSum+=over;cur.sales+=s;} else {cur={dw,startH:H,endH:H,overSum:over,sales:s};fixes.push(cur);} } else cur=null; }); });
  fixes.forEach(f=>f.saveWk=f.overSum*avgWage); fixes.sort((a,b)=>b.saveWk-a.saveWk);
  const wkLaborCost=wkLabor*avgWage, wkPct=wkSales>0?wkLaborCost/wkSales*100:0, wkSPLH=wkLabor>0?wkSales/wkLabor:0;
  const tgtLabel=mode==='pct'?pctTarget+'% labor':mode==='tplh'?tplhTarget+' transactions per labor hour':'$'+splhTarget+' sales per labor hour';
  return { snapshot:{sales:wkSales,hrs:wkLabor,cost:wkLaborCost,pct:wkPct,splh:wkSPLH}, fixes, totalSaveWk:wkCutHrs*avgWage, tgtLabel, hasLabor, dowShort, hrRange };
};
window.csReport=async function(){
  const v=document.getElementById('view'); if(!v)return; v.innerHTML='<div class="muted">Building your report…</div>';
  const o=await csOpportunities();
  const M$=n=>'$'+Math.round(n||0).toLocaleString();
  const today=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  const rest=(state.settings&&state.settings.name)||'Your restaurant';
  const top=o.fixes.filter(f=>f.overSum>=1).slice(0,10);
  let h=`<style>@media print{ body *{visibility:hidden!important;} #csRep,#csRep *{visibility:visible!important;} #csRep{position:absolute;left:0;top:0;width:100%;padding:0 8px;} .noprint{display:none!important;} }</style>`;
  h+=`<div class="row noprint" style="gap:10px;margin-bottom:14px"><button class="btn pri" style="width:auto;padding:10px 18px" onclick="window.print()"><i class="ti ti-printer"></i> Print / Save as PDF</button><button class="btn" style="width:auto;padding:10px 16px" onclick="go('costsmart')">Back</button></div>`;
  h+=`<div id="csRep">`;
  h+=`<div style="border-bottom:3px solid var(--tealdark);padding-bottom:12px;margin-bottom:16px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink)">Labor Opportunities</div><div style="font-size:26px;font-weight:800;color:var(--ink);margin-top:2px">${esc(rest)}</div><div style="font-size:14px;color:var(--muted);margin-top:3px">${today} &middot; aiming for ${o.tgtLabel}</div></div>`;
  h+=`<div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">Where we are &mdash; an average week</div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(128px,1fr));gap:10px;margin-bottom:20px">`;
  const tile=(l,val)=>`<div style="border:1px solid var(--line);border-radius:12px;padding:11px 13px"><div style="font-size:15.5px;text-transform:none;letter-spacing:-.012em;color:var(--ink);font-weight:600;margin-bottom:5px">${l}</div><div style="font-size:18px;font-weight:800;color:var(--ink)">${val}</div></div>`;
  h+=tile('Sales',M$(o.snapshot.sales))+tile('Labor hours',o.snapshot.hrs.toFixed(0)+'h')+tile('Labor cost',M$(o.snapshot.cost))+tile('Labor % of sales',o.snapshot.pct.toFixed(0)+'%')+tile('Sales / labor hr','$'+Math.round(o.snapshot.splh))+`</div>`;
  h+=`<div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:10px">Where we can tighten &mdash; start at the top</div>`;
  if(!o.hasLabor){ h+=`<div class="faint" style="font-size:14px">Labor history is still loading &mdash; opportunities show once it’s in.</div>`; }
  else if(!top.length){ h+=`<div style="font-size:14px;color:var(--tealdark)"><i class="ti ti-circle-check"></i> Nothing sticking out &mdash; we’re at or under target all week. Nice work.</div>`; }
  else { h+=top.map((f,i)=>`<div style="display:flex;gap:13px;align-items:flex-start;padding:11px 0;border-bottom:1px solid var(--line)"><div style="width:28px;height:28px;border-radius:50%;background:var(--accent-soft);color:var(--accent-ink);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;flex-shrink:0">${i+1}</div><div style="flex:1;min-width:0"><div style="font-size:15.5px;font-weight:700;color:var(--ink)">${o.dowShort[f.dw]} ${o.hrRange(f.startH,f.endH)}</div><div style="font-size:14px;color:var(--muted);margin-top:2px">About ${f.overSum.toFixed(1)} more labor-hours than the ${M$(f.sales)} of sales needs &mdash; room to trim a shift or send someone a little early.</div></div><div style="text-align:right;flex-shrink:0"><div style="font-size:15.5px;font-weight:800;color:var(--accent-ink)">${M$(f.saveWk)}</div><div style="font-size:12.5px;color:var(--faint);font-weight:700">per week</div></div></div>`).join(''); }
  if(o.hasLabor && top.length){ h+=`<div style="margin-top:16px;padding:14px 16px;border:2px solid var(--accent-line);border-radius:12px;background:var(--accent-soft)"><div style="font-size:15.5px;color:var(--ink)">Working through all of these is about <b style="color:var(--accent-ink)">${M$(o.totalSaveWk)} a week</b> in labor. We don’t do it all at once &mdash; pick the top one, trim gently, watch a week, then take the next.</div></div>`; }
  h+=`<div style="margin-top:20px;padding-top:14px;border-top:1px solid var(--line)"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">How we’ll work this together</div><div style="font-size:14px;color:var(--ink);line-height:1.7">Start with #1. Trim one shift or shorten it &mdash; don’t cut it all at once. Watch the next week: did service hold? If yes, take the next one. Protect the rush and the guest experience above the number. And remember &mdash; not every extra person is waste. Some labor is a bet on growth; cut the waste and protect the bets on purpose. This is about growing into it as a team, not slashing.</div></div>`;
  h+=`<div style="margin-top:18px;font-size:12.5px;color:var(--faint)">Generated by Cost-Smart &middot; ${today} &middot; Based on your real sales and clock-in history.</div></div>`;
  v.innerHTML=h; window.scrollTo(0,0);
};
window.csLearnLabor=function(){
  const v=document.getElementById('view'); if(!v)return;
  const p=t=>`<p style="font-size:15.5px;line-height:1.72;color:var(--ink);margin:0 0 15px">${t}</p>`;
  const hd=t=>`<div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin:22px 0 10px">${t}</div>`;
  let h=`<div class="row" style="gap:10px;margin-bottom:14px"><button class="btn" style="width:auto;padding:9px 16px" onclick="go('costsmart')"><i class="ti ti-arrow-left"></i> Back to Cost-Smart</button></div><div style="max-width:720px">`;
  h+=`<div style="background:linear-gradient(135deg,var(--tealmid),var(--tealdark));color:#fff;border-radius:12px;padding:20px 22px;margin-bottom:18px"><div style="font-size:12.5px;font-weight:640;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin-bottom:6px">A short teaching</div><div style="font-size:26px;font-weight:800">The two sides of labor</div><div style="font-size:14px;opacity:.9;margin-top:5px">Why the leanest schedule isn't always the best one.</div></div>`;
  h+=p(`Most people look at labor one way: as a cost to cut. Trim it down, get the number low, feel good. That's half the picture &mdash; and it's the half that gets a lot of good restaurants in trouble.`);
  h+=p(`I look at labor as two different things.`);
  h+=hd('1. The labor you need to run the business');
  h+=p(`This is your schedule &mdash; the people it takes to open, serve, and close well on the sales you have today. This is the side Cost-Smart helps you with. When you're carrying more people than the sales need, that's real waste, and trimming it is money back in your pocket. Get this side tight.`);
  h+=hd('2. The labor you invest to grow');
  h+=p(`This one almost nobody talks about. Sometimes you put an extra person on <b>not</b> because the sales are there today, but because you're trying to grow &mdash; a slow daypart you want to build, or a peak you've been stuck at. On a spreadsheet it looks like waste. It isn't. It's a bet.`);
  h+=p(`Years ago at Chick-fil-A, my 2 to 4 in the afternoon was dead. So I started putting extra people outside on the drive-thru &mdash; not because the volume needed them, but so every car that drove by <b>saw</b> people out there, ready to serve. My team hated it. &ldquo;We don't need these people.&rdquo; The first month and a half was rough, and yes, I was spending labor I wasn't getting back yet.`);
  h+=p(`I kept with it. Month two it started to move. Month three it was growing. By the end of the year that slow afternoon was my <b>fastest-growing</b> part of the day &mdash; not the biggest, but growing faster than anything else &mdash; and it more than paid back every hour of labor I'd put in. That's not a labor cost. That's marketing. It's staffing for the sales you <b>want</b>, not the sales you have.`);
  h+=hd('What this means for Cost-Smart');
  h+=p(`Cost-Smart is very good at side one. It reads your real numbers and shows you where you're carrying more than the sales need. Use it. Trim the true waste &mdash; the hour you're overstaffed for no reason.`);
  h+=p(`But Cost-Smart only sees the cost. It can't see your strategy. It doesn't know the extra person you put on Tuesday afternoon is a bet you're making on purpose. So when it flags an hour, ask one question: <b>is this waste, or is this a bet?</b> Cut the waste. Protect the bets.`);
  h+=hd('Give it three months');
  h+=p(`Here's the part most people get wrong: they try something for a few weeks, don't see a return, and call it dead. A real strategy needs time. Plan to stick with it for <b>three months</b>. You're not going to learn anything in 30 days &mdash; it just takes time to build.`);
  h+=p(`On the front end it'll look like you're spending money for nothing. That's normal &mdash; same as any marketing, you spend before the return shows up. If you believe in the goal and the strategy, you make it up on the back end. Set the window before you start, and don't judge it early.`);
  h+=hd(`And don't cut too tight`);
  h+=p(`If you're wired like me, you'll want to cut every last thing until the tool says you've got it. Be careful there. Cut too tight and you lose the room to serve well, to grow, to breathe when it gets busy. The best operators I know pull both levers: they cut cost <b>and</b> they invest in growth. One without the other is how you end up efficient and shrinking at the same time.`);
  h+=p(`Run the numbers. Then run the business. That second part is on you &mdash; and it's the fun part.`);
  h+=`<div style="margin-top:8px;padding:14px 16px;border-radius:12px;background:var(--brand-soft);border:1px solid var(--brand-line)"><div style="font-size:14px;color:var(--ink);line-height:1.6"><b>Coming soon:</b> a video walkthrough of this, plus a way to mark certain labor as a growth investment so Cost-Smart leaves it alone. For now &mdash; cut the waste, protect the bets.</div></div>`;
  h+=`<div style="margin-top:14px"><button class="btn pri" style="width:auto;padding:10px 18px" onclick="csInvest()"><i class="ti ti-seeding"></i> Plan a labor investment</button></div>`;
  h+=`<div style="margin-top:16px;font-size:14px;color:var(--muted)">&mdash; Jason</div></div>`;
  v.innerHTML=h; window.scrollTo(0,0);
};
window.csInvest=async function(){
  const v=document.getElementById('view'); if(!v)return; v.innerHTML='<div class="muted">Loading…</div>';
  const [rs,rc,rb]=await Promise.all([
    sb.from('day_items').select('detail').eq('kind','hourly'),
    sb.from('day_items').select('*').eq('kind','csconfig').limit(1),
    sb.from('day_items').select('*').eq('kind','laborbet').order('created_at',{ascending:false})
  ]);
  let cfg={}; try{ if(rc.data&&rc.data[0]) cfg=JSON.parse(rc.data[0].detail||'{}'); }catch(e){}
  const wage=+cfg.avgWage||15;
  let totS=0,totT=0; (rs.data||[]).forEach(r=>{ try{const d=JSON.parse(r.detail||'{}'); totS+=+d.total||0; totT+=+d.txns||0;}catch(e){} });
  const avgTicket=totT>0?totS/totT:0; window._csInv={avgTicket,wage};
  const M$=n=>'$'+Math.round(n||0).toLocaleString();
  const bets=(rb.data||[]).map(r=>{ let d={}; try{d=JSON.parse(r.detail||'{}')}catch(e){} return {id:r.id,d}; });
  const inp='width:100%'; /* look comes from the one field style; this only carries layout */
  let h=`<div class="row" style="gap:10px;margin-bottom:14px"><button class="btn" style="width:auto;padding:9px 16px" onclick="go('costsmart')"><i class="ti ti-arrow-left"></i> Back to Cost-Smart</button></div><div style="max-width:720px">`;
  h+=`<div style="background:linear-gradient(135deg,var(--accent-2),var(--accent));color:#3A2B00;border-radius:12px;padding:20px 22px;margin-bottom:16px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:6px">The other side of labor</div><div style="font-size:26px;font-weight:800">Plan a labor investment</div><div style="font-size:14px;margin-top:5px;color:#5A4600">Not cutting cost &mdash; spending it on purpose, to grow.</div></div>`;
  h+=`<div class="card" style="padding:14px 16px;margin-bottom:16px;border-left:4px solid var(--brand)"><div style="font-size:14px;line-height:1.6;color:var(--ink)"><b>Strategy is the whole game.</b> Throwing three people at a slow drive-thru isn't a plan &mdash; it's a hope. One person with a clear job beats three with none. Define the role, name the belief, give it a real window, and measure it. <span onclick="csLearnLabor()" style="color:var(--brand);font-weight:700;cursor:pointer">Read the teaching &rarr;</span></div></div>`;
  if(bets.length){ h+=`<div class="sec" style="margin-bottom:8px">Your open bets</div>`; bets.forEach(b=>{ const d=b.d; const dc=(d.days||[]).length; const cw=(+d.people||1)*(+d.hours||0)*dc*(+d.wage||wage); const clkb=t=>{ if(!t)return''; let H=+t.slice(0,2); const m=t.slice(3,5); const ap=H<12?'a':'p'; let h12=H%12||12; return h12+(m==='00'?'':':'+m)+ap; }; h+=`<div class="card" style="padding:13px 15px;margin-bottom:10px"><div class="row" style="align-items:flex-start"><div style="flex:1;min-width:0"><div style="font-weight:800;font-size:15.5px;color:var(--ink)">${esc(d.what||'Labor investment')}</div><div style="font-size:12.5px;color:var(--muted);margin-top:2px">${+d.people||1} person &middot; ${clkb(d.start)}&ndash;${clkb(d.end)} &middot; ${dc} day${dc!==1?'s':''}/wk &middot; ${M$(cw)}/week</div>${d.role?`<div style="font-size:14px;color:var(--ink);margin-top:5px"><b>The job:</b> ${esc(d.role)}</div>`:''}${d.belief?`<div style="font-size:14px;color:var(--ink);margin-top:3px"><b>The bet:</b> ${esc(d.belief)}</div>`:''}<div style="font-size:12.5px;color:var(--faint);margin-top:5px">Started ${d.created?new Date(d.created).toLocaleDateString():''} &middot; give it three months, check monthly</div></div><span onclick="csInvestDel('${b.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;flex-shrink:0" title="Remove"><i class="ti ti-trash"></i></span></div></div>`; }); }
  h+=`<div class="card" style="padding:16px 18px;margin-bottom:14px"><div class="sec" style="margin-bottom:12px">Plan a new bet</div>`;
  h+=`<label style="font-size:12.5px;font-weight:700;color:var(--muted)">What are you trying to grow?</label><input id="ivWhat" placeholder="e.g., grow the 2&ndash;4pm daypart" style="${inp};margin:5px 0 14px"/>`;
  h+=`<div class="row" style="gap:10px;flex-wrap:wrap;margin-bottom:12px"><div style="flex:1;min-width:78px"><label style="font-size:12.5px;font-weight:700;color:var(--muted)">People</label><input id="ivPeople" type="number" min="1" value="1" oninput="csInvestCalc()" style="${inp};margin-top:5px"/></div><div style="flex:1;min-width:96px"><label style="font-size:12.5px;font-weight:700;color:var(--muted)">From</label><input id="ivStart" type="time" value="14:00" oninput="csInvestCalc()" style="${inp};margin-top:5px"/></div><div style="flex:1;min-width:96px"><label style="font-size:12.5px;font-weight:700;color:var(--muted)">To</label><input id="ivEnd" type="time" value="16:00" oninput="csInvestCalc()" style="${inp};margin-top:5px"/></div><div style="flex:1;min-width:78px"><label style="font-size:12.5px;font-weight:700;color:var(--muted)">Wage $</label><input id="ivWage" type="number" min="1" step="0.5" value="${wage}" oninput="csInvestCalc()" style="${inp};margin-top:5px"/></div></div>`;
  h+=`<label style="font-size:12.5px;font-weight:700;color:var(--muted)">On which days?</label><div class="row" style="gap:6px;margin:6px 0 12px;flex-wrap:wrap">`+['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((L,i)=>`<label style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border:1px solid var(--line2);border-radius:8px;font-size:14px;cursor:pointer;color:var(--ink)"><input type="checkbox" class="ivDay" data-jsdow="${(i+1)%7}" ${i<5?'checked':''} onchange="csInvestCalc()" style="width:15px;height:15px"/>${L}</label>`).join('')+`</div>`;
  h+=`<div id="csInvResult" style="margin:12px 0 14px"></div>`;
  h+=`<label style="font-size:12.5px;font-weight:700;color:var(--muted)">What is this person's ONE job here?</label><input id="ivRole" placeholder="Not 'help out' — a specific role, e.g. greet + bus tables so the dining room is spotless" style="${inp};margin:5px 0 14px"/>`;
  h+=`<label style="font-size:12.5px;font-weight:700;color:var(--muted)">What do you believe will happen &mdash; and what will you watch?</label><input id="ivBelief" placeholder="e.g., more dine-in and repeat visits; I'll watch dine-in count + reviews" style="${inp};margin:5px 0 14px"/>`;
  h+=`<button class="btn pri" style="width:auto;padding:11px 20px" onclick="csInvestSave()"><i class="ti ti-device-floppy"></i> Save this bet</button></div>`;
  h+=`<div style="font-size:12.5px;color:var(--muted);line-height:1.6;margin-bottom:22px">Marketing bets don't pay on day one. Plan to stick with it <b>three months</b> &mdash; you won't learn much in 30 days, and you'll spend before the return shows up. Check monthly. If it's truly not moving by the end, change the play or stop. That's not failure; that's how you find what works.</div></div>`;
  v.innerHTML=h; setTimeout(csInvestCalc,60); window.scrollTo(0,0);
};
window.csInvestCalc=function(){
  const g=id=>{const e=document.getElementById(id);return e?+e.value:0;};
  const tv=id=>{const e=document.getElementById(id);return e?e.value:'';};
  const hh=t=>{ if(!t)return 0; return (+t.slice(0,2))+(+t.slice(3,5))/60; };
  const inv=window._csInv||{avgTicket:0,wage:15};
  const people=Math.max(1,g('ivPeople')), wage=Math.max(1,g('ivWage')||inv.wage);
  const hours=Math.max(0, hh(tv('ivEnd'))-hh(tv('ivStart')));
  const days=document.querySelectorAll('.ivDay:checked').length;
  const cd=people*hours*wage, cw=cd*days, cm=cw*4.33, c12=cw*12;
  const M$=n=>'$'+Math.round(n||0).toLocaleString();
  const guests=inv.avgTicket>0? Math.ceil(cw/inv.avgTicket) : null;
  const el=document.getElementById('csInvResult'); if(!el)return;
  el.innerHTML=`<div style="background:var(--accent-soft);border:1px solid var(--accent-line);border-radius:12px;padding:14px 16px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:8px">What it costs</div><div class="row" style="gap:18px;flex-wrap:wrap"><div><div style="font-size:18px;font-weight:800;color:var(--ink)">${M$(cd)}</div><div style="font-size:12.5px;color:var(--muted)">per day</div></div><div><div style="font-size:18px;font-weight:800;color:var(--ink)">${M$(cw)}</div><div style="font-size:12.5px;color:var(--muted)">per week</div></div><div><div style="font-size:18px;font-weight:800;color:var(--ink)">${M$(cm)}</div><div style="font-size:12.5px;color:var(--muted)">per month</div></div><div><div style="font-size:18px;font-weight:800;color:var(--accent-ink)">${M$(c12)}</div><div style="font-size:12.5px;color:var(--muted)">a 12-week test</div></div></div>${guests?`<div style="font-size:14px;color:var(--ink);margin-top:10px;border-top:1px solid var(--accent-line);padding-top:9px">To break even it needs to add more than <b>${M$(cw)}/week</b> &mdash; about <b>${guests} more guest${guests>1?'s':''} a week</b> at your ~${M$(inv.avgTicket)} average ticket (more once you count product cost). Grow it past that and you're winning.</div>`:''}</div>`;
};
window.csInvestSave=async function(){
  const gv=id=>{const e=document.getElementById(id);return e?e.value:'';};
  const hh=t=>{ if(!t)return 0; return (+t.slice(0,2))+(+t.slice(3,5))/60; };
  const what=gv('ivWhat').trim(), role=gv('ivRole').trim(), belief=gv('ivBelief').trim();
  const people=+gv('ivPeople')||1, wage=+gv('ivWage')||15, start=gv('ivStart'), end=gv('ivEnd');
  const days=[...document.querySelectorAll('.ivDay:checked')].map(c=>+c.dataset.jsdow);
  const hours=Math.max(0, hh(end)-hh(start));
  if(!what){ alert('What are you trying to grow? Give the bet a name first.'); return; }
  if(!role){ alert("Name this person's one job first — that's the whole point. A bet with no defined role is just throwing people at it."); return; }
  if(!days.length){ alert('Pick at least one day for this bet.'); return; }
  if(hours<=0){ alert('The end time needs to be after the start time.'); return; }
  await sb.from('day_items').insert({kind:'laborbet',title:what.slice(0,80),detail:JSON.stringify({what,role,belief,people,start,end,days,hours,wage,created:new Date().toISOString()}),created_by:state.user.id});
  csInvest();
};
window.csInvestDel=async function(id){ if(!confirm('Remove this bet?'))return; await sb.from('day_items').delete().eq('id',id); csInvest(); };
window.csDay=async function(dw){ const y=window.scrollY||document.documentElement.scrollTop||0; state.ctx.csDow=dw; await vCostSmart(document.getElementById('view')); window.scrollTo(0,y); };
window.csToggleHelp=function(){ const b=document.getElementById('csHelpBody'); if(!b)return; const hide=b.style.display!=='none'; b.style.display=hide?'none':'block'; try{localStorage.setItem('cs_help_hidden',hide?'1':'0');}catch(e){} const c=document.getElementById('csHelpChev'); if(c)c.className='ti ti-chevron-'+(hide?'down':'up'); };
window.csToggleDetail=function(){ const b=document.getElementById('csDetail'); if(!b)return; const open=b.style.display==='none'; b.style.display=open?'block':'none'; try{localStorage.setItem('cs_detail_open',open?'1':'0');}catch(e){} const c=document.getElementById('csDetChev'); if(c)c.className='ti ti-chevron-'+(open?'up':'down'); };
window.csSaveTarget=async function(mode){ const g=id=>{const e=document.getElementById(id);return e?+e.value:null;}; const splhTarget=Math.max(1,g('csTarget')||40); const pctTarget=Math.min(60,Math.max(1,g('csPct')||25)); const tplhTarget=Math.max(1,g('csTplh')||6); const minCov=Math.max(1,g('csMin')||2); const minClose=Math.max(1,g('csMinClose')||3); const avgWage=Math.max(1,g('csWage')||15); const m=['pct','splh','tplh'].includes(mode)?mode:'splh'; const _rk=await window._replaceKind('csconfig',{kind:'csconfig',title:'csconfig',detail:JSON.stringify({splhTarget,pctTarget,tplhTarget,minCov,minClose,avgWage,mode:m}),created_by:state.user.id}); if(!_rk.ok){ alert(window._replaceMsg(_rk)); return; } vCostSmart(document.getElementById('view')); };
function heroTile(){ return `<svg class="phero-svg" width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="none"><defs><pattern id="swtile" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M20 0 L40 20 L20 40 L0 20 Z" fill="none" stroke="#EAF7FA" stroke-width="1.1"/><circle cx="20" cy="20" r="2.2" fill="#EAF7FA"/><path d="M20 6 L20 34 M6 20 L34 20" stroke="#EAF7FA" stroke-width=".7"/></pattern></defs><rect width="400" height="200" fill="url(#swtile)" opacity=".13"/></svg>`; }
/* The Academy's hero and Today's band were two teal blocks built weeks apart, so the two
   pages that open the app did not look like they came from the same product. One band. */
function heroBanner(eyebrow,titleHTML,sub,ctaHTML,ghost){
  const wordsAndAction = ctaHTML
    ? `<div class="pb-words"><div class="pb-eyebrow">${eyebrow}</div><div class="pb-title">${titleHTML}</div>${sub?`<div class="pb-sub">${sub}</div>`:''}</div>${ctaHTML}`
    : `<div class="pb-eyebrow">${eyebrow}</div><div class="pb-title">${titleHTML}</div>${sub?`<div class="pb-sub">${sub}</div>`:''}`;
  return `<div class="pband${ctaHTML?' with-cta':''}"><i class="ti ${ghost||'ti-school'} pb-ghost"></i><div class="pb-in">${wordsAndAction}</div></div>`;
}
function smartResume(){
  const vt=visibleTracks();
  const started=t=>trackLessons(t.id).some(x=>isDone(x.id));
  // 1) mid-module: the last lesson they actually opened, if unfinished
  let lv=null; try{ lv=JSON.parse(localStorage.getItem('sw_last')||'null'); }catch(e){}
  if(lv&&lv.lid){ const tt=state.tracks.find(x=>x.id===lv.tid); const ll=tt&&trackLessons(tt.id).find(x=>x.id===lv.lid); if(ll&&!isDone(ll.id)&&vt.some(x=>x.id===tt.id)) return {t:tt,l:ll,verb:'Resume'}; }
  // 2) something the owner assigned to them that isn't finished
  const uid=state.user&&state.user.id;
  const mine=(state.assignments||[]).filter(a=>a.user_id===uid).map(a=>a.track_id);
  for(const tid of mine){ const tt=vt.find(x=>x.id===tid); if(!tt) continue; for(const l of trackLessons(tid)){ if(!isDone(l.id)) return {t:tt,l,verb:started(tt)?'Continue':'Start'}; } }
  // 3) otherwise the natural next module
  for(const t of vt){ for(const l of trackLessons(t.id)){ if(!isDone(l.id)) return {t,l,verb:started(t)?'Continue':'Start'}; } }
  return null;
}
function vHome(v){
  const name=state.profile?state.profile.name:"";
  const _first=String(name||'').split(/\s+/)[0]||''; setTitle(`Welcome back, ${_first.charAt(0).toUpperCase()+_first.slice(1)}`, "Your training");
  const rz=smartResume();
  const cta = rz ? `<button class="phero-cta" onclick="go('lesson',{tid:'${rz.t.id}',lid:'${rz.l.id}'})"><span class="pd">&#9654;</span> ${rz.verb} — ${esc(rz.l.title)}</button>` : '';
  let h = heroBanner('The Academy', 'Learn it.<br>Lead it. <span class="hl">Own it.</span>', 'Everything your team needs to grow — from leading people to running every station — in one place, at their own pace.', cta);
  const _vt=visibleTracks();
  const _dev=_vt.filter(t=>(t.category||'development')!=='operations');
  const _ops=_vt.filter(t=>t.category==='operations');
  const ICON_SCHOOL='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="1.8"><path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1 2.7 2.5 6 2.5s6-1.5 6-2.5v-5"/></svg>';
  const ICON_TOOLS='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#3A2B00" stroke-width="1.8"><path d="M14.7 6.3a4 4 0 00-5.4 5.4l-6 6 2 2 6-6a4 4 0 005.4-5.4l-2.3 2.3-2-2 2.3-2.3z"/></svg>';
  const _entry=(cat,label,desc,list,tone)=>{ if(!list.length) return ''; const dc=list.filter(t=>trackDone(t.id)).length;
    return `<div class="entrycard" style="position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;box-shadow:0 10px 26px rgba(23,37,42,.09);cursor:pointer" onclick="go('acat',{cat:'${cat}'})"><div style="position:absolute;top:0;left:0;right:0;height:5px;background:${tone.bar}"></div><div class="emedallion" style="background:${tone.med};box-shadow:0 8px 18px ${tone.sh}">${tone.icon}</div><div style="font-weight:800;font-size:18px;letter-spacing:-.01em">${label}</div><div class="muted" style="font-size:14px;margin-top:5px;line-height:1.5">${desc}</div><div style="font-weight:600;font-size:15.5px;letter-spacing:-.012em;text-transform:none;margin-top:14px;color:${tone.ink}">${list.length} ${list.length===1?'track':'tracks'}${dc?` &middot; ${dc} certified`:''} &middot; Open &rarr;</div></div>`; };
  const dev=_entry('development','Leadership &amp; Development','Grow into and beyond your role.',_dev,{bar:'linear-gradient(90deg,var(--tealmid),var(--teallite))',med:'linear-gradient(135deg,var(--tealmid),var(--tealdark))',sh:'rgba(46,125,138,.36)',icon:ICON_SCHOOL,ink:'var(--brand)'});
  const ops=_entry('operations','Operations &amp; How-To','The daily craft, station by station.',_ops,{bar:'linear-gradient(90deg,var(--accent-2),var(--accent))',med:'linear-gradient(135deg,var(--accent),var(--accent-2))',sh:'rgba(229,168,0,.4)',icon:ICON_TOOLS,ink:'var(--accent-ink)'});
  /* Recipes are training material, not a track -- nobody certifies on a cream cheese --
     but it sat under the two entry cards as a plain row and read like an afterthought.
     Same card, same weight, third tone. */
  const ICON_BOOK='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="1.8"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M8 7.5h7M8 11h7"/></svg>';
  const _nrec=(state._recipeCount!=null)?state._recipeCount:null;
  const rec=`<div class="entrycard" style="position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;box-shadow:0 10px 26px rgba(23,37,42,.09);cursor:pointer" onclick="go('recipes',{})"><div style="position:absolute;top:0;left:0;right:0;height:5px;background:linear-gradient(90deg,#8A5CF6,#C9AEFF)"></div><div class="emedallion" style="background:linear-gradient(135deg,#8A5CF6,#5A2FC2);box-shadow:0 8px 18px rgba(138,92,246,.36)">${ICON_BOOK}</div><div style="font-weight:800;font-size:18px;letter-spacing:-.01em">Recipes</div><div class="muted" style="font-size:14px;margin-top:5px;line-height:1.5">Every recipe and exactly what goes in it.</div><div style="font-weight:600;font-size:15.5px;letter-spacing:-.012em;margin-top:14px;color:var(--tealdark)">${_nrec!=null?_nrec+' recipe'+(_nrec===1?'':'s'):'Reference'} &middot; Open &rarr;</div></div>`;
  /* Who has finished what is a training question, so it lives in the Academy rather
     than as a tab on Team next to the roster. */
  const ICON_PROG='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="1.8"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
  const prog=`<div class="entrycard" style="position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;box-shadow:0 10px 26px rgba(23,37,42,.09);cursor:pointer" onclick="go('summary')"><div style="position:absolute;top:0;left:0;right:0;height:5px;background:linear-gradient(90deg,#3FA06B,#7FD0A4)"></div><div class="emedallion" style="background:linear-gradient(135deg,#3FA06B,#227048);box-shadow:0 8px 18px rgba(63,160,107,.34)">${ICON_PROG}</div><div style="font-weight:800;font-size:18px;letter-spacing:-.01em">Progress</div><div class="muted" style="font-size:14px;margin-top:5px;line-height:1.5">Who has finished what, and who is stuck.</div><div style="font-weight:600;font-size:15.5px;letter-spacing:-.012em;margin-top:14px;color:#227048">Open &rarr;</div></div>`;
  const ICON_FILE='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="1.8"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/></svg>';
  const ICON_BUILD='<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#fff" stroke-width="1.8"><path d="M3 21l3-1 11-11-2-2L4 18z"/><path d="M15 5l4 4"/></svg>';
  const _tile=(pg,label,desc,bar,med,sh,icon,ink)=>!canSee(pg)?'':`<div class="entrycard" style="position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:22px;box-shadow:0 10px 26px rgba(23,37,42,.09);cursor:pointer" onclick="go('${pg}')"><div style="position:absolute;top:0;left:0;right:0;height:5px;background:${bar}"></div><div class="emedallion" style="background:${med};box-shadow:0 8px 18px ${sh}">${icon}</div><div style="font-weight:800;font-size:18px;letter-spacing:-.01em">${label}</div><div class="muted" style="font-size:14px;margin-top:5px;line-height:1.5">${desc}</div><div style="font-weight:600;font-size:15.5px;letter-spacing:-.012em;margin-top:14px;color:${ink}">Open &rarr;</div></div>`;
  const res=_tile('resources','Resources','Files and links your team needs to hand.','linear-gradient(90deg,#5C7CE0,#9DB1F0)','linear-gradient(135deg,#5C7CE0,#2F4BA8)','rgba(92,124,224,.34)',ICON_FILE,'#2F4BA8');
  const bld=_tile('build','Create training','Write a new track, module or lesson.','linear-gradient(90deg,#B0539B,#D98FC8)','linear-gradient(135deg,#B0539B,#78256A)','rgba(176,83,155,.34)',ICON_BUILD,'#78256A');
  if(_vt.length) h+=`<div class="entrygrid">${dev}${ops}${prog}${res}${bld}</div>`;
  else h+=`<div class="entrygrid">${prog}${res}${bld}</div>`;
  v.innerHTML=h;
  /* Fill in the count once, quietly, so the card is not lying on a cold load. */
  if(state._recipeCount==null){
    sb.from('day_items').select('id',{count:'exact',head:true}).eq('kind','recipe')
      .then(r=>{ state._recipeCount=(r&&r.count)||0; if(state.page==='home') vHome(document.getElementById('view')); })
      .catch(()=>{ state._recipeCount=0; });
  }
}