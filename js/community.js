
function _chanRow(c,i,n){ const cc='padding:8px;border:1px solid var(--line2);border-radius:8px;background:var(--card);color:var(--ink);font-family:inherit;font-size:13px'; return `<div style="border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:9px;${c.hidden?'opacity:.55':''}"><div class="row" style="gap:9px;align-items:center"><div style="display:flex;flex-direction:column;gap:1px"><button onclick="chanMove(${i},-1)" ${i===0?'disabled':''} style="border:none;background:none;cursor:pointer;color:var(--muted);font-size:14px;line-height:1;${i===0?'opacity:.25':''}">▲</button><button onclick="chanMove(${i},1)" ${i===n-1?'disabled':''} style="border:none;background:none;cursor:pointer;color:var(--muted);font-size:14px;line-height:1;${i===n-1?'opacity:.25':''}">▼</button></div><i class="ti ${c.icon||'ti-hash'}" style="color:var(--brand);font-size:18px"></i><input value="${esc(c.label)}" oninput="chanField(${i},'label',this.value)" placeholder="Channel name" style="flex:1;min-width:0;${cc};font-weight:600"/><button onclick="chanToggle(${i},'hidden')" title="${c.hidden?'Show this channel':'Hide this channel'}" style="border:1px solid var(--line2);background:var(--card);border-radius:8px;padding:8px 11px;cursor:pointer;color:${c.hidden?'var(--brand)':'var(--muted)'};font-size:12.5px;font-weight:700;white-space:nowrap">${c.hidden?'Hidden':'Visible'}</button></div><div class="row" style="gap:16px;margin-top:9px;flex-wrap:wrap;font-size:12.5px"><label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" ${c.memberVisible?'checked':''} onchange="chanToggle(${i},'memberVisible')"/> <span>Team can see it</span></label><label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" ${c.announceOnly?'checked':''} onchange="chanToggle(${i},'announceOnly')"/> <span>Leaders-only posting</span></label>${c.builtin?'<span class="faint" style="font-size:12.5px">built-in</span>':`<span style="color:#B32D2D;cursor:pointer;font-size:12.5px;font-weight:600" onclick="chanRemove(${i})">Remove</span>`}</div></div>`; }
function renderChanManager(){ let m=document.getElementById('chm'); if(!m){ m=document.createElement('div'); m.id='chm'; m.style.cssText='position:fixed;inset:0;background:rgba(16,24,40,.5);z-index:9999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:22px'; m.onclick=e=>{if(e.target===m)m.remove();}; document.body.appendChild(m); } const arr=window._chanEdit||[]; const rows=arr.map((c,i)=>_chanRow(c,i,arr.length)).join(''); m.innerHTML=`<div style="background:var(--card);width:100%;max-width:600px;border-radius:12px;padding:22px 20px 24px"><div style="font-weight:800;font-size:18px;margin-bottom:4px">Manage channels</div><div class="faint" style="font-size:12.5px;margin-bottom:16px;line-height:1.55">Rename, reorder, hide, or add channels. <b>Hiding keeps every post</b> — the team just won't see the channel. Nothing here deletes messages. "Leaders-only posting" makes a channel announce-only.</div>${rows}<div class="row" style="gap:8px;margin-top:6px"><input id="chanNew" placeholder="Add a channel — e.g. Catering, Kudos, Maintenance" onkeydown="if(event.key==='Enter')chanAdd()" style="flex:1"/><button class="btn" style="width:auto" onclick="chanAdd()"><i class="ti ti-plus"></i> Add</button></div><div class="row" style="gap:8px;margin-top:18px"><button class="btn" style="width:auto;margin-left:auto" onclick="document.getElementById('chm').remove()">Cancel</button><button class="btn pri" style="width:auto" onclick="chanSave()"><i class="ti ti-check"></i> Save channels</button></div></div>`; }
window.chanMove=function(i,d){ const a=window._chanEdit; const j=i+d; if(!a||j<0||j>=a.length)return; const t=a[i]; a[i]=a[j]; a[j]=t; renderChanManager(); };
window.chanField=function(i,f,v){ if(window._chanEdit&&window._chanEdit[i]) window._chanEdit[i][f]=v; };
window.chanToggle=function(i,f){ const c=window._chanEdit&&window._chanEdit[i]; if(c){ c[f]=!c[f]; renderChanManager(); } };
window.chanRemove=function(i){ const c=window._chanEdit&&window._chanEdit[i]; if(!c)return; if(!confirm('Remove the "'+(c.label||'')+'" channel from the app? Existing posts stay in the database, but the channel disappears from the list.'))return; window._chanEdit.splice(i,1); renderChanManager(); };
window.chanAdd=function(){ const inp=document.getElementById('chanNew'); const nm=(inp&&inp.value||'').trim(); if(!nm)return; let base=nm.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||('ch'+Date.now()); let id=base,k=1; const taken=new Set((window._chanEdit||[]).map(c=>c.id)); while(taken.has(id)){ id=base+'-'+(++k); } window._chanEdit.push({id,label:nm,announceOnly:false,memberVisible:true,icon:'ti-hash',hidden:false,builtin:false}); renderChanManager(); const el=document.getElementById('chm'); if(el) el.scrollTop=el.scrollHeight; };
window.chanSave=async function(){ const arr=window._chanEdit||[]; const rows=arr.map((c,i)=>({kind:'chandef',title:c.id,on_date:null,detail:JSON.stringify({id:c.id,label:(c.label||c.id).trim(),announceOnly:!!c.announceOnly,memberVisible:!!c.memberVisible,icon:c.icon||'ti-hash',hidden:!!c.hidden,order:i}),created_by:state.user.id})); try{ const _rk=await window._replaceKind('chandef', rows); if(!_rk.ok){ alert('Could not save channels. '+window._replaceMsg(_rk)); return; } }catch(e){ alert('Could not save channels: '+(e&&e.message||e)); return; } const m=document.getElementById('chm'); if(m)m.remove(); state.community=null; go('community',{ch:state.ctx.ch||'announcements'}); };
// ── Import chats: read an exported message.json (GroupMe shape), map to a channel, recreate as posts with original names + dates. Media links reference the source app's servers.
window.importChats=function(){ window._icData=null; renderImport(); };
function renderImport(){ let m=document.getElementById('icm'); if(!m){ m=document.createElement('div'); m.id='icm'; m.style.cssText='position:fixed;inset:0;background:rgba(16,24,40,.5);z-index:9999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:22px'; m.onclick=e=>{ if(e.target===m && !window._icBusy) m.remove(); }; document.body.appendChild(m); } const d=window._icData; let inner='';
  if(!d){ inner=`<div style="font-weight:800;font-size:18px;margin-bottom:4px">Import chats</div><div class="faint" style="font-size:12.5px;line-height:1.6;margin-bottom:14px">Bring an old group's history into a channel. When GroupMe exports a group it gives you a file named <b>message.json</b> — the full list of messages: who wrote them, what they said, when, and any photos. Drop that file here and I'll turn each one into a post, keeping the original names and dates.</div><input type="file" id="icfile" accept=".json,application/json" multiple onchange="icParse(this)" style="display:none"/><button class="btn pri" style="width:auto" onclick="document.getElementById('icfile').click()"><i class="ti ti-upload"></i> Choose message.json</button><div class="faint" style="font-size:12.5px;margin-top:10px">You can pick more than one file if the export was split. Photos and videos come across as links to the original app's servers.</div><div class="row" style="margin-top:18px"><button class="btn" style="width:auto;margin-left:auto" onclick="document.getElementById('icm').remove()">Cancel</button></div>`; }
  else if(d.step==='review'){ const chans=effectiveChannels().filter(c=>!c.hidden); inner=`<div style="font-weight:800;font-size:18px;margin-bottom:10px">Review the import</div><div class="card" style="padding:13px 15px;margin-bottom:14px"><div style="font-size:14px;line-height:1.85"><b>${d.total.toLocaleString()}</b> messages found${d.skippedSys?` <span class="faint">(plus ${d.skippedSys} system messages I'll skip)</span>`:''}<br><b>${d.authors}</b> different people<br><b>${d.withMedia}</b> with a photo or video${d.range?`<br>From <b>${d.range}</b>`:''}</div></div><div style="font-weight:700;font-size:14px;margin-bottom:6px">Put these in…</div><select id="icChan" onchange="document.getElementById('icNewWrap').style.display=this.value==='__new__'?'block':'none'" style="width:100%;margin-bottom:8px">${chans.map(c=>`<option value="${c.id}">${esc(c.label)}</option>`).join('')}<option value="__new__">➕ A new channel…</option></select><div id="icNewWrap" style="display:none;margin-bottom:8px"><input id="icNewName" placeholder="New channel name — e.g. Old GroupMe" style="width:100%"/></div><label style="display:inline-flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer;margin-top:4px"><input type="checkbox" id="icKeepDates" checked/> Keep the original dates</label><div class="card" style="padding:11px 14px;margin-top:14px;background:var(--amber-soft);border-color:var(--amber)"><div style="font-size:12.5px;line-height:1.55">Importing the same file twice makes duplicate posts. Photos/videos link to the original app's servers — if that app deletes them the link can go dark, so download anything you must keep.</div></div><div class="row" style="gap:8px;margin-top:16px"><button class="btn" style="width:auto;margin-left:auto" onclick="window._icData=null;renderImport()">Back</button><button class="btn pri" style="width:auto" onclick="icRun()"><i class="ti ti-download"></i> Import ${d.total.toLocaleString()} posts</button></div>`; }
  else if(d.step==='done'){ inner=`<div style="font-weight:800;font-size:18px;margin-bottom:8px">✅ Imported</div><div style="font-size:14px;line-height:1.7;margin-bottom:16px"><b>${d.made.toLocaleString()}</b> posts added to <b>${esc(d.chanLabel)}</b>${d.failed?`<br><span style="color:#B32D2D">${d.failed} couldn't be added.</span>`:''}</div><div class="row"><button class="btn pri" style="width:auto;margin-left:auto" onclick="document.getElementById('icm').remove();state.community=null;go('community',{ch:'${d.chanId}'})">See the channel</button></div>`; }
  m.innerHTML=`<div style="background:var(--card);width:100%;max-width:560px;border-radius:12px;padding:22px 20px 24px">${inner}</div>`;
}
window.icParse=function(input){ const files=[...(input.files||[])]; if(!files.length)return; let msgs=[], read=0;
  const finish=()=>{ const norm=[]; let skippedSys=0; msgs.forEach(mm=>{ if(!mm||typeof mm!=='object')return; const isSys=(mm.system===true)||(mm.sender_type==='system'); if(isSys){ skippedSys++; return; } const text=(mm.text!=null?String(mm.text):''); const att=Array.isArray(mm.attachments)?mm.attachments:[]; let mediaUrl=null,mediaType=null; for(const a of att){ if(!a)continue; if((a.type==='image'||a.type==='linked_image')&&a.url){ mediaUrl=a.url; mediaType='image'; break; } if(a.type==='video'&&a.url){ mediaUrl=a.url; mediaType='video'; break; } } if(!text && !mediaUrl) return; let ts=+mm.created_at; if(!ts && mm.created_at){ const p=Date.parse(mm.created_at); if(!isNaN(p)) ts=Math.floor(p/1000); } norm.push({ name:(mm.name||mm.nickname||'Someone'), text, created_at:ts||0, mediaUrl, mediaType }); });
    if(!norm.length){ alert('I couldn’t find any messages in that file. Make sure it’s the message.json from the export.'); return; }
    const authors=new Set(norm.map(x=>x.name)).size; const withMedia=norm.filter(x=>x.mediaUrl).length; const times=norm.map(x=>x.created_at).filter(Boolean).sort((a,b)=>a-b); const fmt=t=>{ const dt=new Date(t*1000); return (dt.getMonth()+1)+'/'+dt.getDate()+'/'+dt.getFullYear(); }; const range=times.length?(fmt(times[0])+' – '+fmt(times[times.length-1])):''; window._icData={ step:'review', msgs:norm, total:norm.length, authors, withMedia, skippedSys, range }; renderImport(); };
  files.forEach(f=>{ const r=new FileReader(); r.onload=()=>{ try{ const j=JSON.parse(r.result); const arr=Array.isArray(j)?j:(Array.isArray(j.messages)?j.messages:[]); msgs=msgs.concat(arr); }catch(e){ alert('That file isn’t valid JSON: '+f.name); } read++; if(read===files.length) finish(); }; r.onerror=()=>{ read++; if(read===files.length) finish(); }; r.readAsText(f); }); };
window.icRun=async function(){ const d=window._icData; if(!d||!d.msgs)return; const sel=document.getElementById('icChan'); let chanId=sel?sel.value:'announcements'; let chanLabel=''; const keepDates=!!((document.getElementById('icKeepDates')||{}).checked);
  if(chanId==='__new__'){ const nm=((document.getElementById('icNewName')||{}).value||'').trim(); if(!nm){ alert('Give the new channel a name.'); return; } let base=nm.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||('ch'+Date.now()); const existing=new Set(effectiveChannels().map(c=>c.id)); let id=base,k=1; while(existing.has(id)){ id=base+'-'+(++k); } const order=effectiveChannels().length; const ins=await sb.from('day_items').insert({kind:'chandef',title:id,on_date:null,detail:JSON.stringify({id,label:nm,announceOnly:false,memberVisible:true,icon:'ti-hash',hidden:false,order}),created_by:state.user.id}); if(ins&&ins.error){ alert('Could not create the channel: '+ins.error.message); return; } chanId=id; chanLabel=nm; } else { const c=effectiveChannels().find(x=>x.id===chanId); chanLabel=c?c.label:chanId; }
  window._icBusy=true; const rows=d.msgs.map(mm=>{ const o={ author_id:state.user.id, author_name:mm.name, channel:chanId, body:mm.text||'', media_url:mm.mediaUrl||null, media_type:mm.mediaType||null }; if(keepDates && mm.created_at){ o.created_at=new Date(mm.created_at*1000).toISOString(); } return o; });
  let made=0,failed=0; const CH=200; const btn=document.querySelector('#icm .btn.pri'); if(btn){ btn.style.pointerEvents='none'; btn.style.opacity='.75'; }
  for(let i=0;i<rows.length;i+=CH){ const batch=rows.slice(i,i+CH); let r=await sb.from('posts').insert(batch); if(r&&r.error&&keepDates){ const b2=batch.map(x=>{ const y=Object.assign({},x); delete y.created_at; return y; }); r=await sb.from('posts').insert(b2); } if(r&&r.error){ failed+=batch.length; } else { made+=batch.length; } if(btn){ btn.innerHTML=`<i class="ti ti-loader"></i> Importing… ${Math.min(i+CH,rows.length).toLocaleString()}/${rows.length.toLocaleString()}`; } }
  window._icBusy=false; window._icData={ step:'done', made, failed, chanId, chanLabel }; state.community=null; renderImport(); };
window.comSearch=function(q){ state.ctx.q=q; state.ctx.media=false; window._comRedraw(); setTimeout(()=>{const i=document.getElementById('comq'); if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},0); };
window.comMedia=function(on){ state.ctx.media=on; state.ctx.q=''; window._comRedraw(); };
const REACT_EMOJIS=['❤️','👍','🎉','😂','👏','🔥'];
function reactionBar(p){
  const rs=(state.community.reactions||[]).filter(r=>r.post_id===p.id);
  const by={}; rs.forEach(r=>{ (by[r.emoji]=by[r.emoji]||[]).push(r.user_id); });
  const mine=state.user.id; const nm={}; (state.community.profiles||[]).forEach(pr=>nm[pr.id]=pr.name);
  const bar=REACT_EMOJIS.map(e=>{ const u=by[e]||[]; const on=u.includes(mine); const n=u.length; return `<button onclick="react(${p.id},'${e}')" style="border:1px solid ${on?'var(--brand)':'var(--line2)'};background:${on?'var(--brand-soft)':'var(--card)'};border-radius:999px;padding:3px 10px;font-size:14px;cursor:pointer;line-height:1.2;display:inline-flex;align-items:center;gap:5px;transition:transform .08s ease">${e}${n?`<span style="font-size:12.5px;font-weight:700;color:${on?'var(--brand)':'var(--muted)'}">${n}</span>`:''}</button>`; }).join('');
  const who=Object.keys(by).map(e=>`${e} ${by[e].map(id=>id===mine?'You':(nm[id]||'Someone')).join(', ')}`).join('    ');
  return `<div style="margin-top:11px"><div class="row" style="gap:6px;flex-wrap:wrap">`+bar+`</div>`+(who?`<div class="faint" style="font-size:12.5px;margin-top:6px;line-height:1.5">${esc(who)}</div>`:'')+`</div>`;
}
/* Pinning is one row saying "this post matters", not a copy of the post -- so editing the
   original edits what is pinned, and unpinning loses nothing. */
window.pinPost=async function(pid){
  const r=await sb.from('day_items').insert({kind:'pin',title:String(pid),on_date:null,
    detail:JSON.stringify({by:(state.profile&&state.profile.name)||'',at:new Date().toISOString()}),
    created_by:state.user.id});
  if(r&&r.error){ alert('Could not pin that: '+r.error.message); return; }
  state.community=null; await window._comRedraw();
};
window.unpinPost=async function(pid){
  const r=await sb.from('day_items').delete().eq('kind','pin').eq('title',String(pid));
  if(r&&r.error){ alert('Could not unpin that: '+r.error.message); return; }
  state.community=null; await window._comRedraw();
};
window.react=async function(pid,emoji){ const mine=state.user.id; const arr=state.community.reactions||(state.community.reactions=[]); const idx=arr.findIndex(r=>r.post_id===pid&&r.user_id===mine&&r.emoji===emoji); if(idx>=0){ arr.splice(idx,1); sb.from('reactions').delete().eq('post_id',pid).eq('user_id',mine).eq('emoji',emoji).then(()=>{}); } else { arr.push({post_id:pid,user_id:mine,emoji}); sb.from('reactions').insert({post_id:pid,user_id:mine,emoji}).then(()=>{}); } window._comRedraw(); };
window.editPost=function(pid){ const p=(state.community.posts||[]).find(x=>x.id===pid); if(!p)return; const m=document.createElement('div'); m.id='epm'; m.style.cssText='position:fixed;inset:0;background:rgba(16,24,40,.45);z-index:9999;display:flex;align-items:flex-end;justify-content:center'; m.onclick=e=>{if(e.target===m)m.remove();}; m.innerHTML=`<div style="background:var(--card);width:100%;max-width:480px;border-radius:12px 16px 0 0;padding:20px 20px 26px"><div style="font-weight:700;font-size:15.5px;margin-bottom:10px">Edit post <span class="faint" style="font-weight:400;font-size:12.5px">— Enter to save, Shift+Enter for a new line</span></div><textarea id="epbody" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();savePostEdit(${pid});}" style="width:100%;min-height:120px">${esc(p.body||'')}</textarea><div class="row" style="gap:8px;margin-top:14px"><button class="btn" style="width:auto;margin-left:auto" onclick="document.getElementById('epm').remove()">Cancel</button><button class="btn pri" style="width:auto" onclick="savePostEdit(${pid})">Save</button></div></div>`; document.body.appendChild(m); setTimeout(()=>{const t=document.getElementById('epbody'); if(t){t.focus();t.setSelectionRange(t.value.length,t.value.length);}},0); };
window.savePostEdit=async function(pid){ const body=((document.getElementById('epbody')||{}).value||'').trim(); if(!body)return; const r=await sb.from('posts').update({body}).eq('id',pid); if(r&&r.error){ alert('Could not save: '+r.error.message); return; } const m=document.getElementById('epm'); if(m)m.remove(); const p=(state.community.posts||[]).find(x=>x.id===pid); if(p)p.body=body; window._comRedraw(); };
window.delPostC=async function(pid){ if(!confirm('Delete this post? This can’t be undone.'))return; await sb.from('comments').delete().eq('post_id',pid); await sb.from('reactions').delete().eq('post_id',pid); await sb.from('posts').delete().eq('id',pid); state.community=null; go('community',{ch:state.ctx.ch||'announcements'}); };
window.editComment=function(cid){ const c=(state.community.comments||[]).find(x=>x.id===cid); if(!c)return; const m=document.createElement('div'); m.id='ecm'; m.style.cssText='position:fixed;inset:0;background:rgba(16,24,40,.45);z-index:9999;display:flex;align-items:flex-end;justify-content:center'; m.onclick=e=>{if(e.target===m)m.remove();}; m.innerHTML=`<div style="background:var(--card);width:100%;max-width:480px;border-radius:12px 16px 0 0;padding:20px 20px 26px"><div style="font-weight:700;font-size:15.5px;margin-bottom:10px">Edit reply <span class="faint" style="font-weight:400;font-size:12.5px">— Enter to save, Shift+Enter for a new line</span></div><textarea id="ecbody" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();saveCommentEdit(${cid});}" style="width:100%;min-height:90px">${esc(c.body||'')}</textarea><div class="row" style="gap:8px;margin-top:14px"><button class="btn" style="width:auto;margin-left:auto" onclick="document.getElementById('ecm').remove()">Cancel</button><button class="btn pri" style="width:auto" onclick="saveCommentEdit(${cid})">Save</button></div></div>`; document.body.appendChild(m); setTimeout(()=>{const t=document.getElementById('ecbody'); if(t){t.focus();t.setSelectionRange(t.value.length,t.value.length);}},0); };
window.saveCommentEdit=async function(cid){ const body=((document.getElementById('ecbody')||{}).value||'').trim(); if(!body)return; const r=await sb.from('comments').update({body}).eq('id',cid); if(r&&r.error){ alert('Could not save this reply: '+r.error.message); return; } const m=document.getElementById('ecm'); if(m)m.remove(); const c=(state.community.comments||[]).find(x=>x.id===cid); if(c)c.body=body; window._comRedraw(); };
window.delComment=async function(cid){ if(!confirm('Delete this reply?'))return; const _dr=await sb.from('comments').delete().eq('id',cid); if(_dr&&_dr.error){ alert('Could not delete that reply: '+_dr.error.message); return; } const arr=state.community.comments||[]; const i=arr.findIndex(x=>x.id===cid); if(i>=0)arr.splice(i,1); window._comRedraw(); };
/* ---------- Redraw without losing what somebody is typing ----------
   Every reaction, reply, vote and pin rebuilt the whole page: a half-typed announcement
   vanished because somebody tapped a thumbs-up underneath it, and the screen jumped back
   to the top. One door for every redraw that is not a navigation: it carries the typed
   text, the attachment and the scroll position across. */
window._comRedraw=async function(){
  const v=document.getElementById('view'); if(!v || state.page!=='community') return;
  const keep={}; const np=document.getElementById('np'); if(np) keep.np=np.value;
  v.querySelectorAll('input[id^="rc"]').forEach(function(e){ if(e.value) keep[e.id]=e.value; });
  const ae=document.activeElement; const fid=ae&&ae.id&&(ae.id==='np'||/^rc/.test(ae.id))?ae.id:null;
  const y=window.scrollY;
  window._comKeep=true;
  try{ await vCommunity(v); } finally { window._comKeep=false; }
  Object.keys(keep).forEach(function(id){ const e=document.getElementById(id); if(e && !e.value) e.value=keep[id]; });
  try{ if(window._rec) _voiceUI(); else if(window._npmedia) _mediaPreview(window._npmedia); }catch(e){}
  if(fid){ const e=document.getElementById(fid); if(e){ try{ e.focus({preventScroll:true}); }catch(_){} } }
  try{ window.scrollTo(0,y); }catch(e){}
};
function _mediaPreview(f){
  if((f.type||'').indexOf('audio')===0){ _voicePreview(f,0); return; }
  const url=URL.createObjectURL(f); const isVid=(f.type||'').startsWith('video'); const pv=document.getElementById('npprev');
  if(pv) pv.innerHTML=(isVid?`<video src="${url}" style="max-width:100%;max-height:240px;border-radius:12px" controls></video>`:`<img src="${url}" style="max-width:100%;max-height:240px;border-radius:12px;display:block"/>`)+`<div class="row" style="margin-top:5px;gap:8px"><span class="faint" style="font-size:12.5px">${esc(f.name)}</span><span style="color:var(--brand);cursor:pointer;font-size:12.5px;font-weight:600" onclick="clearMedia()">Remove</span></div>`;
}
/* Messages only ever loaded once. Somebody who left the app open saw this morning's feed
   all day, with no badge. Coming back to the app is the moment to look again. */
document.addEventListener('visibilitychange',function(){
  if(document.hidden || typeof state==='undefined' || !state.user) return;
  const now=Date.now(); if(now-(window._comVisAt||0)<20000) return; window._comVisAt=now;
  try{ if(state.page==='community' && state.community && !window._rec){ state.community=null; window._comRedraw(); } }catch(e){}
  try{ if(typeof loadCommunityUnread==='function') loadCommunityUnread(); }catch(e){}
});
window._npmedia=null;
window.pickMedia=function(inp){ const f=inp.files&&inp.files[0]; if(!f)return; if(f.size>60*1024*1024){ alert('That file is over 60 MB. Please pick a shorter video or a smaller photo.'); inp.value=''; return; } window._npmedia=f; _mediaPreview(f); };
window.clearMedia=function(){ window._npmedia=null; const p=document.getElementById('npprev'); if(p)p.innerHTML=''; const i=document.getElementById('npfile'); if(i)i.value=''; };
async function uploadMedia(f){ if(!f)return null; const ext=(f.name.split('.').pop()||'bin').toLowerCase(); const path=state.user.id+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,7)+'.'+ext; const { error }=await sb.storage.from('media').upload(path,f,{contentType:f.type||'application/octet-stream',upsert:false}); if(error){ alert('Upload failed: '+error.message); return null; } return sb.storage.from('media').getPublicUrl(path).data.publicUrl; }
window.postNew=async function(){ const ta=document.getElementById('np'); const body=(ta.value||'').trim(); if(window._rec){ alert('You are still recording. Tap Stop first, then Post.'); return; } const f=window._npmedia; if(!body && !f) return; if(window._npTools&&window._npTools.poll){ let _n=0; for(let i=0;i<(window._npOpts||2);i++){ const e=document.getElementById('npo'+i); if(e&&(e.value||'').trim()) _n++; } if(_n<2){ alert('A question needs at least two choices. Add them, or turn the question off.'); return; } } if(!state.user||!state.user.id){ alert('You appear to be signed out — please sign in again, then post.'); return; } const btn=document.getElementById('postbtn'); if(btn){ btn.textContent=f?'Uploading…':'Posting…'; btn.disabled=true; } let media_url=null, media_type=null; if(f){ media_url=await uploadMedia(f); if(!media_url){ if(btn){btn.textContent='Post';btn.disabled=false;} return; } media_type=f.type.startsWith('video')?'video':(f.type.startsWith('audio')?'audio':'image'); } const ch=state.ctx.ch||'announcements'; const _ins={author_id:state.user.id, author_name:(state.profile&&state.profile.name)||'Someone', channel:ch, body, media_url, media_type}; const r=await sb.from('posts').insert(_ins).select('id').maybeSingle(); if(r&&r.error){ alert('Could not post: '+r.error.message); if(btn){btn.textContent='Post';btn.disabled=false;} return; } /* a poll, a must-confirm or an audience are rows about this post, so they need its id */ try{ if(r&&r.data&&r.data.id) await savePostExtras(r.data.id); }catch(e){} try{ await notifyMentions(body, {ch:ch, aud:!!(window._npTools&&window._npTools.aud)}); }catch(e){} window._npmedia=null; state.community=null; go('community',{ch}); };
// Keeps the community nav badge in sync with window._communityUnread without a full re-render.
window._updateCommunityBadge=function(){
  const tot=window._communityUnread||0;
  const a=[...document.querySelectorAll('#nav a')].find(x=>/community/.test(x.getAttribute('onclick')||''));
  if(!a) return;
  let b=a.querySelector('.commbadge');
  if(tot>0){ if(!b){ b=document.createElement('span'); b.className='commbadge'; b.style.cssText='background:#DC2626;color:#fff;font-size:10.5px;font-weight:800;min-width:18px;height:18px;border-radius:9px;display:inline-flex;align-items:center;justify-content:center;padding:0 5px;flex-shrink:0'; const l=a.querySelector('span'); if(l&&l.nextSibling)a.insertBefore(b,l.nextSibling); else a.appendChild(b); } b.textContent=tot>99?'99+':tot; } else if(b){ b.remove(); }
};
// Mark this post (and everything after it in its channel) unread, so it comes back with the badge — a way to flag something to return to.
window.markUnreadFrom=async function(pid){
  const p=(state.community&&state.community.posts||[]).find(x=>String(x.id)===String(pid)); if(!p) return;
  const before=new Date(new Date(p.created_at).getTime()-1000).toISOString();
  const r=await sb.from('channel_reads').upsert({user_id:state.user.id,channel:p.channel,last_read_at:before});
  if(r&&r.error) return;
  if(state.community&&Array.isArray(state.community.reads)){ const ex=state.community.reads.find(x=>x.channel===p.channel); if(ex) ex.last_read_at=before; else state.community.reads.push({channel:p.channel,last_read_at:before}); }
  try{ await loadCommunityUnread(); }catch(e){}
  _updateCommunityBadge();
  const t=document.createElement('div'); t.textContent='Marked unread — it\'ll show on Community until you open it again'; t.style.cssText='position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:#1A1A1A;color:#fff;padding:10px 16px;border-radius:10px;font-size:13px;z-index:10050;box-shadow:0 6px 20px rgba(0,0,0,.25)'; document.body.appendChild(t); setTimeout(()=>t.remove(),2600);
};
window.commentNew=async function(pid){ const inp=document.getElementById('rc'+pid); const body=(inp.value||'').trim(); if(!body) return; window._rcBusy=window._rcBusy||{}; if(window._rcBusy[pid]) return; window._rcBusy[pid]=true; const ch=state.ctx.ch||'announcements'; let r; try{ r=await sb.from('comments').insert({post_id:pid, author_id:state.user.id, author_name:(state.profile&&state.profile.name)||'Someone', body}).select('id').maybeSingle(); }catch(e){ r={error:e}; } window._rcBusy[pid]=false; if(r&&r.error){ alert('Could not reply: '+(r.error.message||r.error)); return; } inp.value=''; try{ const _q=window._quoteFor&&window._quoteFor[pid]; if(_q && r.data && r.data.id){ await sb.from('day_items').insert({kind:'quote',title:String(r.data.id),on_date:null,detail:JSON.stringify({author:_q.author,text:_q.text,cid:_q.cid}),created_by:state.user.id}); } if(window._quoteFor) delete window._quoteFor[pid]; }catch(e){} try{ const _pp=((state.community&&state.community.posts)||[]).find(function(x){ return x.id===pid; }); await notifyMentions(body, {ch:(_pp&&_pp.channel)||ch, aud:!!(_pp&&((_cmeta().aud||{})[String(pid)]))}); }catch(e){} state.community=null; await window._comRedraw(); };

async function vFeedback(v){
  const isAdmin = state.profile && state.profile.role==='admin';
  setTitle(isAdmin?"Feedback":"Help us improve", isAdmin?"What your team is telling you":"Tell us how to make this better");
  v.innerHTML=`<div class="muted">Loading…</div>`;
  const { data:fb } = await sb.from('feedback').select('*').order('created_at',{ascending:false});
  const list = fb||[];
  let h='';
  if(!isAdmin) h+=`<div class="card" style="padding:16px;margin-bottom:18px"><div style="font-weight:600;margin-bottom:4px">💡 Suggest an improvement</div><div class="muted" style="font-size:14px;margin-bottom:10px">What would make this easier or better? Anything — a confusing spot, a missing feature, a typo. You're helping build it.</div><textarea id="fb" placeholder="Your idea or feedback…" style="width:100%;min-height:90px;line-height:1.6"></textarea><div class="row" style="margin-top:9px"><button class="btn pri" style="width:auto" onclick="sendFeedback()">Send feedback</button><span class="muted" id="fbmsg" style="font-size:12.5px"></span></div></div>`;
  if(isAdmin){
    h+= list.length ? `<div class="card">`+list.map(f=>`<div style="padding:14px 17px;border-bottom:1px solid var(--line)"><div class="row" style="gap:9px;margin-bottom:7px"><div style="width:30px;height:30px;border-radius:50%;background:#EFE9E2;color:#7a6f63;display:flex;align-items:center;justify-content:center;font-size:12.5px;font-weight:600;flex-shrink:0">${esc((f.author_name||'?').charAt(0).toUpperCase())}</div><div style="flex:1"><span style="font-weight:600;font-size:14px">${esc(f.author_name||'Someone')}</span> <span class="faint" style="font-size:12.5px">· ${timeAgo(f.created_at)}</span></div></div><div class="muted" style="font-size:14px;line-height:1.55;white-space:pre-wrap">${esc(f.body)}</div></div>`).join('')+`</div>` : `<div class="card" style="padding:32px;text-align:center"><div style="font-size:26px;margin-bottom:8px">💡</div><div class="muted">No feedback yet. It'll show up here as your leaders send it.</div></div>`;
  } else if(list.length){
    h+=`<div class="sec">What you've shared</div><div class="card">`+list.map(f=>`<div style="padding:13px 16px;border-bottom:1px solid var(--line)"><div class="muted" style="font-size:14px;line-height:1.55;white-space:pre-wrap">${esc(f.body)}</div><div class="faint" style="font-size:12.5px;margin-top:5px">${timeAgo(f.created_at)}</div></div>`).join('')+`</div>`;
  }
  v.innerHTML=h;
}
window.sendFeedback=async function(){ const ta=document.getElementById('fb'); const body=(ta.value||'').trim(); if(!body) return; if(window._fbBusy) return; window._fbBusy=true; let _r; try{ _r=await sb.from('feedback').insert({author_id:state.user.id, author_name:state.profile.name, body}); }catch(e){ _r={error:e}; } window._fbBusy=false; const m=document.getElementById('fbmsg'); if(_r&&_r.error){ if(m) m.textContent='That did not send — check your connection and try again.'; return; } if(m) m.textContent='Sent — thank you!'; ta.value=''; setTimeout(()=>go('feedback'),800); };

function vDownloads(v){
  setTitle("Downloads","Every workbook and printable, in one place");
  let h=`<input id="dlsearch" placeholder="Search downloads…" oninput="filterDownloads()" style="width:100%;margin-bottom:18px"/>`;
  let any=false;
  state.tracks.forEach(t=>{
    const items=[];
    if(t.workbook_url) items.push({name:t.workbook_name||(t.name+' — Workbook'), url:t.workbook_url, sub:'Full course workbook'});
    trackLessons(t.id).forEach(l=>{ if(l.download_url) items.push({name:l.download_name||l.title, url:l.download_url, sub:'Module '+l.n+' · '+l.title}); });
    if(!items.length) return; any=true;
    const gid='dg_'+t.id;
    h+=`<div class="dlgroup" style="margin-bottom:14px"><div class="dlhdr" onclick="dlToggle('${gid}')" style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:12px 14px;background:var(--brand-soft);border:1px solid var(--brand-line);border-radius:12px"><div style="width:34px;height:34px;border-radius:8px;background:var(--brand);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0"><i class="ti ti-folder"></i></div><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14px">${esc(t.name)}</div><div class="faint" style="font-size:12.5px">${items.length} file${items.length>1?'s':''}</div></div><i class="ti ti-chevron-down dlchev" id="${gid}_c" style="font-size:18px;color:var(--muted);transition:transform .15s"></i></div><div class="dlbody" id="${gid}" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;margin-top:10px">`+items.map(i=>`<a href="${i.url}" target="_blank" class="dlrow" data-name="${esc((i.name+' '+i.sub+' '+t.name).toLowerCase())}" style="display:flex;flex-direction:column;gap:6px;padding:14px;border:1px solid var(--line2);border-radius:12px;text-decoration:none;background:var(--card)"><div style="color:var(--brand);font-size:26px"><i class="ti ti-file-text"></i></div><div style="font-weight:600;font-size:14px;color:var(--ink);line-height:1.3">${esc(i.name)}</div><div class="faint" style="font-size:12.5px;flex:1">${esc(i.sub)}</div><div style="color:var(--brand);font-size:12.5px;font-weight:600">Download ↓</div></a>`).join('')+`</div></div>`;
  });
  if(!any) h+=`<div class="card" style="padding:32px;text-align:center"><div class="muted">No downloads yet.</div></div>`;
  v.innerHTML=h;
}
window.dlToggle=function(gid){ const b=document.getElementById(gid); const c=document.getElementById(gid+'_c'); if(!b)return; const open=b.style.display!=='none'; b.style.display=open?'none':'grid'; if(c)c.style.transform=open?'rotate(-90deg)':''; };
window.uiToggle=function(gid){ const b=document.getElementById(gid); const c=document.getElementById(gid+'_c'); if(!b)return; const open=b.style.display!=='none'; b.style.display=open?'none':''; if(c)c.style.transform=open?'rotate(-90deg)':''; };
window.trkVisChange=function(tid){ const sel=document.getElementById('vis_'+tid); const box=document.getElementById('vp_'+tid); if(box) box.style.display=(sel&&sel.value==='people')?'block':'none'; };
window.saveTrackVis=async function(tid){ window.clearDirty&&window.clearDirty(); const sel=document.getElementById('vis_'+tid); const vis=sel?sel.value:'all'; const msg=document.getElementById('vm_'+tid); if(msg)msg.textContent='Saving…'; await sb.from('day_items').delete().eq('kind','trackassign').eq('title',tid); if(vis==='people'){ const names=[...document.querySelectorAll('.vpp_'+tid+':checked')].map(c=>c.value); if(names.length){ const e=await sb.from('day_items').insert({kind:'trackassign',title:tid,on_date:null,detail:JSON.stringify({track_id:tid,names}),created_by:state.user.id}); if(e&&e.error){ if(msg)msg.textContent=e.error.message; return; } } } else { const e=await sb.from('tracks').update({audience:vis}).eq('id',tid); if(e&&e.error){ if(msg)msg.textContent=e.error.message; return; } } await loadAll(); go('build'); };
window.filterDownloads=function(){ const q=(document.getElementById('dlsearch').value||'').toLowerCase().trim(); document.querySelectorAll('.dlgroup').forEach(g=>{ let vis=false; g.querySelectorAll('.dlrow').forEach(r=>{ const m=!q||r.getAttribute('data-name').includes(q); r.style.display=m?'flex':'none'; if(m)vis=true; }); g.style.display=vis?'':'none'; const body=g.querySelector('.dlbody'); const c=g.querySelector('.dlchev'); if(q&&vis&&body){ body.style.display='grid'; if(c)c.style.transform=''; } }); };

/* ---------- resources (print-ready sheets + files) ---------- */
function sheetDoc(title, inner){
  const name=(state.settings&&state.settings.academy_name)||'Academy';
  const brand=(state.settings&&state.settings.brand_color)||'#4A9CAD';
  return `<!doctype html><html><head><meta charset=utf-8><title>${title}</title><style>
  @page{size:letter;margin:.5in} *{box-sizing:border-box;font-family:Helvetica,Arial,sans-serif}
  body{margin:0;color:#111} .hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${brand};padding-bottom:8px;margin-bottom:14px}
  .hd .nm{font-size:20px;font-weight:800;letter-spacing:.5px} .hd .ti{font-size:13px;color:#555;text-transform:uppercase;letter-spacing:1px}
  .meta{display:flex;gap:28px;font-size:13px;margin-bottom:14px} table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #bbb;padding:7px 8px;text-align:left} th{background:#EAF4F6;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
  td.fill{height:30px} .note{font-size:11px;color:#666;margin-top:10px} .pbar{position:fixed;top:10px;right:10px}
  .pbar button{padding:8px 16px;font-size:13px;border:1px solid ${brand};background:${brand};color:#fff;border-radius:6px;cursor:pointer}
  @media print{.pbar{display:none}}
  </style></head><body><div class=pbar><button onclick="window.print()">Print this sheet</button></div>
  <div class=hd><div class=nm>${name}</div><div class=ti>${title}</div></div>${inner}</body></html>`;
}
function checklistInner(items){ const li=items.map(t=>`<tr><td style="width:34px;text-align:center;font-size:15.5px">&#9744;</td><td>${t}</td><td style="width:120px"></td></tr>`).join(''); return `<div class=meta><div><b>Date:</b> ____________</div><div><b>Completed by:</b> ____________</div></div><table><thead><tr><th></th><th>Task</th><th>Initials</th></tr></thead><tbody>${li}</tbody></table>`; }
function sectionedChecklistInner(sections){ return sections.map(sec=>{ const rows=(sec.items&&sec.items.length? sec.items.map(t=>`<tr><td style="width:30px;text-align:center;font-size:15.5px">&#9744;</td><td>${t}</td><td style="width:80px"></td></tr>`).join('') : Array(6).fill('<tr><td style="width:30px;text-align:center;font-size:15.5px">&#9744;</td><td class=fill></td><td style="width:80px"></td></tr>').join('')); return `<div style="margin-top:15px;break-inside:avoid"><div style="font-weight:600;letter-spacing:-.012em;font-size:15.5px;text-transform:none;letter-spacing:.6px">${sec.title}</div><div style="font-size:12.5px;color:#555;margin:2px 0 6px">Assigned to: ______________________</div><table><thead><tr><th></th><th>Task</th><th>Init</th></tr></thead><tbody>${rows}</tbody></table></div>`; }).join(''); }
const SIDEWALK_CLOSE=[
 {title:'Coffee Closing',items:[]},
 {title:'After Close',items:['Line (use checklist)','Griddle (use checklist)','Clean cutting boards','Roll mats and mop, replace when dry (clean FOH drain)','Wrap pastries','On black cart: tea urns, GF bagels, pastries, avocados, butters','Take back and dump Sani buckets','Dining room: sweep, mop, clean tables and chairs','Write down &amp; bag day-olds (5 to a bag), put in system','Take back water station','Outside: wipe down tables and chairs, bring in','Put trash cans back']},
 {title:'Preclose',items:['Take out all trashes throughout the store','Restock (use lists)','Clean bathrooms (use list)','Wipe down all the screens','Clean off kids chairs','Wipe down: cooler, front door, all glass, retail area, front counter','Clean door between BOH and FOH','Wipe down all sinks','Wipe down pastry case','Build bagel boxes (up to 4)']},
 {title:'BOH / Bake Close',items:['Clean and wipe down mixer','Clean boiler — leave bowl and measuring cup','Clean trays / bagel boards — put away','Clean oven handles and large bagel spatula','Clean all carts','Place out morning bagel baskets / pan(s)','Wipe, clean, and sanitize prep station / wall','Sweep and mop BOH, clean drains','Put away drying-rack items / dishes','Pull ingredients (weekdays)','Plug in fans and speaker','Dump and rinse water drip bucket','BOH — pull ice forward / breakdown','Take down GF area (weekends) + table conditioner (Sunday only)']},
 {title:'Manager Duties',items:['Temp check at 10–11 am','Make prep list','Pull and bake list','Turn off open sign','Count cash drawers','Leave cash drawers open','Check 3PO — edit pastries if needed','Check that freezer door is fully shut','Make sure toasters are off','Final walk-through','Temp checks','Input waste','FIFO check','Set alarm','Turn off water spray','Leave oven ON at 390°']}
];
function tempLogInner(){ const units=['BOH Fridge','BOH Freezer','Cooler (Dining)','Line Fridge Top','Line Fridge Bottom','Milk Fridge','Cold Brew']; const ranges=['30–35&deg;','0–5&deg;','30–35&deg;','33–37&deg;','33–37&deg;','33–37&deg;','39&deg;']; const head=`<tr><th>Date</th><th>Time</th>${units.map(u=>`<th>${u}</th>`).join('')}<th>TM Init</th></tr>`; const refRow=`<tr style="background:#F3F9FA"><td style="font-weight:700">Target</td><td>range</td>${ranges.map(r=>`<td style="text-align:center;font-weight:600">${r}</td>`).join('')}<td></td></tr>`; const blank=`<tr><td class=fill></td><td></td>${units.map(()=>'<td class=fill></td>').join('')}<td></td></tr>`; return `<div class=meta><div><b>Week of:</b> ____________</div><div><b>Check at:</b> AM &middot; Mid &middot; Close, daily</div></div><table><thead>${head}</thead><tbody>${refRow}${blank.repeat(18)}</tbody></table><p class=note>Temps must be checked at AM, mid, and close every day. Target ranges are in the Target row. If a reading is out of range, correct it and tell a lead. TM = team-member initials.</p>`; }
const BUILTIN_SHEETS=[
 {id:'templog',title:'Temp Check Sheet',cat:'Food Safety',desc:'Daily AM / mid / close fridge & freezer temps, with target ranges.',inner:tempLogInner},
 {id:'opening',title:'Opening Checklist',cat:'Operations',desc:'Open-the-restaurant steps with initials.',inner:()=>checklistInner(['Unlock &amp; disarm alarm','Lights &amp; music on','Turn on espresso machine &amp; grinders','Check &amp; log cooler / freezer temps','Pull, date &amp; stock bagels','Brew first batch of coffee','Stock register, count drawer','Make fresh sanitizer buckets','Restrooms stocked &amp; clean','Flip the Open sign'])},
 {id:'closing',title:'Closing Checklist',cat:'Operations',desc:'Full close by station — Coffee, After Close, Preclose, BOH/Bake, Manager.',inner:()=>sectionedChecklistInner(SIDEWALK_CLOSE)},
 {id:'cleaning',title:'Cleaning &amp; Sanitation Log',cat:'Food Safety',desc:'Who cleaned what, and when.',inner:()=>checklistInner(['Espresso group heads','Steam wands','Grinder hoppers &amp; burrs','Prep surfaces sanitized','Cooler handles &amp; gaskets','Sink &amp; drains','Floors (front &amp; back)','Restroom deep clean','Trash bins washed','Bagel boards &amp; tools'])},
 {id:'recipe',title:'Recipe Card (blank)',cat:'Recipes',desc:'Standardize a drink or food item.',inner:()=>`<div class=meta><div><b>Item:</b> ________________</div><div><b>Yield:</b> __________</div></div><table><thead><tr><th style="width:50%">Ingredient</th><th>Amount</th><th>Notes</th></tr></thead><tbody>${'<tr><td class=fill></td><td></td><td></td></tr>'.repeat(8)}</tbody></table><p class=note style="margin-top:14px"><b>Method / steps:</b></p><div style="border:1px solid #bbb;height:150px"></div>`}
];
function printSheet(id){ const s=BUILTIN_SHEETS.find(x=>x.id===id); if(!s)return; const w=window.open('','_blank'); if(!w)return; w.document.write(sheetDoc(s.title.replace(/&amp;/g,'&'),s.inner())); w.document.close(); setTimeout(()=>{try{w.focus();w.print();}catch(e){}},400); }
function val(id){ const e=document.getElementById(id); return e?(e.value||'').trim():''; }
async function vResources(v){
  const isAdmin=state.profile&&state.profile.role==='admin';
  setTitle('Resources', isAdmin?'Grab-and-print sheets your team can run without you':'Grab a sheet and print it at the restaurant');
  v.innerHTML='<div class="muted">Loading…</div>';
  let res=[]; try{ const {data}=await sb.from('resources').select('*').order('position'); res=data||[]; }catch(e){}
  const q=(state.ctx.rq||'').toLowerCase(); const match=t=>!q||(typeof fuzzyHas==='function'?fuzzyHas((t||'').toLowerCase(),q):(t||'').toLowerCase().includes(q));
  let h=academySibs('resources')+`<input id="rsearch" placeholder="Search resources…" value="${esc(state.ctx.rq||'')}" oninput="state.ctx.rq=this.value;clearTimeout(window._rs);window._rs=setTimeout(()=>vResources(document.getElementById('view')),200)" style="width:100%;padding:11px 13px;border:1px solid var(--line2);border-radius:8px;font-size:14px;margin-bottom:18px;background:var(--card);color:var(--ink);font-family:inherit"/>`;
  const sheets=BUILTIN_SHEETS.filter(s=>match(s.title)||match(s.cat)||match(s.desc));
  if(sheets.length){ h+=`<div class="sec">Print-ready sheets</div><div class="grid">`+sheets.map(s=>`<div class="card" style="padding:15px"><div style="font-size:26px;margin-bottom:8px;color:var(--brand)"><i class="ti ti-printer"></i></div><div style="font-weight:600;margin-bottom:3px">${s.title}</div><div class="faint" style="font-size:12.5px;margin-bottom:11px">${s.desc}</div><button class="btn pri" style="width:auto" onclick="printSheet('${s.id}')">Print</button></div>`).join('')+`</div>`; }
  const fr=res.filter(r=>match(r.title)||match(r.category));
  if(fr.length){ [...new Set(fr.map(r=>r.category||'Other'))].forEach(c=>{ h+=`<div class="sec">${esc(c)}</div><div class="card">`+fr.filter(r=>(r.category||'Other')===c).map(r=>`<div class="lesson-row"><div style="font-size:18px">${r.kind==='pdf'?'📄':'🔗'}</div><div style="flex:1;min-width:0"><div style="font-weight:500">${esc(r.title)}</div></div><a class="btn" style="width:auto" href="${esc(r.url)}" target="_blank" rel="noopener">Open</a>${isAdmin?`<button class="btn" style="width:auto" onclick="delResource(${r.id})">✕</button>`:''}</div>`).join('')+`</div>`; }); }
  if(isAdmin){ h+=`<div class="sec">Add a file or link</div><div class="card" style="padding:16px"><div class="row" style="gap:8px;flex-wrap:wrap"><input id="rt" placeholder="Title" style="flex:1;min-width:150px"/><input id="rcat" placeholder="Category (e.g. Recipes)" style="flex:1;min-width:150px"/></div><div class="row" style="gap:8px;margin-top:8px"><input id="rurl" placeholder="Paste a link (Google Drive, PDF, etc.)" style="flex:1"/><button class="btn pri" style="width:auto" onclick="addResource()">Add</button></div><div class="faint" style="font-size:12.5px;margin-top:8px">Tip: in Google Drive, share the file as "anyone with the link," then paste it here.</div></div>`; }
  v.innerHTML=h;
}
window.printSheet=printSheet;
window.addResource=async function(){ const t=val('rt'),c=val('rcat'),u=val('rurl'); if(!t||!u)return; const kind=/\.pdf($|\?)/i.test(u)?'pdf':'link'; await sb.from('resources').insert({title:t,category:c||'Other',url:u,kind}); vResources(document.getElementById('view')); };
window.delResource=async function(id){ await sb.from('resources').delete().eq('id',id); vResources(document.getElementById('view')); };

/* ---------- Ask (answers from your own training) ---------- */
function stripHtml(html){ const d=document.createElement('div'); d.innerHTML=html||''; return (d.textContent||'').replace(/\s+/g,' ').trim(); }
function allLessons(){ const out=[]; let _ok=null; try{ if(typeof visibleTracks==='function') _ok=new Set(visibleTracks().map(function(t){ return String(t.id); })); }catch(e){} Object.keys(state.lessons).filter(function(tid){ return !_ok || _ok.has(String(tid)); }).forEach(tid=>(state.lessons[tid]||[]).forEach(l=>out.push(l))); return out; }
function askSearch(q){ const terms=q.toLowerCase().split(/\W+/).filter(w=>w.length>2); if(!terms.length)return[]; return allLessons().map(l=>{ const text=(l.title+' '+(l.subtitle||'')+' '+stripHtml(l.body)); const low=text.toLowerCase(); let sc=0; terms.forEach(t=>{ sc+=(low.split(t).length-1)+(l.title.toLowerCase().includes(t)?6:0); }); return {l,sc,text}; }).filter(x=>x.sc>0).sort((a,b)=>b.sc-a.sc).slice(0,4); }
function snippet(text,q){ const terms=q.toLowerCase().split(/\W+/).filter(w=>w.length>2); let idx=-1; for(const t of terms){ idx=text.toLowerCase().indexOf(t); if(idx>=0)break; } if(idx<0)idx=0; const start=Math.max(0,idx-70); return (start>0?'…':'')+text.slice(start,start+210).trim()+'…'; }
function vAsk(v){
  const isAdmin=state.profile&&state.profile.role==='admin';
  setTitle('Find an answer','Search your own training');
  let h=`<div class="card" style="padding:16px;margin-bottom:18px"><div class="row" style="gap:8px"><input id="askq" placeholder="How do we open the espresso machine?" value="${esc(state.ctx.q||'')}" onkeydown="if(event.key==='Enter')doAsk()" style="flex:1"/><button class="btn pri" style="width:auto" onclick="doAsk()">Ask</button></div><div class="faint" style="font-size:12.5px;margin-top:8px">Searches every lesson in your academy. Answers come straight from your training — never made up.</div></div><div id="askres"></div>`;
  if(isAdmin) h+=`<div class="card" style="padding:15px 17px;border-left:3px solid var(--brand)"><div class="row" style="align-items:center;gap:10px"><i class="ti ti-tools" style="font-size:18px;color:var(--brand)"></i><div style="flex:1"><div style="font-weight:600;font-size:14px">Turning notes into a lesson?</div><div class="faint" style="font-size:12.5px">That lives in Build now — paste your steps and it saves a real lesson with photos and video.</div></div><button class="btn" style="width:auto" onclick="go('build')">Go to Build</button></div></div>`;
  v.innerHTML=h; if(state.ctx.q) doAsk();
}
async function aiCall(body){ try{ const HV='Write in plain, simple language a busy restaurant team reads fast. Use "restaurant" (never "shop" or "store") and "team" (not "staff"). No corporate jargon, buzzwords, or invented compound words. Be concrete and direct.'; body=Object.assign({voice:HV}, body||{}); if(typeof body.notes==='string' && body.notes.trim()) body.notes='[Write this in plain restaurant language — no jargon, say "restaurant" not "shop":]\n\n'+body.notes; const r=await sb.functions.invoke('ai',{body}); if(r.error) return null; const t=r.data&&r.data.text; if(!t||/^AI error/i.test(t)) return null; return t; }catch(e){ return null; } }
window.doAsk=async function(){ const q=val('askq'); state.ctx.q=q; const box=document.getElementById('askres'); if(!box)return; if(!q){box.innerHTML='';return;} const r=askSearch(q); if(!r.length){ box.innerHTML=`<div class="card" style="padding:18px"><b>No answer found yet.</b><div class="muted" style="font-size:14px;margin-top:6px">Nothing in the training covers that yet. Try different words, ask a leader, or post it in <b onclick="go('community')" style="color:var(--brand);cursor:pointer">Community</b>. If it's something the team needs, add it as a lesson.</div></div>`; return; } const sources=`<div class="sec">From your training</div>`+r.map(x=>{ const t=state.tracks.find(tt=>tt.id===x.l.track_id); return `<div class="card" style="padding:15px;margin-bottom:10px;cursor:pointer" onclick="go('lesson',{tid:'${x.l.track_id}',lid:'${x.l.id}'})"><div class="faint" style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;letter-spacing:.5px;margin-bottom:4px">${esc(t?t.name:'')}</div><div style="font-weight:600;margin-bottom:5px">${esc(x.l.title)}</div><div class="muted" style="font-size:14px;line-height:1.6">${esc(snippet(x.text,q))}</div><div style="color:var(--brand);font-size:14px;font-weight:500;margin-top:8px">Open lesson →</div></div>`; }).join(''); box.innerHTML=`<div class="card" id="aicard" style="padding:16px;margin-bottom:14px;background:var(--brand-soft);border-color:var(--brand-line)"><div class="faint" style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;letter-spacing:.5px;margin-bottom:6px">Answer</div><div id="aitext" style="font-size:14px;line-height:1.6;white-space:pre-wrap">Thinking…</div></div>`+sources; const ctx=r.map(x=>x.l.title+': '+x.text.slice(0,1200)).join(' || ').slice(0,6000); const ans=await aiCall({mode:'ask',question:q,context:ctx}); const at=document.getElementById('aitext'); if(at){ if(ans){ at.textContent=ans; } else { const c=document.getElementById('aicard'); if(c) c.remove(); } } };
window.draftLesson=async function(){ const raw=val('proc'); const title=val('proctitle')||'Untitled lesson'; const out=document.getElementById('draftout'); if(!out)return; if(!raw){out.innerHTML='';return;} out.innerHTML='<div class="muted" style="font-size:14px;margin-top:10px">Writing the lesson…</div>'; const _ai=await aiCall({mode:'lesson',title:title,notes:raw}); if(_ai){ window._draft=title+String.fromCharCode(10,10)+_ai; out.innerHTML=`<div class="card" style="padding:15px;margin-top:12px;background:var(--brand-soft);border-color:var(--brand-line)"><div class="faint" style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;letter-spacing:.5px;margin-bottom:8px">Draft lesson — copy into a track</div><div style="font-weight:700;margin-bottom:8px">${esc(title)}</div><div style="font-size:14px;line-height:1.7;white-space:pre-wrap;color:#333">${esc(_ai)}</div><button class="btn" style="width:auto;margin-top:12px" onclick="navigator.clipboard&&navigator.clipboard.writeText(window._draft);this.textContent='Copied ✓'">Copy draft</button></div>`; return; } const steps=raw.split(/\n+/).map(s=>s.replace(/^\s*[-*\d.)]+\s*/,'').trim()).filter(Boolean); const check=steps.length?`What's the first thing you do, and why does it matter to the guest?`:'What is the most important step here, and why?'; window._draft=`${title}\n\nWhy it matters: (add one line on why this matters to the guest or the team)\n\nSteps:\n${steps.map((s,i)=>(i+1)+'. '+s).join('\n')}\n\nKnowledge check: ${check}`; out.innerHTML=`<div class="card" style="padding:15px;margin-top:12px;background:var(--brand-soft);border-color:var(--brand-line)"><div class="faint" style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;letter-spacing:.5px;margin-bottom:8px">Draft — copy into a lesson</div><div style="font-weight:700;margin-bottom:6px">${esc(title)}</div><div style="font-size:14px;color:#444;margin-bottom:10px"><i>Why it matters: add one line on why this matters to the guest or the team.</i></div><div style="font-weight:600;font-size:14px;margin-bottom:4px">Steps</div><ol style="margin:0 0 10px 18px;font-size:14px;line-height:1.7">${steps.map(s=>'<li>'+esc(s)+'</li>').join('')}</ol><div style="font-weight:600;font-size:14px">Knowledge check</div><div style="font-size:14px;color:#444">${esc(check)}</div><button class="btn" style="width:auto;margin-top:12px" onclick="navigator.clipboard&&navigator.clipboard.writeText(window._draft);this.textContent='Copied ✓'">Copy draft</button></div>`; };

/* ---------- Build (custom tracks) ---------- */
async function vBuild(v){
  if(!canSee(state.page)){ go('home'); return; }
  setTitle('Create training','Your own courses, lessons and glossary');
  v.innerHTML='<div class="muted">Loading…</div>';
  await loadArchived(); const { data:_pf } = await sb.from('profiles').select('*'); window._team=(_pf||[]).filter(p=>p.role!=='admin' && !isArchived(p.name));
  const PROP=new Set(['fol','positioncert','decisiontoolkit']);
  const _sopTracks=state.tracks.filter(t=>!PROP.has(t.id));
  const _sopOpts=_sopTracks.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')+`<option value="__new__">＋ New track…</option>`;
  let h=academySibs('build')+`<div class="card" style="padding:0;margin-bottom:20px;overflow:hidden;border-color:var(--brand-line)"><div style="padding:13px 18px;background:var(--brand-soft);display:flex;align-items:center;gap:9px"><i class="ti ti-wand" style="color:var(--brand);font-size:18px"></i><div><div style="font-weight:800;font-size:15.5px;color:var(--brand)">SOP Builder</div><div class="faint" style="font-size:12.5px">Rough notes in &rarr; finished lesson out</div></div></div><div style="padding:16px 18px"><div class="faint" style="font-size:14px;margin-bottom:11px;line-height:1.55">Dump everything you know about how it&rsquo;s done &mdash; messy is fine. Add a title, hit <b>Build it</b>, and you&rsquo;ll get a clean, formatted SOP you can tweak, add photos or video to, and save straight into a track.</div><div class="row" style="gap:8px;flex-wrap:wrap;margin-bottom:8px"><select id="sopTrack" onchange="sopTrackChange()" style="flex:1;min-width:150px">${_sopOpts}</select></div><div id="sopNewWrap" style="display:none;margin-bottom:8px"><input id="sopNewName" placeholder="New track name (e.g. Bar Station)" style="width:100%"/></div><input id="sopTitle" placeholder="Lesson title (e.g. Opening the espresso machine)" style="width:100%;margin-bottom:8px"/><textarea id="sopNotes" placeholder="Your notes — one thought per line is perfect. e.g.&#10;turn on the machine, let it heat 15 min&#10;flush the group head&#10;dial in the shot, 18g in, 36g out" style="width:100%;min-height:120px;line-height:1.6"></textarea><button class="btn pri" style="width:100%;margin-top:9px;padding:11px" onclick="sopBuild()"><i class="ti ti-wand"></i> Build it</button><div id="sopStage"></div></div></div>`;
  h+=`<div class="card" style="padding:16px;margin-bottom:20px"><div style="font-weight:600;margin-bottom:10px">New track</div><div class="row" style="gap:8px;flex-wrap:wrap"><input id="ntname" placeholder="Track name (e.g. Barista Basics)" style="flex:2;min-width:180px"/><input id="ntcert" placeholder="Certification name" style="flex:1;min-width:140px"/><input id="nticon" placeholder="📋" maxlength="2" style="width:54px;text-align:center"/></div><div class="row" style="margin-top:8px;gap:8px"><select id="ntaud" style=""><option value="all">Everyone on the team</option><option value="admin">Leaders only</option></select><button class="btn pri" style="width:auto" onclick="createTrack()">Create track</button></div><div class="faint" style="font-size:12.5px;margin-top:8px">After creating, open the track below to add lessons and choose who sees it — everyone, leaders only, or specific people.</div></div>`;
  h+=`<div class="sec">Your tracks — edit &amp; add lessons</div><div class="faint" style="font-size:12.5px;margin:-6px 0 10px">Each track lists its lessons — tap <b>Edit</b> to change any wording, step, or temperature (or add photos/video), or add a new lesson at the bottom.</div>`;
  state.tracks.filter(t=>!PROP.has(t.id)).forEach(t=>{ const ls=trackLessons(t.id); const _ic=t.icon?(String(t.icon).indexOf('ti-')===0?`<i class="ti ${t.icon}"></i>`:t.icon):'📘'; const gid='tk_'+t.id;
    const asgNames=(state.trackAssign&&state.trackAssign[t.id])||[]; const curVis=asgNames.length?'people':(t.audience==='admin'?'admin':'all'); const visLbl=curVis==='people'?('Only '+asgNames.length+' '+(asgNames.length===1?'person':'people')):(curVis==='admin'?'Leaders only':'Everyone');
    const roster=Object.keys(window._posMap||{}).filter(n=>n&&(typeof isArchived!=='function'||!isArchived(n))).sort((a,b)=>a.localeCompare(b));
    const lessonList = ls.length ? `<div style="border-top:1px solid var(--line);padding-top:2px">`+ls.map(l=>`<div class="row" style="padding:7px 0;align-items:center;gap:8px;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0;font-size:14px">${esc(l.title)}</div><button class="btn" style="width:auto;padding:4px 11px" onclick="editLesson('${t.id}','${l.id}')"><i class="ti ti-edit"></i> Edit</button></div>`).join('')+`</div>` : `<div class="faint" style="font-size:12.5px;padding:4px 0">No lessons yet — add one below, or build one in the SOP Builder above.</div>`;
    const addForm = `<div style="margin-top:12px"><div class="faint" style="font-size:15.5px;font-weight:600;text-transform:none;letter-spacing:-.012em;margin-bottom:6px">Add a lesson</div><input id="ll_${t.id}" placeholder="New lesson title" style="width:100%;margin-bottom:6px"/><textarea id="lb_${t.id}" placeholder="Lesson content — write or paste it here" style="width:100%;min-height:70px;line-height:1.6"></textarea><div class="row" style="margin-top:6px"><button class="btn" style="width:auto;margin-left:auto" onclick="addLessonTo('${t.id}')">+ Add lesson</button></div></div>`;
    const visBox = `<div data-savebar="saveTrackVis|Who sees this track" data-savearg="${t.id}" style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px"><div class="faint" style="font-size:15.5px;font-weight:600;text-transform:none;letter-spacing:-.012em;margin-bottom:6px">Who sees this track</div><select id="vis_${t.id}" onchange="trkVisChange('${t.id}')" style="width:100%"><option value="all"${curVis==='all'?' selected':''}>Everyone on the team</option><option value="admin"${curVis==='admin'?' selected':''}>Leaders only</option><option value="people"${curVis==='people'?' selected':''}>Only specific people</option></select><div id="vp_${t.id}" style="display:${curVis==='people'?'block':'none'};margin-top:8px;max-height:210px;overflow:auto">`+(roster.length?roster.map(n=>`<label style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:14px;cursor:pointer"><input type="checkbox" class="vpp_${t.id}" value="${esc(n)}"${asgNames.indexOf(n)>=0?' checked':''}/> ${esc(n)}</label>`).join(''):`<div class="faint" style="font-size:12.5px">Add people in New Hires or Team first.</div>`)+`</div><div class="row" style="margin-top:8px"><button class="btn" style="width:auto" onclick="saveTrackVis('${t.id}')">Save who sees it</button><span class="faint" id="vm_${t.id}" style="font-size:12.5px;margin-left:8px"></span></div></div>`;
    h+=`<div class="card" style="padding:0;margin-bottom:12px;overflow:hidden;box-shadow:0 6px 16px rgba(23,37,42,.07)"><div onclick="uiToggle('${gid}')" style="display:flex;align-items:center;gap:12px;cursor:pointer;padding:13px 15px;background:var(--brand-soft);border-bottom:1px solid var(--brand-line)"><div style="width:38px;height:38px;border-radius:12px;background:var(--brand);color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0;box-shadow:0 4px 10px rgba(46,125,138,.3)">${_ic}</div><div style="flex:1;min-width:0"><div style="font-weight:700;font-size:14px;color:var(--ink)">${esc(t.name)}</div><div style="font-size:12.5px;color:var(--brand);font-weight:600">${ls.length} lesson${ls.length===1?'':'s'} · ${visLbl}</div></div><i class="ti ti-chevron-down" id="${gid}_c" style="font-size:18px;color:var(--brand)"></i></div><div id="${gid}" style="display:none;padding:14px 16px">${lessonList}${addForm}${visBox}</div></div>`;
  });
  h+=`<div class="sec">Glossary — auto-links words inside lessons</div><div class="card" style="padding:14px"><div class="faint" style="font-size:12.5px;margin-bottom:8px">Define a word once (e.g. "sanitizing"). Anywhere it appears in a lesson it becomes a clickable link to the meaning — the cross-links Pathway never had.</div><div class="row" style="gap:8px;flex-wrap:wrap"><input id="gterm" placeholder="Term" style="width:150px"/><input id="gdef" placeholder="What it means" style="flex:1;min-width:200px"/><button class="btn" style="width:auto" onclick="aiDefine()" title="Let AI draft the definition from your training">✨</button><button class="btn pri" style="width:auto" onclick="addTerm()">Add</button></div><div class="row" style="margin-top:10px"><button class="btn" style="width:auto" onclick="suggestTerms()">✨ Suggest terms from my lessons</button></div><div id="gsug"></div>`;
  if((state.glossary||[]).length) h+=`<div style="margin-top:10px">`+state.glossary.map(g=>`<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><div style="flex:1;font-size:14px"><b>${esc(g.term)}</b> <span class="faint">— ${esc(g.definition||'')}</span></div><button class="btn" style="width:auto;padding:4px 9px" onclick="delTerm(${g.id})">✕</button></div>`).join('')+`</div>`;
  h+=`</div>`;
  v.innerHTML=h;
}
window.createTrack=async function(){ const name=val('ntname'); if(!name)return; const cert=val('ntcert')||name; const icon=val('nticon')||'📘'; const aud=document.getElementById('ntaud').value; const id='c'+Date.now(); const e=await sb.from('tracks').insert({id,name,cert,icon,position:90,audience:aud}); if(e.error){alert(e.error.message);return;} await loadAll(); go('build'); };
window.addLessonTo=async function(tid){ const title=val('ll_'+tid); if(!title)return; const ta=document.getElementById('lb_'+tid); const body=(ta?ta.value:'').trim(); const ls=trackLessons(tid); const n=ls.length+1; const html=body.startsWith('<')?body:('<p>'+esc(body).replace(/\n{2,}/g,'</p><p>').replace(/\n/g,'<br>')+'</p>'); const e=await sb.from('lessons').insert({id:tid+'-'+n+'-'+Date.now(),track_id:tid,n,title,subtitle:'',body:html,position:n}); if(e.error){alert(e.error.message);return;} await loadAll(); go('build'); };
window.editLesson=function(tid,lid){ const l=(state.lessons[tid]||[]).find(x=>x.id===lid); if(!l)return; let ov=document.getElementById('leOv'); if(ov)ov.remove(); ov=document.createElement('div'); ov.id='leOv'; ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:flex-start;justify-content:center;padding:24px;overflow:auto'; const card=document.createElement('div'); card.style.cssText='background:var(--card);color:var(--ink);border-radius:14px;padding:22px;max-width:660px;width:100%;box-shadow:0 14px 48px rgba(0,0,0,.34);margin:auto'; card.innerHTML=`<div style="font-weight:800;font-size:18px;margin-bottom:12px">Edit lesson</div><input id="leTitle" value="${esc(l.title||'')}" style="width:100%;margin-bottom:10px"/><div class="faint" style="font-size:12.5px;margin-bottom:6px">Tap the text to change any word, step, or temperature. Use the button to drop a photo/video in at your cursor.</div><div style="padding:7px 11px;background:var(--bg);border:1px solid var(--line);border-bottom:none;border-radius:8px 9px 0 0"><button class="btn" style="width:auto;padding:5px 11px" onclick="leAddMedia()"><i class="ti ti-camera"></i> Add photo / video</button></div><div id="leBody" contenteditable="true" class="richwrap" style="border:1px solid var(--line2);border-radius:0 0 9px 9px;padding:16px 18px;min-height:220px;outline:none;line-height:1.6;background:var(--card)">${l.body||''}</div><input type="file" id="leFile" accept="image/*,video/*" style="display:none" onchange="leMediaPick(this)"/><div style="margin-top:12px;border:1px solid var(--brand-line);background:var(--brand-soft);border-radius:12px;padding:11px 12px"><div style="font-size:15.5px;font-weight:600;letter-spacing:-.012em;text-transform:none;color:var(--ink);margin-bottom:7px">Edit with AI</div><div class="row" style="gap:8px"><input id="leEdit" placeholder="e.g. add a step about wiping the wand, or a note about allergens" onkeydown="if(event.key==='Enter'){leAIEdit('${tid}');event.preventDefault();}" style="flex:1"/><button class="btn pri" style="width:auto" id="leEditBtn" onclick="leAIEdit('${tid}')">Apply</button></div><div id="leEditMsg" class="faint" style="font-size:12.5px;margin-top:6px">Say what to add or change — it updates the lesson, then you review and Save.</div></div><div class="row" style="gap:8px;margin-top:14px"><button class="btn pri" style="width:auto" onclick="saveLessonEdit('${tid}','${lid}')"><i class="ti ti-device-floppy"></i> Save changes</button><button class="btn" style="width:auto" onclick="var o=document.getElementById('leOv');if(o)o.remove()">Cancel</button></div>`; ov.appendChild(card); ov.onclick=e=>{ if(e.target===ov) ov.remove(); }; document.body.appendChild(ov); };
window.leAddMedia=function(){ try{ const sel=window.getSelection(); const ed=document.getElementById('leBody'); if(sel&&sel.rangeCount&&ed){ const r=sel.getRangeAt(0); if(ed.contains(r.commonAncestorContainer)) window._leRange=r.cloneRange(); } }catch(e){} const f=document.getElementById('leFile'); if(f)f.click(); };
window.leMediaPick=async function(el){ if(!el.files||!el.files[0])return; const f=el.files[0]; const isVid=(f.type||'').indexOf('video')===0; const ed=document.getElementById('leBody'); if(!ed)return; const url=await uploadMedia(f); el.value=''; if(!url){ alert('That upload didn\'t go through — try again.'); return; } const fig=document.createElement('figure'); fig.style.cssText='margin:14px 0'; fig.innerHTML= isVid?`<video src="${url}" controls playsinline style="width:100%;border-radius:12px;background:#000"></video>`:`<img src="${url}" style="width:100%;border-radius:12px"/>`; const r=window._leRange; if(r&&ed.contains(r.commonAncestorContainer)){ try{ r.collapse(false); r.insertNode(fig); }catch(e){ ed.appendChild(fig); } } else { ed.appendChild(fig); } window._leRange=null; };
window.saveLessonEdit=async function(tid,lid){ const title=((document.getElementById('leTitle')||{}).value||'').trim(); const ed=document.getElementById('leBody'); const body=ed?ed.innerHTML.trim():''; if(!title){ alert('Give it a title.'); return; } const e=await sb.from('lessons').update({title,body}).eq('id',lid); if(e&&e.error){ alert(e.error.message); return; } const o=document.getElementById('leOv'); if(o)o.remove(); await loadAll(); go('build'); };
// SOP chat-edit: type a plain-language change, AI rewrites the lesson body with it woven in; owner reviews + Saves.
window.leAIEdit=async function(tid){ const inp=document.getElementById('leEdit'); const ed=document.getElementById('leBody'); const st=document.getElementById('leEditMsg'); const btn=document.getElementById('leEditBtn'); if(!inp||!ed) return; const instr=(inp.value||'').trim(); if(!instr){ inp.focus(); return; }
  if(btn){ btn._h=btn.innerHTML; btn.innerHTML='Applying…'; btn.style.pointerEvents='none'; btn.style.opacity='.7'; } if(st){ st.textContent='Working on it…'; st.style.color='var(--muted)'; }
  const tmp=document.createElement('div'); tmp.innerHTML=ed.innerHTML; const curText=(tmp.innerText||'').replace(/\n{3,}/g,'\n\n').trim();
  const title=((document.getElementById('leTitle')||{}).value||'Lesson').trim();
  const cat=((state.tracks||[]).find(x=>x.id===tid)||{}).name||'';
  const notes="You are EDITING an existing lesson. Here is the CURRENT lesson, in full:\n\n"+curText+"\n\nMake exactly this change and nothing else: "+instr+"\n\nReturn the COMPLETE updated lesson with the change woven in, keeping all other content, wording, and section order the same.";
  let ai=null; try{ ai=await aiCall({mode:'lesson', title:title, notes:notes, category:cat}); }catch(e){}
  if(btn){ btn.innerHTML=btn._h||'Apply'; btn.style.pointerEvents=''; btn.style.opacity=''; }
  if(!ai){ if(st){ st.textContent="Couldn't reach the AI just now — try again in a moment."; st.style.color='#B32D2D'; } return; }
  ed.innerHTML=(typeof sopFmt==='function')?sopFmt(ai,cat):ai; inp.value='';
  if(st){ st.textContent='Applied ✓ — review the lesson above, then hit Save changes.'; st.style.color='#1B7B3F'; } };

/* ---------- SOP Builder: rough notes -> finished, formatted lesson (AI) ---------- */
// Turn AI text / markdown into the house lesson format. If it's already HTML, keep it.
function sopFmt(txt, category){
  if(!txt) return '';
  txt=String(txt).trim();
  if(txt.charAt(0)==='<') return txt;
  const B='var(--brand)',SOFT='var(--brand-soft)',INK='var(--ink)',MUT='var(--muted)',LINE='var(--line)',CARD='var(--card)',DARK='#17181a';
  const inl=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/(^|[^*])\*(?!\s)([^*]+?)\*(?!\*)/g,'$1<em>$2</em>');
  const lines=txt.split(/\r?\n/);
  const grab=re=>{ for(let k=0;k<lines.length;k++){ if(lines[k]==null)continue; const m=lines[k].match(re); if(m){ lines[k]=null; return m[1].trim(); } } return ''; };
  const title=grab(/^\s*TITLE:\s*(.+)/i), hook=grab(/^\s*HOOK:\s*(.+)/i), time=grab(/^\s*TIME:\s*(.+)/i), installs=grab(/^\s*INSTALLS:\s*(.+)/i);
  let H=`<p style="font-size:15.5px;letter-spacing:2.5px;text-transform:none;color:${B};font-weight:600;letter-spacing:-.012em;margin:0 0 8px">${(category?esc(category)+' · ':'')}How-To</p>`;
  if(title) H+=`<h1 style="font-size:34px;font-weight:800;line-height:1.08;color:${INK};margin:0 0 12px">${inl(title)}</h1>`;
  if(hook) H+=`<p style="font-style:italic;font-size:18px;line-height:1.4;color:${MUT};margin:0 0 20px">${inl(hook)}</p>`;
  if(time) H+=`<div style="display:inline-block;background:${B};color:#fff;padding:7px 16px;border-radius:5px;margin:0 0 28px"><span style="font-size:15.5px;letter-spacing:1.5px;text-transform:none;font-weight:600;letter-spacing:-.012em">Takes ${esc(time.replace(/^takes\s+/i,'').replace(/\s*[·•\-]?\s*not longer\.?$/i,'').trim())} · not longer</span></div>`;
  if(installs) H+=`<div style="background:${SOFT};border-left:4px solid ${B};padding:20px 24px;margin:0 0 34px;border-radius:0 8px 8px 0"><p style="font-size:15.5px;letter-spacing:2.5px;text-transform:none;color:${B};font-weight:600;letter-spacing:-.012em;margin:0 0 9px">What This Lesson Installs</p><p style="font-size:15.5px;line-height:1.55;color:${INK};margin:0">${inl(installs)}</p></div>`;
  let secName='', secBuf=[], listBuf=[], listOrdered=false, bodyOut='';
  const flushList=()=>{ if(listBuf.length){ const tag=listOrdered?'ol':'ul'; secBuf.push(`<${tag} style="font-size:15.5px;line-height:1.85;margin:0 0 18px;padding-left:22px;color:${INK}">`+listBuf.map(x=>`<li style="margin-bottom:5px">${inl(x)}</li>`).join('')+`</${tag}>`); listBuf=[]; } };
  const flushSection=()=>{ flushList(); if(!secName && !secBuf.length) return; const inner=secBuf.join(''); const low=(secName||'').toLowerCase();
    if(low.indexOf('in practice')>=0){ bodyOut+=`<div style="background:${CARD};border:1px solid ${LINE};padding:26px 28px;margin:0 0 34px;border-radius:12px"><p style="font-size:15.5px;letter-spacing:2.5px;text-transform:none;color:${B};font-weight:600;letter-spacing:-.012em;margin:0 0 14px">In Practice</p>${inner}</div>`; }
    else { if(secName) bodyOut+=`<h2 style="font-size:26px;font-weight:800;color:${INK};margin:0 0 14px">${inl(secName)}</h2>`; bodyOut+=inner; }
    secBuf=[]; secName=''; };
  for(let j=0;j<lines.length;j++){ if(lines[j]==null)continue; const line=lines[j].trim(); let m;
    if(!line){ flushList(); continue; }
    if(m=line.match(/^#{1,6}\s+(.+)/)){ flushSection(); secName=m[1].replace(/:$/,'').trim(); continue; }
    if(m=line.match(/^KEY:\s*(.+)/i)){ flushList(); secBuf.push(`<blockquote style="background:${SOFT};border-left:4px solid ${B};padding:16px 22px;margin:0 0 22px;font-style:italic;font-size:18px;line-height:1.5;color:${INK};border-radius:0 8px 8px 0">${inl(m[1])}</blockquote>`); continue; }
    if(m=line.match(/^PUNCH:\s*(.+)/i)){ flushList(); secBuf.push(`<p style="font-size:18px;font-weight:700;line-height:1.6;color:${INK};margin:0 0 20px">${inl(m[1])}</p>`); continue; }
    if(m=line.match(/^MISS:\s*(.+)/i)){ flushList(); secBuf.push(`<p style="font-size:15.5px;line-height:1.65;margin:0 0 12px;color:${INK}"><strong>The miss:</strong> ${inl(m[1])}</p>`); continue; }
    if(m=line.match(/^MOVE:\s*(.+)/i)){ flushList(); secBuf.push(`<p style="font-size:15.5px;line-height:1.65;margin:0 0 12px;color:${INK}"><strong>The move:</strong> ${inl(m[1])}</p>`); continue; }
    if(m=line.match(/^\d+[.)]\s+(.+)/)){ if(!listOrdered)flushList(); listOrdered=true; listBuf.push(m[1]); continue; }
    if(m=line.match(/^[-*•]\s+(.+)/)){ if(listOrdered)flushList(); listOrdered=false; listBuf.push(m[1]); continue; }
    flushList(); secBuf.push(`<p style="font-size:15.5px;line-height:1.7;margin:0 0 14px;color:${INK}">${inl(line)}</p>`);
  }
  flushSection();
  const cardBlk=`<div style="background:${DARK};color:#fff;padding:24px 28px;margin:8px 0 4px;border-radius:8px"><p style="font-size:15.5px;letter-spacing:2.5px;text-transform:none;color:${B};font-weight:600;letter-spacing:-.012em;margin:0 0 10px">Take With You · SOP Card</p><p style="font-size:18px;line-height:1.5;color:#fff;margin:0 0 6px;font-weight:700">Print the ${title?esc(title):'task'} card and post it at the station.</p><p style="font-size:14px;line-height:1.6;color:#fff;opacity:.9;margin:0">A short checklist with a &ldquo;Done by&rdquo; line, so the order stays visible every time.</p></div>`;
  let res=H+bodyOut+cardBlk;
  res=res.replace(/\b(our|your|the|a)\s+shop\b/gi,(mm,a)=>a+' restaurant');
  // Wrap in ONE container div. The lesson renderer (richBody) only keeps the first top-level <div>,
  // so an unwrapped, flat body would show only its first block (the time pill) and drop the rest.
  return `<div style="max-width:760px;margin:0 auto;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:var(--ink);line-height:1.7">${res}</div>`;
}
// Fallback structure when the AI is unreachable — still gives a clean, editable SOP.
function sopFallback(title,notes){
  const steps=String(notes||'').split(/\n+/).map(s=>s.replace(/^\s*[-*\d.)]+\s*/,'').trim()).filter(Boolean);
  let t='TITLE: '+(title||'New SOP')+'\nHOOK: [Add a one-line summary of the whole task]\nTIME: [X] minutes\nINSTALLS: [One short paragraph on what the person will be able to do after this.]\n\n## Gather Your Supplies\nSet these out before you start.\n- [What they need]\n\n## Steps\nDo these in order.\n';
  t+=(steps.length?steps.map((s,i)=>(i+1)+'. '+s).join('\n'):'1. [First step]')+'\n';
  t+='KEY: [The one thing people get wrong here — write it as the consequence.]\n\n## Why It Matters\n[Tie it to the guest, food safety, or the next order.]\nPUNCH: [One strong takeaway line.]';
  return t;
}
window.sopTrackChange=function(){ const sel=document.getElementById('sopTrack'); const wrap=document.getElementById('sopNewWrap'); if(wrap) wrap.style.display=(sel&&sel.value==='__new__')?'block':'none'; };
window.sopBuild=async function(){
  const title=val('sopTitle'), notes=val('sopNotes'); const stage=document.getElementById('sopStage'); if(!stage)return;
  if(!title){ alert('Give it a title first — e.g. "Opening the espresso machine".'); return; }
  if(!notes){ alert('Type or paste your notes first — messy is fine, I\'ll shape it.'); return; }
  const btn=document.querySelector('[onclick="sopBuild()"]'); if(btn){ btn._h=btn.innerHTML; btn.innerHTML='<i class="ti ti-loader"></i> Building your SOP…'; btn.style.opacity='.7'; btn.style.pointerEvents='none'; }
  let category=''; const _ts=document.getElementById('sopTrack'); if(_ts){ if(_ts.value==='__new__') category=val('sopNewName')||''; else { const _tk=state.tracks.find(t=>t.id===_ts.value); category=_tk?_tk.name:''; } }
  const ai=await aiCall({mode:'lesson',title,notes,category});
  if(btn){ btn.innerHTML=btn._h; btn.style.opacity=''; btn.style.pointerEvents=''; }
  const html=sopFmt(ai||sopFallback(title,notes), category);
  window._sop={html,ai:!!ai};
  stage.innerHTML=`<div class="sec" style="margin-top:18px">Your SOP &mdash; tap to edit anything, then save</div>${ai?'':'<div class="faint" style="font-size:12.5px;margin-bottom:8px">The AI was busy, so here\'s a clean starting structure from your notes. Edit it as you like.</div>'}<div class="card" style="padding:0;overflow:hidden"><div style="padding:8px 12px;background:var(--bg);border-bottom:1px solid var(--line);display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn" style="width:auto;padding:6px 12px" onclick="sopAddMedia()"><i class="ti ti-camera"></i> Add photo / video</button><span class="faint" style="font-size:12.5px">Photos/video drop in at your cursor — tap where it should go first. Tap any text to edit.</span></div><div id="sopEdit" contenteditable="true" class="richwrap" style="padding:18px 20px;min-height:120px;outline:none;line-height:1.6">${window._sop.html}</div></div><input type="file" id="sopFile" accept="image/*,video/*" style="display:none" onchange="sopMediaPick(this)"/><div class="row" style="gap:8px;margin-top:12px"><button class="btn" style="width:auto" onclick="sopBuild()"><i class="ti ti-refresh"></i> Rebuild from notes</button><button class="btn pri" style="width:auto;margin-left:auto" onclick="sopSave()"><i class="ti ti-device-floppy"></i> Save to track</button></div>`;
  stage.scrollIntoView({behavior:'smooth',block:'nearest'});
};
window.sopAddMedia=function(){ try{ const sel=window.getSelection(); const ed=document.getElementById('sopEdit'); if(sel&&sel.rangeCount&&ed){ const r=sel.getRangeAt(0); if(ed.contains(r.commonAncestorContainer)) window._sopRange=r.cloneRange(); } }catch(e){} const f=document.getElementById('sopFile'); if(f)f.click(); };
window.sopMediaPick=async function(el){ if(!el.files||!el.files[0])return; const f=el.files[0]; const isVid=(f.type||'').indexOf('video')===0; const ed=document.getElementById('sopEdit'); if(!ed)return; const btn=document.querySelector('[onclick="sopAddMedia()"]'); const oh=btn?btn.innerHTML:''; if(btn){ btn.innerHTML='<i class="ti ti-loader"></i> Uploading…'; btn.style.pointerEvents='none'; } const url=await uploadMedia(f); if(btn){ btn.innerHTML=oh; btn.style.pointerEvents=''; } el.value=''; if(!url){ alert('That upload didn\'t go through — try again.'); return; } const fig=document.createElement('figure'); fig.style.cssText='margin:14px 0'; fig.innerHTML= isVid? `<video src="${url}" controls playsinline style="width:100%;border-radius:12px;background:#000"></video>` : `<img src="${url}" style="width:100%;border-radius:12px"/>`; const r=window._sopRange; if(r&&ed.contains(r.commonAncestorContainer)){ try{ r.collapse(false); r.insertNode(fig); }catch(e){ ed.appendChild(fig); } } else { ed.appendChild(fig); } window._sopRange=null; };
window.sopSave=async function(){
  const title=val('sopTitle'); const ed=document.getElementById('sopEdit'); if(!ed){ return; }
  const body=ed.innerHTML.trim(); if(!body){ alert('Nothing to save yet.'); return; }
  let tid=val('sopTrack');
  if(tid==='__new__'){ const nm=val('sopNewName'); if(!nm){ alert('Name the new track, or pick an existing one.'); return; } const id='c'+Date.now(); const e=await sb.from('tracks').insert({id,name:nm,cert:nm,icon:'📘',position:90,audience:'all'}); if(e.error){ alert(e.error.message); return; } tid=id; await loadAll(); }
  if(!tid){ alert('Pick a track to save it in.'); return; }
  const btn=document.querySelector('[onclick="sopSave()"]'); if(btn){ btn._h=btn.innerHTML; btn.innerHTML='<i class="ti ti-loader"></i> Saving…'; btn.style.pointerEvents='none'; }
  const ls=trackLessons(tid); const n=ls.length+1; const e=await sb.from('lessons').insert({id:tid+'-'+n+'-'+Date.now(),track_id:tid,n,title,subtitle:'',body,position:n});
  if(e.error){ if(btn){ btn.innerHTML=btn._h; btn.style.pointerEvents=''; } alert(e.error.message); return; }
  window._sop=null; await loadAll(); alert('Saved. It\'s live in that track as a lesson.'); go('build');
};

/* ---------- glossary linking + term/assignment admin ---------- */
function escapeRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); }
function linkGlossary(root){
  const terms=(state.glossary||[]).filter(g=>g.term); if(!terms.length||!root)return;
  const scope=root.querySelector('.lesson-main')||root;
  const walker=document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, null); const nodes=[]; let n;
  while(n=walker.nextNode()){ const pn=n.parentNode; if(!pn)continue; if(/^(A|BUTTON|SCRIPT|STYLE|TEXTAREA|H1)$/.test(pn.nodeName))continue; if(pn.classList&&pn.classList.contains('gloss'))continue; nodes.push(n); }
  const seen=new Set();
  terms.forEach(g=>{ const key=g.term.toLowerCase(); if(seen.has(key))return; let re; try{ re=new RegExp('\\b('+escapeRe(g.term)+')\\b','i'); }catch(e){ return; } for(const node of nodes){ const m=node.nodeValue.match(re); if(m){ const after=node.splitText(m.index); after.nodeValue=after.nodeValue.slice(m[0].length); const span=document.createElement('span'); span.className='gloss'; span.textContent=m[0]; span.style.cssText='color:var(--brand);border-bottom:1px dotted var(--brand);cursor:help'; span.title=g.definition||''; span.addEventListener('click',()=>showTerm(g.id)); node.parentNode.insertBefore(span, after); seen.add(key); break; } } });
}
window.showTerm=function(id){ const g=(state.glossary||[]).find(x=>x.id===id); if(!g)return; let pop=document.getElementById('glosspop'); if(pop)pop.remove(); pop=document.createElement('div'); pop.id='glosspop'; pop.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);max-width:420px;width:calc(100% - 32px);background:var(--card);border:1px solid var(--brand-line);box-shadow:0 12px 34px rgba(0,0,0,.18);border-radius:12px;padding:16px 18px;z-index:9999'; pop.innerHTML=`<div style="font-weight:700;margin-bottom:4px">${esc(g.term)}</div><div class="muted" style="font-size:14px;line-height:1.55">${esc(g.definition||'')}</div>${g.lesson_id?`<div style="margin-top:8px"><span style="color:var(--brand);cursor:pointer;font-size:14px;font-weight:600" onclick="document.getElementById('glosspop').remove();openLessonById('${g.lesson_id}')">Open related lesson →</span></div>`:''}<div style="text-align:right;margin-top:8px"><button class="btn" style="width:auto;padding:5px 10px" onclick="document.getElementById('glosspop').remove()">Close</button></div>`; document.body.appendChild(pop); };
window.openLessonById=function(lid){ let T=null; state.tracks.forEach(t=>(state.lessons[t.id]||[]).forEach(l=>{ if(l.id===lid)T=t; })); if(T) go('lesson',{tid:T.id,lid}); };
window.addTerm=async function(){ const term=val('gterm'); if(!term)return; const def=val('gdef'); await sb.from('glossary').insert({term,definition:def}); await loadAll(); go('build'); };
window.suggestTerms=async function(){ const box=document.getElementById('gsug'); if(!box)return; const btn=document.querySelector('[onclick="suggestTerms()"]'); if(btn){ btn.disabled=true; btn.style.opacity=.6; } box.innerHTML='<div class="faint" style="font-size:14px;padding:8px 0">Reading your lessons…</div>'; const txt=allLessons().map(l=>l.title+': '+stripHtml(l.body)).join('\n\n').slice(0,7000); if(!txt.trim()){ box.innerHTML='<div class="faint" style="font-size:14px">Add some lessons first — I pull terms from them.</div>'; if(btn){btn.disabled=false;btn.style.opacity='';} return; } const have=new Set((state.glossary||[]).map(g=>(g.term||'').toLowerCase())); const q='From the training below, list up to 12 terms a brand-new team member likely would NOT know, each with a short plain one-sentence definition grounded in the training. One per line, formatted EXACTLY as: Term :: definition. No numbering, no intro, no extra text.'; const ans=await aiCall({mode:'terms',question:q,context:txt}); if(btn){btn.disabled=false;btn.style.opacity='';} if(!ans){ box.innerHTML='<div class="faint" style="font-size:14px">AI is busy right now — add terms by hand, or try again in a moment.</div>'; return; } const rows=ans.split(/\n+/).map(l=>{ const m=l.match(/^\s*[-*\d.)]*\s*(.+?)\s*(?:::|—|\s-\s|:)\s*(.+)$/); return m?{t:m[1].replace(/\*\*/g,'').trim(),d:m[2].trim()}:null; }).filter(x=>x&&x.t&&x.d&&x.t.length<40&&!have.has(x.t.toLowerCase())).slice(0,12); if(!rows.length){ box.innerHTML='<div class="faint" style="font-size:14px">No new terms found — your glossary may already cover them.</div>'; return; } window._sugTerms=rows; box.innerHTML='<div class="faint" style="font-size:12.5px;margin:10px 0 4px">Suggested from your lessons — tap ➕ to add, edit anytime after.</div>'+rows.map((r,i)=>`<div class="row" style="padding:8px 0;border-top:1px solid var(--line);align-items:flex-start;gap:8px"><div style="flex:1;font-size:14px"><b>${esc(r.t)}</b> <span class="faint">— ${esc(r.d)}</span></div><button class="btn" style="width:auto;padding:4px 10px" onclick="addSugTerm(${i})">➕ Add</button></div>`).join(''); };
window.addSugTerm=async function(i){ const r=(window._sugTerms||[])[i]; if(!r)return; const btn=document.querySelector('[onclick="addSugTerm('+i+')"]'); if(btn){btn.textContent='✓ Added';btn.disabled=true;btn.style.opacity=.55;} await sb.from('glossary').insert({term:r.t,definition:r.d}); state.glossary=state.glossary||[]; state.glossary.push({term:r.t,definition:r.d,id:Date.now()}); };
window.delTerm=async function(id){ await sb.from('glossary').delete().eq('id',id); await loadAll(); go('build'); };
window.aiDefine=async function(){ const term=val('gterm'); const def=document.getElementById('gdef'); if(!term||!def)return; def.value='Thinking…'; const hits=allLessons().filter(l=>(l.title+' '+stripHtml(l.body)).toLowerCase().includes(term.toLowerCase())); const ctx=hits.map(l=>stripHtml(l.body).slice(0,800)).join(' ').slice(0,3000); const ans=await aiCall({mode:'define',question:term,context:ctx}); def.value= ans||''; if(!ans) def.placeholder='AI unavailable — type it yourself'; };
window.renderAssign=function(){ const sel=document.getElementById('asgtrack'); if(!sel)return; const tid=sel.value; const box=document.getElementById('asgbox'); const assigned=new Set((state.trackAssign&&state.trackAssign[tid])||[]); const roster=Object.keys(window._posMap||{}).filter(n=>n&&(typeof isArchived!=='function'||!isArchived(n))).sort((a,b)=>a.localeCompare(b));
  let h=(roster.length?roster.map(n=>`<label style="display:flex;align-items:center;gap:8px;padding:5px 0;font-size:14px;cursor:pointer"><input type="checkbox" value="${esc(n)}" ${assigned.has(n)?'checked':''}/> ${esc(n)}</label>`).join(''):`<div class="faint" style="font-size:14px">No team on your roster yet. Add people in <b style="color:var(--brand);cursor:pointer" onclick="go('onboarding')">New Hires</b> or Team, then assign here.</div>`);
  h+=`<button class="btn pri" style="width:auto;margin-top:8px" onclick="saveAssign('${tid}')">Save assignment</button>`;
  h+=`<div id="asgstate" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">`+(assigned.size?`<div style="font-size:14px;color:var(--ink)"><b>Assigned to:</b> ${[...assigned].map(n=>esc(n)).join(', ')}</div><div class="faint" style="font-size:12.5px;margin-top:4px">Only these ${assigned.size===1?'person sees':'people see'} this track — it appears under their Training once they sign in with the join code (matched by name).</div>`:`<div class="faint" style="font-size:14px">Not locked to anyone — everyone in this track's audience sees it. Check names above and Save to lock it to specific people.</div>`)+`</div>`;
  box.innerHTML=h; box.setAttribute('data-savebar','saveAssign|Training assignment'); box.setAttribute('data-savearg',tid); };
window.saveAssign=async function(tid){ window.clearDirty&&window.clearDirty(); const names=[...document.querySelectorAll('#asgbox input:checked')].map(c=>c.value); await sb.from('day_items').delete().eq('kind','trackassign').eq('title',tid); if(names.length){ const e=await sb.from('day_items').insert({kind:'trackassign',title:tid,on_date:null,detail:JSON.stringify({track_id:tid,names}),created_by:state.user.id}); if(e&&e.error){alert(e.error.message);return;} } await loadAll(); if(document.getElementById('asgtrack')){ renderAssign(); const s=document.getElementById('asgstate'); if(s) s.insertAdjacentHTML('afterbegin','<div class="pill g" style="margin-bottom:8px;display:inline-block">Saved ✓</div>'); } };

/* ---------- Today (daily board, shift notes, rotations) ---------- */
async function vRM(v){
  if(!canSee('rm')){ go('home'); return; }
  setTitle('Fix-it list',"Repairs & maintenance — what needs fixing, and who's on it");
  v.innerHTML='<div class="muted">Loading…</div>';
  try{ await Promise.all([loadPositions(), loadArchived()]); }catch(e){}
  const r=await sb.from('day_items').select('*').eq('kind','fixit').order('created_at',{ascending:false});
  const items=(r.data||[]).map(x=>{let d={};try{d=JSON.parse(x.detail||'{}')}catch(e){} return {id:x.id,done:!!x.done,d};});
  const open=items.filter(i=>!i.done); const fixed=items.filter(i=>i.done); open.sort((a,b)=>(b.d.safety?1:0)-(a.d.safety?1:0));
  const team=Object.keys(window._posMap||{}).filter(n=>n&&!isArchived(n)).sort((a,b)=>a.localeCompare(b)); // include owners — the boss fixes things too
  const inp='width:100%'; /* look comes from the one field style; this only carries layout */
  /* ---------- The list is the page; adding is a thing you sometimes do ----------
     This screen opened with a form: two text boxes, a photo picker, two checkboxes and
     seventeen name chips -- most of a laptop screen -- before you could see the four things
     that actually need fixing. That is backwards. You come here far more often to see what
     is outstanding than to add to it, and a page that leads with an empty form reads as
     unfinished no matter how well the form is built.

     The list comes first now and the form is behind one button. Nothing is lost: every
     field is still there, one tap away, and it opens straight into the description box. */
  let h=`<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px">
      <button class="btn pri" style="width:auto" onclick="toggleAdd('rmAddCard',true,'rmWhat')"><i class="ti ti-plus"></i> Add something to fix</button>
      ${open.length?`<span class="faint" style="font-size:14.5px">${open.length} open${fixed.length?` · ${fixed.length} fixed`:''}</span>`:''}
    </div>
    <div id="rmAddCard" class="card" style="padding:16px 18px;margin-bottom:16px;display:none"><div class="row" style="justify-content:space-between;align-items:flex-start;margin-bottom:10px"><div class="sec" style="margin:0">Add something to fix</div><button onclick="toggleAdd('rmAddCard',false)" style="border:none;background:transparent;font-size:26px;line-height:1;cursor:pointer;color:var(--muted)">&times;</button></div>`;
  h+=`<input id="rmWhat" placeholder="What needs fixing? e.g. Fire extinguisher bracket — needs a screw" onkeydown="if(event.key==='Enter')rmAdd()" style="${inp};margin-bottom:10px"/>`;
  h+=`<input id="rmWhere" placeholder="Where is it? (optional) e.g. front counter wall" style="${inp};margin-bottom:12px"/>`;
  h+=`<label style="display:inline-flex;align-items:center;gap:8px;font-size:14px;color:var(--brand);font-weight:600;cursor:pointer;margin-bottom:12px"><i class="ti ti-camera" style="font-size:18px"></i> Add a photo or video (optional)<input type="file" id="rmFile" accept="image/*,video/*" style="display:none" onchange="rmFilePick(this)"/></label><span id="rmFileName" style="font-size:12.5px;color:var(--muted);margin-left:8px"></span>`;
  h+=`<label style="display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink);margin-bottom:12px;cursor:pointer"><input type="checkbox" id="rmSafety" style="width:16px;height:16px"/><span>🚩 Safety issue &mdash; bump it to the top</span></label>`;
  h+=`<label style="display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink);margin-bottom:10px;cursor:pointer"><input type="checkbox" id="rmAnyone" style="width:16px;height:16px"/><span>🙌 Anyone can do this &mdash; leave it open for whoever&rsquo;s free</span></label>`;
  h+=`<div style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:6px">&hellip;or put specific people on it <span style="font-weight:400">(only they get it on their Daily Report)</span></div>`;
  if(team.length>8) h+=`<input id="rmAsgSearch" placeholder="Search a name…" oninput="rmAsgFilter(this.value)" style="${inp};margin-bottom:8px"/>`;
  h+=`<div id="rmAsgWrap" class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:12px">`+(team.length?team.filter(n=>{ try{ return !isArchived(n); }catch(e){ return true; } }).map(n=>`<label data-name="${esc(n.toLowerCase())}" title="${esc(n)}" style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border:1px solid var(--line2);border-radius:8px;font-size:14px;cursor:pointer;color:var(--ink)"><input type="checkbox" class="rmAsg" value="${esc(n)}" style="width:15px;height:15px"/>${esc(dispName(n))}</label>`).join(''):`<span class="faint" style="font-size:14px">Add team members first.</span>`)+`</div>`;
  h+=`<button class="btn pri" style="width:auto;padding:10px 20px" onclick="rmAdd()"><i class="ti ti-plus"></i> Add to the list</button></div>`;
  h+=searchBox('rmSearch','Search what needs fixing, where, or who is on it\u2026','rmList');
  h+=`<div class="sec" style="margin-top:0">Needs fixing${open.length?' · '+open.length:''}</div>`;
  if(!open.length){ h+=`<div class="card" style="padding:20px;text-align:center"><div class="faint">Nothing on the list. When something breaks, add it here so it doesn&rsquo;t get forgotten.</div></div>`; }
  else { h+=`<div class="card" id="rmList">`+searchEmpty('rmList')+open.map(i=>{ const d=i.d; const asg=(d.assignees||[]); const who=d.anyone?'<b style="color:var(--brand)">Anyone can grab it</b>':(asg.length?'<b style="color:var(--ink)">'+esc(asg.map(n=>dispName(n)).join(', '))+'</b>':'<span style="color:#B45309">unassigned</span>'); const thumb=d.media_url?(d.media_type==='video'?`<video src="${d.media_url}" playsinline muted style="width:46px;height:46px;object-fit:cover;border-radius:8px;background:#000;flex-shrink:0"></video>`:`<img src="${d.media_url}" onclick="window.open('${d.media_url}','_blank')" style="width:46px;height:46px;object-fit:cover;border-radius:8px;cursor:pointer;flex-shrink:0"/>`):''; return `<div class="lesson-row"><div style="font-size:18px">${d.safety?'🚩':'🔧'}</div><div style="flex:1;min-width:0"><div style="font-weight:600">${esc(d.what||'')}${d.safety?' <span style="color:#fff;background:#DC2626;font-size:11.5px;font-weight:800;padding:1px 6px;border-radius:5px;vertical-align:middle">SAFETY</span>':''}</div><div class="faint" style="font-size:12.5px;margin-top:2px">${d.where?esc(d.where)+' · ':''}${who}${d.created?' · added '+new Date(d.created).toLocaleDateString():''}</div></div>${thumb}<button class="btn" style="width:auto;margin-left:8px" onclick="rmDone('${i.id}')">Fixed</button><span onclick="rmEdit('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;margin-left:8px" title="Edit"><i class="ti ti-pencil"></i></span><span onclick="rmDel('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;margin-left:8px" title="Remove"><i class="ti ti-trash"></i></span></div>`; }).join('')+`</div>`; }
  if(fixed.length){ h+=`<div class="sec" style="margin-top:18px">Recently fixed</div><div class="card">`+fixed.slice(0,8).map(i=>`<div class="lesson-row" style="opacity:.62"><div style="font-size:15.5px;color:var(--green)">✓</div><div style="flex:1;min-width:0"><div style="font-weight:500;text-decoration:line-through">${esc(i.d.what||'')}</div></div><span onclick="rmReopen('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;margin-left:8px" title="Not fixed after all — put it back on the list"><i class="ti ti-arrow-back-up"></i></span><span onclick="rmDel('${i.id}')" style="cursor:pointer;color:var(--muted);font-size:15.5px;margin-left:8px" title="Remove"><i class="ti ti-trash"></i></span></div>`).join('')+`</div>`; }
  v.innerHTML=h;
}
window.rmAdd=async function(){ const wEl=document.getElementById('rmWhat'); const what=(wEl&&wEl.value||'').trim(); if(!what){ alert('What needs fixing? Add that first.'); return; } if(window._rmBusy) return; window._rmBusy=true; try{ const where=((document.getElementById('rmWhere')||{}).value||'').trim(); const safety=!!((document.getElementById('rmSafety')||{}).checked); const anyone=!!((document.getElementById('rmAnyone')||{}).checked); const assignees=anyone?[]:[...document.querySelectorAll('.rmAsg:checked')].map(c=>c.value); let media_url=null,media_type=null; const fEl=document.getElementById('rmFile'); const btn=document.querySelector('[onclick="rmAdd()"]'); if(fEl&&fEl.files&&fEl.files[0]){ if(btn){btn.innerHTML='<i class="ti ti-loader"></i> Uploading…';btn.style.pointerEvents='none';} const f=fEl.files[0]; media_type=(f.type||'').indexOf('video')===0?'video':'image'; media_url=await uploadMedia(f); if(!media_url){ if(btn){ btn.innerHTML='Add'; btn.style.pointerEvents=''; } return; } } const _ir=await sb.from('day_items').insert({kind:'fixit',on_date:null,title:what.slice(0,80),done:false,detail:JSON.stringify({what,where,safety,anyone,assignees,media_url,media_type,created:new Date().toISOString()}),created_by:state.user.id}); if(_ir&&_ir.error){ alert('That did not save: '+_ir.error.message); if(btn){ btn.style.pointerEvents=''; } return; } vRM(document.getElementById('view')); } finally { window._rmBusy=false; } };
window.rmFilePick=function(el){ const n=document.getElementById('rmFileName'); if(n&&el&&el.files&&el.files[0]) n.textContent='📎 '+el.files[0].name; };
window.rmAsgFilter=function(q){ q=(q||'').toLowerCase().trim(); document.querySelectorAll('#rmAsgWrap [data-name]').forEach(el=>{ const inp=el.querySelector('input'); const checked=inp&&inp.checked; el.style.display=(!q||el.getAttribute('data-name').indexOf(q)>=0||checked)?'':'none'; }); };
window.rmDone=async function(id){ await sb.from('day_items').update({done:true}).eq('id',id); if(state.page==='rm') vRM(document.getElementById('view')); else if(typeof refreshView==='function') refreshView(); else render(); };
/* ---------- Changing a fix-it after you have added it ----------
   The list could add, tick off and delete, and nothing else. A typo in the description, a
   photo taken before you found the real problem, or the wrong person put on it meant
   deleting the item and typing it again -- which loses the photo, the date it was raised,
   and any sense of how long it had been outstanding. The same fields, opened on an item
   that already exists, and the photo is kept unless you replace it. */
window.rmEdit=async function(id){
  const r=await sb.from('day_items').select('*').eq('id',id).maybeSingle();
  if(r.error||!r.data){ alert('Could not open that item.'); return; }
  let d={}; try{ d=JSON.parse(r.data.detail||'{}')||{}; }catch(e){ d={}; }
  window._rmEditing={id:id, d:d};
  try{ await Promise.all([loadPositions(), loadArchived()]); }catch(e){}
  const team=Object.keys(window._posMap||{}).filter(n=>n&&!isArchived(n)).sort((a,b)=>a.localeCompare(b));
  const asg=Array.isArray(d.assignees)?d.assignees:[];
  const inp='width:100%'; /* look comes from the one field style; this only carries layout */
  let m=document.getElementById('rmEditM'); if(m) m.remove();
  m=document.createElement('div'); m.id='rmEditM';
  m.style.cssText='position:fixed;inset:0;z-index:10060;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  m.innerHTML='<div style="background:var(--card);color:var(--ink);border-radius:12px;max-width:520px;width:100%;max-height:90vh;overflow:auto;padding:22px 24px;box-shadow:0 20px 60px rgba(0,0,0,.3)">'
    +'<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px">'
      +'<div style="font-weight:700;font-size:18px;letter-spacing:-.018em">Edit this fix-it</div>'
      +'<button onclick="var x=document.getElementById(\'rmEditM\');if(x)x.remove()" style="border:none;background:transparent;font-size:26px;cursor:pointer;line-height:1;color:inherit">&times;</button></div>'
    +'<input id="rmEWhat" value="'+esc(d.what||'')+'" placeholder="What needs fixing?" style="'+inp+';margin-bottom:10px"/>'
    +'<input id="rmEWhere" value="'+esc(d.where||'')+'" placeholder="Where is it? (optional)" style="'+inp+';margin-bottom:12px"/>'
    + (d.media_url
        ? '<div style="display:flex;align-items:center;gap:11px;margin-bottom:12px">'
          + (d.media_type==='video'
              ? '<video src="'+esc(d.media_url)+'" playsinline muted style="width:52px;height:52px;object-fit:cover;border-radius:8px;background:#000"></video>'
              : '<img src="'+esc(d.media_url)+'" style="width:52px;height:52px;object-fit:cover;border-radius:8px"/>')
          + '<span class="faint" style="font-size:13px;flex:1">Photo kept unless you pick a new one.</span>'
          + '<button onclick="_rmDropMedia(this)" style="border:1px solid var(--line2);background:transparent;color:inherit;border-radius:8px;padding:6px 11px;font-size:12.5px;cursor:pointer">Remove photo</button></div>'
        : '')
    +'<label style="display:inline-flex;align-items:center;gap:8px;font-size:14px;color:var(--brand);font-weight:600;cursor:pointer;margin-bottom:12px"><i class="ti ti-camera" style="font-size:18px"></i> '+(d.media_url?'Replace the photo or video':'Add a photo or video')+'<input type="file" id="rmEFile" accept="image/*,video/*" style="display:none" onchange="_rmEName(this)"/></label><span id="rmEFileName" style="font-size:12.5px;color:var(--muted);margin-left:8px"></span>'
    +'<label style="display:flex;align-items:center;gap:8px;font-size:14px;margin:0 0 12px;cursor:pointer"><input type="checkbox" id="rmESafety" '+(d.safety?'checked':'')+' style="width:16px;height:16px"/><span>Safety issue &mdash; bump it to the top</span></label>'
    +'<label style="display:flex;align-items:center;gap:8px;font-size:14px;margin:0 0 12px;cursor:pointer"><input type="checkbox" id="rmEAnyone" '+(d.anyone?'checked':'')+' style="width:16px;height:16px"/><span>Anyone can do this</span></label>'
    +'<div style="font-size:12.5px;font-weight:700;color:var(--muted);margin-bottom:6px">&hellip;or put specific people on it</div>'
    +'<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:16px">'
      + (team.length? team.map(function(n){
          return '<label style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border:1px solid var(--line2);border-radius:8px;font-size:14px;cursor:pointer"><input type="checkbox" class="rmEAsg" value="'+esc(n)+'" '+(asg.indexOf(n)>=0?'checked':'')+' style="width:15px;height:15px"/>'+esc(dispName(n))+'</label>';
        }).join('') : '<span class="faint" style="font-size:14px">No team members yet.</span>')
    +'</div>'
    +'<div style="display:flex;gap:9px;align-items:center;flex-wrap:wrap">'
      +'<button class="btn pri" style="width:auto" id="rmESave" onclick="rmEditSave()">Save changes</button>'
      +'<button class="btn" style="width:auto" onclick="var x=document.getElementById(\'rmEditM\');if(x)x.remove()">Cancel</button>'
      +'<span id="rmEMsg" class="faint" style="font-size:12.5px"></span></div>'
    +'</div>';
  document.body.appendChild(m);
};
window._rmEName=function(el){ const n=document.getElementById('rmEFileName'); if(n&&el&&el.files&&el.files[0]) n.textContent='\ud83d\udcce '+el.files[0].name; };
window._rmDropMedia=function(btn){
  const e=window._rmEditing; if(!e) return;
  e.dropMedia=true;
  const wrap=btn.parentNode; if(wrap) wrap.innerHTML='<span class="faint" style="font-size:13px">Photo will be removed when you save.</span>';
};
window.rmEditSave=async function(){
  const e=window._rmEditing; if(!e) return;
  const go=document.getElementById('rmESave'), msg=document.getElementById('rmEMsg');
  const what=((document.getElementById('rmEWhat')||{}).value||'').trim();
  if(!what){ if(msg){ msg.style.color='#B32D2D'; msg.textContent='It still needs a description.'; } return; }
  if(go){ go.disabled=true; go.textContent='Saving\u2026'; }
  const anyone=!!((document.getElementById('rmEAnyone')||{}).checked);
  const next=Object.assign({}, e.d, {
    what: what,
    where: ((document.getElementById('rmEWhere')||{}).value||'').trim(),
    safety: !!((document.getElementById('rmESafety')||{}).checked),
    anyone: anyone,
    assignees: anyone? [] : [].slice.call(document.querySelectorAll('.rmEAsg:checked')).map(function(c){return c.value;}),
    edited: new Date().toISOString()
  });
  if(e.dropMedia){ next.media_url=null; next.media_type=null; }
  /* A new file replaces the old one; no file at all leaves whatever was there. Same
     uploader the Add form uses, so a photo added here behaves identically to one added
     when the item was raised. */
  try{
    const fEl=document.getElementById('rmEFile');
    if(fEl && fEl.files && fEl.files[0]){
      if(go) go.textContent='Uploading\u2026';
      const f=fEl.files[0];
      const url=await uploadMedia(f);
      if(url){ next.media_url=url; next.media_type=(f.type||'').indexOf('video')===0?'video':'image'; }
    }
  }catch(err){
    if(msg){ msg.style.color='#B32D2D'; msg.textContent='The photo did not upload. Nothing was saved.'; }
    if(go){ go.disabled=false; go.textContent='Try again'; }
    return;
  }
  /* The row's own title column is what the rest of the app reads for a short label, so it
     has to move with the description or the two drift apart. */
  const u=await sb.from('day_items').update({title:what.slice(0,80), detail:JSON.stringify(next)}).eq('id', e.id);
  if(u.error){
    if(msg){ msg.style.color='#B32D2D'; msg.textContent='Not saved: '+u.error.message; }
    if(go){ go.disabled=false; go.textContent='Try again'; }
    return;
  }
  const x=document.getElementById('rmEditM'); if(x) x.remove();
  window._rmEditing=null;
  if(state.page==='rm') vRM(document.getElementById('view')); else render();
};
/* Ticking something off was a one-way door: a mistap sent it to Recently fixed, and the
   only way out was deleting it and typing it in again. Things also come back -- the screw
   works loose, the same tap drips again -- and the item that was already written is the
   right one to put back. */
window.rmReopen=async function(id){
  const u=await sb.from('day_items').update({done:false}).eq('id',id);
  if(u.error){ alert('Could not put that back on the list: '+u.error.message); return; }
  if(state.page==='rm') vRM(document.getElementById('view'));
  else if(typeof refreshView==='function') refreshView(); else render();
};
window.rmDel=async function(id){ if(!confirm('Remove this item?'))return; await sb.from('day_items').delete().eq('id',id); if(state.page==='rm') vRM(document.getElementById('view')); else if(typeof refreshView==='function') refreshView(); else render(); };

/* ---------- Lists: owner-made running lists (supply run, Amazon, recovery, anything) ---------- */
/* ---------- Messaging: polls, must-confirm, who it reaches, quiet hours ----------
   Four things the apps restaurants already use get wrong -- and the four complaints that
   come up most when people talk about why their team stopped reading the group chat:
   nobody can tell who actually read the important one; an announcement goes to seventeen
   people when it concerns four; "who can cover Friday" turns into forty replies nobody
   can tally; and the phone buzzes at 11pm on somebody's day off.
   None of it needs a new table. A poll, a confirmation and an audience are small rows
   *about* a post, keyed to that post's id, so editing or deleting the post never leaves a
   half-orphaned copy of it behind -- the same reason pinning was built this way. */

function _cmeta(){ const m=(state.community&&state.community.meta)||{}; return {polls:m.polls||{},votes:m.votes||{},must:m.must||{},readok:m.readok||{},aud:m.aud||{},quotes:m.quotes||{}}; }
function _cJSON(r){ try{ return typeof r.detail==='string'?JSON.parse(r.detail||'{}'):(r.detail||{}); }catch(e){ return {}; } }
// Splits one day_items read into the five things a post can carry. Called by vCommunity.
function splitPostMeta(rows){
  const meta={polls:{},votes:{},must:{},readok:{},aud:{},quotes:{}};
  (rows||[]).forEach(function(r){
    const k=String(r.title||''), d=_cJSON(r);
    if(r.kind==='poll') meta.polls[k]=d;
    else if(r.kind==='pollvote') (meta.votes[k]=meta.votes[k]||[]).push({user:r.created_by,opt:+d.opt||0,name:d.name||''});
    else if(r.kind==='mustread') meta.must[k]=d;
    else if(r.kind==='readok') (meta.readok[k]=meta.readok[k]||[]).push({user:r.created_by,name:d.name||'',at:d.at||''});
    else if(r.kind==='postaud') meta.aud[k]=d;
    else if(r.kind==='quote') meta.quotes[k]=d;   // keyed by the reply's id, not the post's
  });
  return meta;
}

/* ---- who a post reaches ---- */
function _meRoster(){ return (typeof myRosterName==='function'&&myRosterName())||((state.profile&&state.profile.name)||''); }
function _audEmpty(a){ return !a || (!(a.pos||[]).length && !(a.skills||[]).length && !(a.names||[]).length); }
function _audMe(a){
  if(_audEmpty(a)) return true;
  const me=_meRoster(); if(!me) return true;
  if((a.names||[]).indexOf(me)>=0) return true;
  if((a.pos||[]).indexOf(typeof posOf==='function'?posOf(me):'')>=0) return true;
  const mine=((typeof profileOf==='function'?profileOf(me):{}).roles)||[];
  return (a.skills||[]).some(function(s){ return mine.indexOf(s)>=0; });
}
// Everyone the post is addressed to, by roster name. Empty audience = the whole roster.
function _audPeople(a){
  const all=(typeof rosterNames==='function')?rosterNames():[];
  if(_audEmpty(a)) return all;
  return all.filter(function(n){
    if((a.names||[]).indexOf(n)>=0) return true;
    if((a.pos||[]).indexOf(posOf(n))>=0) return true;
    const r=((profileOf(n)||{}).roles)||[];
    return (a.skills||[]).some(function(s){ return r.indexOf(s)>=0; });
  });
}
function _audLabel(a){ if(_audEmpty(a)) return ''; return [].concat(a.pos||[],a.skills||[],a.names||[]).join(' · '); }

/* ---- polls ---- */
function pollBlock(p){
  const m=_cmeta(), key=String(p.id), def=m.polls[key];
  if(!def||!(def.opts||[]).length) return '';
  const votes=m.votes[key]||[], total=votes.length;
  const mineIdx=(function(){ const v=votes.find(function(x){ return x.user===state.user.id; }); return v?v.opt:-1; })();
  const rows=def.opts.map(function(o,i){
    const who=votes.filter(function(v){ return v.opt===i; });
    const pct=total?Math.round(who.length*100/total):0;
    const on=mineIdx===i;
    return `<button onclick="pollVote(${p.id},${i})" style="display:block;width:100%;text-align:left;position:relative;overflow:hidden;border:1px solid ${on?'var(--brand)':'var(--line2)'};background:var(--card);border-radius:10px;padding:9px 12px;margin-bottom:6px;cursor:pointer;font-family:inherit">
      <span style="position:absolute;inset:0 auto 0 0;width:${pct}%;background:${on?'var(--brand-soft)':'var(--line)'};transition:width .25s ease"></span>
      <span style="position:relative;display:flex;align-items:center;gap:8px">
        <i class="ti ti-${on?'circle-check-filled':'circle'}" style="color:${on?'var(--brand)':'var(--faint)'};font-size:16px;flex-shrink:0"></i>
        <span style="flex:1;min-width:0;font-size:14px;font-weight:${on?'700':'600'};color:var(--ink)">${esc(o)}</span>
        <span style="font-size:12.5px;font-weight:800;color:var(--muted);flex-shrink:0">${who.length}</span>
      </span>
      ${who.length?`<span style="position:relative;display:block;font-size:12px;color:var(--muted);margin:3px 0 0 24px">${esc(who.map(function(v){ return v.user===state.user.id?'You':(v.name||'Someone'); }).join(', '))}</span>`:''}
    </button>`;
  }).join('');
  return `<div style="margin-top:11px;border:1px solid var(--line);border-radius:12px;padding:12px 13px">
    <div style="display:flex;align-items:center;gap:7px;margin-bottom:9px">
      <i class="ti ti-chart-bar" style="color:var(--brand);font-size:15px"></i>
      <span style="font-weight:800;font-size:11.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--brand)">Pick one</span>
      <span class="faint" style="font-size:12px;margin-left:auto">${total} answer${total===1?'':'s'}</span>
    </div>${rows}
    ${mineIdx>=0?`<div class="faint" style="font-size:12px;margin-top:2px">Tap a different one to change your answer.</div>`:''}
  </div>`;
}
window.pollVote=async function(pid,i){
  if(window._pvBusy) return; window._pvBusy=true; try{
  await sb.from('day_items').delete().eq('kind','pollvote').eq('title',String(pid)).eq('created_by',state.user.id);
  const r=await sb.from('day_items').insert({kind:'pollvote',title:String(pid),on_date:null,
    detail:JSON.stringify({opt:i,name:_meRoster()||((state.profile||{}).name||'')}),created_by:state.user.id});
  if(r&&r.error){ alert('Your answer did not save: '+r.error.message); return; }
  state.community=null; await window._comRedraw();
  } finally { window._pvBusy=false; }
};

/* ---- must confirm ----
   The gap Jason named: you can post the one that matters and have no idea who has seen it.
   A read receipt on its own is noise -- this is a deliberate tap, on the post, by the
   people it is addressed to, and the leader sees exactly who is left. */
function confirmBlock(p,isLeader){
  const m=_cmeta(), key=String(p.id);
  if(!m.must[key]) return '';
  const done=m.readok[key]||[], aud=m.aud[key]||null, need=_audPeople(aud);
  const doneNames=new Set(done.map(function(d){ return d.name; }));
  const mine=done.find(function(d){ return d.user===state.user.id; });
  const left=need.filter(function(n){ return !doneNames.has(n); });
  const forMe=_audMe(aud) && need.indexOf(_meRoster())>=0;   // the owner is not on the roster, and a bar message is not his to confirm
  if(!forMe && !mine && !isLeader) return '';
  let h=`<div style="margin-top:11px;border-radius:12px;overflow:hidden;border:1px solid ${mine?'#BFE3C6':(forMe?'#F0D98A':'var(--line)')}">`;
  if(!forMe && !mine){ /* nothing to confirm -- a leader just sees the tally below */ }
  else if(mine){
    h+=`<div style="display:flex;align-items:center;gap:8px;padding:10px 13px;background:#EDF8EF;color:#1E6B37">
      <i class="ti ti-circle-check-filled" style="font-size:17px"></i>
      <span style="font-size:14px;font-weight:700">You confirmed this${mine.at?' · '+esc(timeAgo(mine.at)):''}</span></div>`;
  } else {
    h+=`<div style="padding:11px 13px;background:#FFF7E0">
      <div style="display:flex;align-items:center;gap:8px;color:#8A5A00;margin-bottom:8px">
        <i class="ti ti-alert-circle" style="font-size:17px"></i>
        <span style="font-size:14px;font-weight:700">Read this, then confirm</span></div>
      <button class="btn pri" style="width:auto" onclick="confirmRead(${p.id})">Got it</button></div>`;
  }
  if(isLeader){
    h+=`<div style="padding:10px 13px;border-top:1px solid var(--line);background:var(--card)">
      <div style="font-size:13px;font-weight:700">${doneNames.size} of ${need.length} confirmed</div>`;
    if(left.length) h+=`<div class="muted" style="font-size:13px;margin-top:4px;line-height:1.5">Still waiting on ${esc(left.join(', '))}</div>
      <button class="btn" style="width:auto;margin-top:8px;padding:4px 11px;font-size:12.5px" onclick="remindConfirm(${p.id})"><i class="ti ti-bell"></i> Remind the ${left.length}</button>`;
    else h+=`<div class="muted" style="font-size:13px;margin-top:4px">Everyone has confirmed.</div>`;
    h+=`</div>`;
  }
  return h+`</div>`;
}
window.confirmRead=async function(pid){
  if(window._crBusy) return; window._crBusy=true; try{
  const r=await sb.from('day_items').insert({kind:'readok',title:String(pid),on_date:null,
    detail:JSON.stringify({name:_meRoster()||((state.profile||{}).name||''),at:new Date().toISOString()}),created_by:state.user.id});
  if(r&&r.error){ alert('That did not save: '+r.error.message); return; }
  state.community=null; await window._comRedraw();
  } finally { window._crBusy=false; }
};
window.remindConfirm=async function(pid){
  const m=_cmeta(), key=String(pid);
  const done=new Set((m.readok[key]||[]).map(function(d){ return d.name; }));
  const left=_audPeople(m.aud[key]||null).filter(function(n){ return !done.has(n); });
  if(!left.length) return;
  const post=(state.community.posts||[]).find(function(x){ return String(x.id)===key; })||{};
  await notify({title:'Please confirm you read this', body:String(post.body||'').slice(0,160), who:left, act:"go('community')", urgent:true});
  alert(typeof isQuiet==='function'&&isQuiet() ? 'Practice mode is on, so nothing was sent.' : 'Reminded '+left.length+' '+(left.length===1?'person':'people')+'.');
};

/* ---- the composer's extra tools ---- */
window._npTools=null;
function composerTools(isLeader){
  if(!window._comKeep){ if(window._rec){ try{ window.voiceCancel(); }catch(e){} } window._npmedia=null; }
  window._npTools={poll:false,must:false,aud:false};
  window._npAud={pos:[],skills:[],names:[]};
  window._npOpts=2; window._npOptVals=[];
  const chip=function(k,icon,label){ return `<button id="npc_${k}" onclick="npTool('${k}')" style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line2);background:var(--card);color:var(--muted);border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:inherit"><i class="ti ${icon}" style="font-size:14px"></i>${label}</button>`; };
  return `<div class="row" style="margin-top:9px;gap:7px;flex-wrap:wrap">`
    + chip('poll','ti-chart-bar','Ask a question')
    + (isLeader?chip('must','ti-circle-check','Must confirm'):'')
    + (isLeader?chip('aud','ti-users','Who it reaches'):'')
    + `</div><div id="npPanels"></div>`;
}
window.npTool=function(k){
  const t=window._npTools||(window._npTools={}); t[k]=!t[k];
  ['poll','must','aud'].forEach(function(x){
    const b=document.getElementById('npc_'+x); if(!b) return;
    const on=!!t[x];
    b.style.borderColor=on?'var(--brand)':'var(--line2)';
    b.style.background=on?'var(--brand-soft)':'var(--card)';
    b.style.color=on?'var(--brand)':'var(--muted)';
  });
  npPanels();
};
function _rosterPositions(){ const s=[]; ((typeof rosterNames==='function')?rosterNames():[]).forEach(function(n){ const p=posOf(n); if(p&&p!=='Unassigned'&&s.indexOf(p)<0) s.push(p); }); return s.sort(); }
function _rosterSkills(){ const s=[]; ((typeof rosterNames==='function')?rosterNames():[]).forEach(function(n){ (((profileOf(n)||{}).roles)||[]).forEach(function(r){ if(r&&s.indexOf(r)<0) s.push(r); }); }); return s.sort(); }
// Anything already typed into the choices survives a re-render -- picking an audience
// after writing the choices used to wipe them, silently, and the poll never got saved.
function _npGrabOpts(){
  const v=window._npOptVals||[];
  for(let i=0;i<(window._npOpts||2);i++){ const e=document.getElementById('npo'+i); if(e) v[i]=e.value; }
  window._npOptVals=v;
}
function npPanels(){
  const box=document.getElementById('npPanels'); if(!box) return;
  _npGrabOpts();
  const t=window._npTools||{}; let h='';
  if(t.poll){
    let opts=''; for(let i=0;i<(window._npOpts||2);i++) opts+=`<input id="npo${i}" value="${esc((window._npOptVals||[])[i]||'')}" placeholder="Choice ${i+1}" style="width:100%;margin-bottom:6px"/>`;
    h+=`<div style="margin-top:9px;border:1px solid var(--brand-line);background:var(--brand-soft);border-radius:12px;padding:12px 13px">
      <div style="font-weight:700;font-size:13px;margin-bottom:8px">Choices — people tap one, and you see who picked what</div>${opts}
      ${(window._npOpts||2)<6?`<button class="btn" style="width:auto;padding:4px 11px;font-size:12.5px" onclick="npPollAdd()">Add a choice</button>`:''}</div>`;
  }
  if(t.must){
    h+=`<div style="margin-top:9px;border:1px solid #F0D98A;background:#FFF7E0;border-radius:12px;padding:11px 13px;font-size:13px;line-height:1.55;color:#8A5A00">
      Everyone this reaches has to tap <b>Got it</b>. You'll see who hasn't, and you can remind just them.</div>`;
  }
  if(t.aud){
    const a=window._npAud||{pos:[],skills:[],names:[]};
    const pill=function(grp,v){ const on=(a[grp]||[]).indexOf(v)>=0; return `<button onclick="npAud('${grp}','${String(v).replace(/'/g,"\\'")}')" style="border:1px solid ${on?'var(--brand)':'var(--line2)'};background:${on?'var(--brand-soft)':'var(--card)'};color:${on?'var(--brand)':'var(--ink)'};border-radius:999px;padding:5px 11px;font-size:12.5px;font-weight:600;cursor:pointer;font-family:inherit">${esc(v)}</button>`; };
    const pos=_rosterPositions(), sk=_rosterSkills();
    const n=_audPeople(_audEmpty(a)?null:a).length;
    h+=`<div style="margin-top:9px;border:1px solid var(--line2);border-radius:12px;padding:12px 13px">
      <div style="font-weight:700;font-size:13px;margin-bottom:7px">Who it reaches <span class="faint" style="font-weight:600">— ${n} ${n===1?'person':'people'}</span></div>
      ${pos.length?`<div class="faint" style="font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;font-weight:800;margin-bottom:6px">Position</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">${pos.map(function(p){return pill('pos',p);}).join('')}</div>`:''}
      ${sk.length?`<div class="faint" style="font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;font-weight:800;margin-bottom:6px">Trained on</div><div class="row" style="gap:6px;flex-wrap:wrap">${sk.map(function(s){return pill('skills',s);}).join('')}</div>`:''}
      <div class="faint" style="font-size:12px;margin-top:9px">Pick nothing and it reaches the whole team. Leaders always see every post.</div></div>`;
  }
  box.innerHTML=h;
}
window.npPollAdd=function(){ _npGrabOpts(); window._npOpts=Math.min(6,(window._npOpts||2)+1); npPanels(); };
window.npAud=function(grp,v){ const a=window._npAud||(window._npAud={pos:[],skills:[],names:[]}); const arr=a[grp]||(a[grp]=[]); const i=arr.indexOf(v); if(i>=0)arr.splice(i,1); else arr.push(v); npPanels(); };
// Writes whatever the composer's tools were set to, for a post that now has an id.
async function savePostExtras(pid){
  const t=window._npTools||{}; const jobs=[];
  if(t.poll){
    const opts=[]; for(let i=0;i<(window._npOpts||2);i++){ const e=document.getElementById('npo'+i); const v=e?(e.value||'').trim():''; if(v)opts.push(v.slice(0,80)); }
    if(opts.length>=2) jobs.push(sb.from('day_items').insert({kind:'poll',title:String(pid),on_date:null,detail:JSON.stringify({opts}),created_by:state.user.id}));
  }
  if(t.must){
    jobs.push(sb.from('day_items').insert({kind:'mustread',title:String(pid),on_date:null,detail:JSON.stringify({by:_meRoster(),at:new Date().toISOString()}),created_by:state.user.id}));
    /* If it has to be confirmed, it has to reach them -- an unread badge is not enough. */
    const _a=window._npAud||{}; const _who=_audPeople(_audEmpty(_a)?null:_a);
    const _ta=document.getElementById('np'); const _b=_ta?String(_ta.value||'').trim().slice(0,160):'';
    jobs.push(notify({title:'Please read and confirm', body:_b, who:_who, act:"go('community')", urgent:true}));
  }
  if(t.aud){ const a=window._npAud||{}; if(!_audEmpty(a)) jobs.push(sb.from('day_items').insert({kind:'postaud',title:String(pid),on_date:null,detail:JSON.stringify({pos:a.pos||[],skills:a.skills||[],names:a.names||[]}),created_by:state.user.id})); }
  if(jobs.length) await Promise.all(jobs);
}

/* ---- quiet hours ----
   Practice mode silences the whole restaurant while Jason rehearses. This is the other
   half: one person saying "not overnight". Held, never dropped -- anything that arrives
   inside the window appears the moment the window ends, and a leader chasing a
   confirmation goes through regardless. */
window.myQuiet=function(name){
  const pr=(typeof profileOf==='function')?(profileOf(name||_meRoster())||{}):{};
  return {on:!!pr.qhOn, from:pr.qhFrom||'22:00', to:pr.qhTo||'07:00'};
};
function _hm(s){ const m=String(s||'').match(/^(\d{1,2}):(\d{2})/); return m?(+m[1])*60+(+m[2]):null; }
window._inQuietNow=function(q,now){
  if(!q||!q.on) return false;
  const f=_hm(q.from), t=_hm(q.to); if(f==null||t==null) return false;
  const d=now||new Date(), n=d.getHours()*60+d.getMinutes();
  return (f<=t) ? (n>=f && n<t) : (n>=f || n<t);
};
// The start of the stretch of quiet we are inside right now — anything newer than this waits.
window._quietSince=function(q,now){
  const d=now||new Date(), f=_hm(q.from); if(f==null) return null;
  const s=new Date(d); s.setHours(Math.floor(f/60), f%60, 0, 0);
  if(s>d) s.setDate(s.getDate()-1);
  return s;
};
window.quietHours=function(){
  const q=window.myQuiet();
  let m=document.getElementById('qhm');
  if(!m){ m=document.createElement('div'); m.id='qhm'; m.style.cssText='position:fixed;inset:0;background:rgba(16,24,40,.5);z-index:9999;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:22px'; m.onclick=function(e){ if(e.target===m) m.remove(); }; document.body.appendChild(m); }
  m.innerHTML=`<div style="background:var(--card);width:100%;max-width:420px;border-radius:12px;padding:20px">
    <div class="row" style="align-items:center;margin-bottom:6px"><b style="font-size:16px">Quiet hours</b>
      <button class="btn" style="width:auto;margin-left:auto;padding:4px 10px" onclick="document.getElementById('qhm').remove()">Close</button></div>
    <div class="muted" style="font-size:13.5px;line-height:1.55;margin-bottom:13px">Your phone stays quiet between these times. Nothing is lost — anything sent while you're quiet shows up the moment the window ends. A leader asking you to confirm something still gets through.</div>
    <label style="display:flex;align-items:center;gap:9px;cursor:pointer;margin-bottom:12px;font-size:14px;font-weight:600">
      <input type="checkbox" id="qhOn" ${q.on?'checked':''}/> Hold messages overnight</label>
    <div class="row" style="gap:10px">
      <div style="flex:1"><div class="faint" style="font-size:12px;margin-bottom:4px">From</div><input type="time" id="qhFrom" value="${esc(q.from)}" style="width:100%"/></div>
      <div style="flex:1"><div class="faint" style="font-size:12px;margin-bottom:4px">Until</div><input type="time" id="qhTo" value="${esc(q.to)}" style="width:100%"/></div>
    </div>
    <button class="btn pri" style="width:auto;margin-top:14px" onclick="saveQuietHours()">Save</button></div>`;
};
window.saveQuietHours=async function(){
  const me=_meRoster();
  if(!me){ alert('We could not tell which roster name is yours, so this has nowhere to save.'); return; }
  const on=!!(document.getElementById('qhOn')||{}).checked;
  const from=((document.getElementById('qhFrom')||{}).value)||'22:00';
  const to=((document.getElementById('qhTo')||{}).value)||'07:00';
  if(!window._profiles) await loadProfiles();
  const d=window._profiles[me]||(window._profiles[me]={});
  d.qhOn=on; d.qhFrom=from; d.qhTo=to;
  _saveProfileNow(me);
  const el=document.getElementById('qhm'); if(el) el.remove();
  const b=document.getElementById('qhBtn'); if(b) b.innerHTML=`<i class="ti ti-moon" style="font-size:14px"></i> ${on?esc(from)+'–'+esc(to):'Quiet hours'}`;
};

/* ---------- @ someone ----------
   Recognizing a teammate was a dropdown under the message box: a second, separate way to
   say a thing you were already about to type. Two places to do one job is exactly what
   Jason keeps catching. Typing @ is what everyone already does in every other app, so it
   is now the only way -- and it does more than the dropdown did, because it also reaches
   the person, not just decorates the post. */
function mentionNames(){
  return Object.keys(window._posMap||{}).filter(function(n){ return n && !isArchived(n); });
}
function _mentionTokens(){
  const all=mentionNames();
  const first={}; all.forEach(function(n){ const f=String(n).split(/\s+/)[0]; (first[f]=first[f]||[]).push(n); });
  const toks=all.slice();
  Object.keys(first).forEach(function(f){ if(first[f].length===1 && toks.indexOf(f)<0) toks.push(f); }); // a first name only counts when it belongs to one person
  return {toks:toks.sort(function(a,b){ return b.length-a.length; }), first:first};
}
// Who a message actually names, resolved back to full roster names.
function mentionResolve(body){
  const b=String(body||''); const t=_mentionTokens(); const out=[];
  t.toks.forEach(function(tok){
    if(!new RegExp('@'+escapeRe(tok)+'(?![A-Za-z])').test(b)) return;
    const full=(t.first[tok]&&t.first[tok].length===1)?t.first[tok][0]:tok;
    if(out.indexOf(full)<0) out.push(full);
  });
  return out;
}
/* One pass, longest name first -- replacing name by name would find "@Riley" again inside
   the "@Riley Mannix" it had just written. */
function linkifyBody(s){
  let h=esc(s||'');
  const t=_mentionTokens();
  if(t.toks.length){
    const re=new RegExp('@('+t.toks.map(escapeRe).join('|')+')(?![A-Za-z])','g');
    h=h.replace(re, function(m,n){ return '<span style="color:var(--brand);font-weight:700;background:var(--brand-soft);border-radius:5px;padding:0 3px">@'+n+'</span>'; });
  }
  return h.replace(/(^|\s)(#[A-Za-z0-9_]{1,30})/g, function(m,pre,tag){ return pre+'<span style="color:var(--brand);cursor:pointer;font-weight:600" onclick="filterTag(\''+tag.toLowerCase().replace(/'/g,'')+'\')">'+tag+'</span>'; });
}
window.npKey=function(){
  const ta=document.getElementById('np'), box=document.getElementById('npMention');
  if(!ta||!box) return;
  const before=ta.value.slice(0, ta.selectionStart||0);
  const m=before.match(/@([A-Za-z]*)$/);
  if(!m){ box.style.display='none'; box.innerHTML=''; return; }
  const q=(m[1]||'').toLowerCase();
  const hits=mentionNames().filter(function(n){
    if(!q) return true;
    return String(n).toLowerCase().split(/\s+/).some(function(w){ return w.indexOf(q)===0; });
  }).slice(0,6);
  if(!hits.length){ box.style.display='none'; box.innerHTML=''; return; }
  box.style.display='block';
  box.innerHTML=hits.map(function(n){ return `<button type="button" onclick="npPick('${String(n).replace(/'/g,"\\'")}')" style="display:block;width:100%;text-align:left;border:none;background:none;padding:7px 11px;font-size:14px;font-family:inherit;cursor:pointer;color:var(--ink)">${esc(n)} <span class="faint" style="font-size:12px">${esc(posOf(n))}</span></button>`; }).join('');
};
window.npPick=function(n){
  const ta=document.getElementById('np'), box=document.getElementById('npMention');
  if(!ta) return;
  const pos=ta.selectionStart||0, after=ta.value.slice(pos);
  const before=ta.value.slice(0,pos).replace(/@([A-Za-z]*)$/, '@'+n+' ');
  ta.value=before+after;
  if(box){ box.style.display='none'; box.innerHTML=''; }
  ta.focus(); try{ ta.setSelectionRange(before.length, before.length); }catch(e){}
};
// Tells the people a message names. Never yourself.
async function notifyMentions(body, where){
  const me=_meRoster(), from=(state.profile&&state.profile.name)||'';
  let who=mentionResolve(body).filter(function(n){ return n!==me && n!==from; });
  if(!who.length) return;
  where=where||{}; const ch=where.ch||state.ctx.ch||'announcements';
  /* A mention used to send the first 160 characters to whoever was named -- including
     a team member named in the leadership channel, in a message about them. */
  let open=false; try{ const cc=effectiveChannels().find(function(x){ return x.id===ch; }); open=!!(cc && !cc.hidden && cc.memberVisible); }catch(e){}
  if(!open){ const L={'Owner':1,'GM':1,'General Manager':1,'Manager':1,'Supervisor':1}; const pm=window._posMap||{}; who=who.filter(function(n){ return L[pm[n]]; }); if(!who.length) return; }
  const text=where.aud ? 'Open Messages to read it.' : String(body||'').slice(0,160);
  await notify({title:(from||'Someone')+' mentioned you', body:text, who:who, act:"go('community',{ch:'"+String(ch).replace(/[^a-zA-Z0-9_-]/g,'')+"'})"});
}

/* ---------- Voice messages ----------
   The one feature people name first when they say what they love about WhatsApp, and the
   one that fits a kitchen best: hands are wet, hands are full, and a closing note that
   takes four minutes to type takes twenty seconds to say. It rides on the same upload and
   the same storage as a photo, so nothing new has to be true for it to work. */
function _recMime(){
  const c=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/aac'];
  for(let i=0;i<c.length;i++){ try{ if(window.MediaRecorder && MediaRecorder.isTypeSupported(c[i])) return c[i]; }catch(e){} }
  return '';
}
function _recSecs(){ return Math.max(0, Math.round((Date.now()-(window._recStart||Date.now()))/1000)); }
function _mmss(t){ const m=Math.floor(t/60), s=t%60; return m+':'+(s<10?'0':'')+s; }
function _voiceUI(){
  const pv=document.getElementById('npprev'); if(!pv) return;
  pv.innerHTML=`<div class="row" style="gap:10px;align-items:center;border:1px solid #E5B4B4;background:#FDF1F1;border-radius:12px;padding:10px 13px">
    <span style="width:11px;height:11px;border-radius:50%;background:#C0392B;flex-shrink:0"></span>
    <span id="recT" style="font-weight:800;font-size:14px;color:#8A1C1C;font-variant-numeric:tabular-nums">${_mmss(_recSecs())}</span>
    <span class="faint" style="font-size:12.5px">Recording — up to 3 minutes</span>
    <button class="btn pri" style="width:auto;margin-left:auto;padding:5px 13px;font-size:13px" onclick="voiceStop()">Stop</button>
    <button class="btn" style="width:auto;padding:5px 11px;font-size:13px" onclick="voiceCancel()">Cancel</button></div>`;
}
function _voicePreview(f, secs){
  const pv=document.getElementById('npprev'); if(!pv) return;
  const url=URL.createObjectURL(f);
  pv.innerHTML=`<div style="border:1px solid var(--line2);border-radius:12px;padding:10px 13px">
    <div class="row" style="gap:9px;align-items:center;margin-bottom:7px">
      <i class="ti ti-microphone" style="color:var(--brand);font-size:16px"></i>
      <span style="font-weight:700;font-size:13.5px">Voice message${secs?' · '+_mmss(secs):''}</span>
      <span style="color:var(--brand);cursor:pointer;font-size:12.5px;font-weight:700;margin-left:auto" onclick="clearMedia()">Remove</span></div>
    <audio controls src="${url}" style="width:100%"></audio></div>`;
}
window.voiceStart=async function(){
  if(window._rec || window._recStarting){ return; }
  window._recStarting=true; setTimeout(function(){ window._recStarting=false; }, 4000);
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder){
    alert('This browser cannot record audio. You can still attach a photo or a video.'); return;
  }
  let stream;
  try{ stream=await navigator.mediaDevices.getUserMedia({audio:true}); }
  catch(e){ alert('We could not reach the microphone. Allow this site to use it, then try again.'); return; }
  const mime=_recMime();
  let mr;
  try{ mr=new MediaRecorder(stream, mime?{mimeType:mime}:undefined); }
  catch(e){ try{ stream.getTracks().forEach(function(t){t.stop();}); }catch(e2){} alert('This browser cannot record audio. You can still attach a photo or a video.'); return; }
  window._recChunks=[];
  mr.ondataavailable=function(e){ if(e.data && e.data.size) window._recChunks.push(e.data); };
  mr.onstop=function(){
    try{ stream.getTracks().forEach(function(t){ t.stop(); }); }catch(e){}
    clearInterval(window._recTimer); clearTimeout(window._recMax);
    const secs=_recSecs(); const cancelled=window._recCancel; window._recCancel=false; window._rec=null;
    if(cancelled){ clearMedia(); return; }
    const type=mr.mimeType||mime||'audio/webm';
    const ext=(type.indexOf('mp4')>=0||type.indexOf('aac')>=0)?'m4a':'webm';
    const blob=new Blob(window._recChunks||[], {type:type});
    if(!blob.size){ clearMedia(); alert('Nothing was recorded. Try once more.'); return; }
    const f=new File([blob], 'voice-'+Date.now()+'.'+ext, {type:type});
    window._npmedia=f; _voicePreview(f, secs);
  };
  try{ mr.start(); }catch(e){ try{ stream.getTracks().forEach(function(t){t.stop();}); }catch(e2){} alert('Recording would not start.'); return; }
  window._rec=mr; window._recStart=Date.now(); window._recCancel=false;
  _voiceUI();
  window._recTimer=setInterval(function(){ const t=document.getElementById('recT'); if(t) t.textContent=_mmss(_recSecs()); else _voiceUI(); }, 250);
  window._recMax=setTimeout(function(){ if(window._rec) window.voiceStop(); }, 180000);
};
window.voiceStop=function(){ const mr=window._rec; if(!mr) return; try{ mr.stop(); }catch(e){ window._rec=null; clearInterval(window._recTimer); } };
window.voiceCancel=function(){ const mr=window._rec; if(!mr){ clearMedia(); return; } window._recCancel=true; try{ mr.stop(); }catch(e){ window._rec=null; clearInterval(window._recTimer); clearMedia(); } };
// A voice note is played, not looked at.
function mediaBlock(p, small){
  if(!p.media_url) return '';
  if(p.media_type==='audio') return `<div style="margin-top:11px;border:1px solid var(--line2);border-radius:12px;padding:10px 13px;display:flex;align-items:center;gap:10px">
    <i class="ti ti-microphone" style="color:var(--brand);font-size:17px;flex-shrink:0"></i>
    <audio controls preload="none" src="${p.media_url}" style="flex:1;min-width:0"></audio></div>`;
  if(p.media_type==='video') return `<video src="${p.media_url}" controls playsinline style="width:100%;max-height:${small?240:420}px;margin-top:11px;border-radius:12px;background:#000"></video>`;
  return `<img src="${p.media_url}" loading="lazy" style="width:100%;margin-top:11px;border-radius:12px;display:block"/>`;
}

/* ---------- Quote a message when you answer it ----------
   The half of threading people actually like: the answer carries the question with it, in
   the same room, so nobody has to open a separate place to find out what "yes" meant.
   Threads themselves are the part Slack's own testing found people did not understand. */
window._quoteFor={};
function _quoteText(t){ t=String(t||'').replace(/\s+/g,' ').trim(); return t.length>150?t.slice(0,150)+'…':t; }
window.quotePost=function(pid){
  const p=(state.community.posts||[]).find(function(x){ return x.id===pid; }); if(!p) return;
  window._quoteFor[pid]={author:p.author_name||'', text:_quoteText(p.body)||(p.media_type==='audio'?'Voice message':'Attachment'), cid:null};
  _renderQuoteBar(pid);
};
window.quoteComment=function(pid,cid){
  const c=(state.community.comments||[]).find(function(x){ return x.id===cid; }); if(!c) return;
  window._quoteFor[pid]={author:c.author_name||'', text:_quoteText(c.body), cid:cid};
  _renderQuoteBar(pid);
};
window.quoteClear=function(pid){ delete window._quoteFor[pid]; _renderQuoteBar(pid); };
function _renderQuoteBar(pid){
  const bar=document.getElementById('qb'+pid); if(!bar) return;
  const q=window._quoteFor[pid];
  if(!q){ bar.innerHTML=''; bar.style.display='none'; return; }
  bar.style.display='block';
  bar.innerHTML=`<div style="display:flex;gap:9px;align-items:flex-start;border-left:3px solid var(--brand);background:var(--brand-soft);border-radius:0 8px 8px 0;padding:7px 11px;margin-bottom:7px">
    <div style="flex:1;min-width:0">
      <div style="font-weight:700;font-size:12.5px;color:var(--brand)">Replying to ${esc(q.author||'this message')}</div>
      <div class="muted" style="font-size:13px;line-height:1.45;overflow:hidden">${esc(q.text)}</div></div>
    <button onclick="quoteClear(${pid})" title="Don't quote it" style="border:none;background:none;color:var(--muted);cursor:pointer;font-size:16px;line-height:1">×</button></div>`;
  const inp=document.getElementById('rc'+pid); if(inp) inp.focus();
}
function quotedBlock(cid){
  const q=(_cmeta().quotes||{})[String(cid)]; if(!q) return '';
  return `<div style="border-left:3px solid var(--line2);padding:2px 0 2px 9px;margin:0 0 4px">
    <div style="font-size:12px;font-weight:700;color:var(--muted)">${esc(q.author||'')}</div>
    <div class="faint" style="font-size:12.5px;line-height:1.4">${esc(q.text||'')}</div></div>`;
}
window.chanMore=function(){ window._chanMore=!window._chanMore; window._comRedraw(); };
