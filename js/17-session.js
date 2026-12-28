/* Ernest Lab · js/17-session.js · the session: kept in this browser through a reload, and saved to / opened from one file.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Session (v1.11) ----------------
   A session = the original files (untouched copies), each one's Development, EXR layer and frame rate, and the look with its
   LUT. Two places for it:
   · This browser's own storage (IndexedDB), written by itself shortly after every change. After a reload it comes back at
     once; when the app is opened again it asks: go on, or start clean. (A page can't ask while it is being closed: browsers
     only allow their own fixed "Leave site?" there, without a choice.) Clear session empties it. Nothing is uploaded.
   · A .ernestlab file: a plain, uncompressed zip with session.json and the original files, so the images and videos can
     also be taken out with any zip tool. Files are streamed, never held in memory whole. */
const SESS_FORMAT=1, SESS_CAP=matchMedia("(pointer: coarse)").matches ? 5e8 : 2e9;   /* most this browser keeps, bytes */
const isSessionFile=f=>/\.ernestlab(\.zip)?$/i.test(f.name);
let sessOn=false, sessMine=false, sessAsking=false,   /* sessMine: this tab holds the storage */
  sessWhy="", sessT=0, sessBusy=false, sessAgain=false, sessCopying=false, sessGen=0;
const sessStored=new Map();    /* sid → bytes, files already copied into the storage */
const sessWaiting=new Map();   /* sid → record of an item whose file isn't loaded: too big to keep, unreadable, or stopped */
const sessFiles=it=>it.seq?it.frames:[it.file], sessBytes=fs=>fs.reduce((a,f)=>a+f.size,0);
const mb=n=>n>=1e9?(n/1e9).toFixed(1)+" GB":Math.max(1,Math.round(n/1e6))+" MB";
const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
let sessLook0="";
const sessReal=()=>items.filter(it=>!it.sample), sessTouched=()=>lutData!==null || histLook(histSnap())!==sessLook0;

/* ---- what is written ---- */
function sessRec(it){ if (!it.sid) it.sid=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)); const fs=sessFiles(it);
  return {sid:it.sid, name:it.name, dev:Object.assign({},it.dev||DEV0), layer:it.layer??null, fps:it.seq?it.fps:0, seq:!!it.seq, files:fs.map(f=>({name:f.name,size:f.size,type:f.type}))}; }
function sessState(){ const s=histSnap(); return {type:"session", format:SESS_FORMAT, app:"Ernest Lab", appVersion:APP_VERSION, saved:Date.now(), cur:items[cur]&&items[cur].sid||null,
  look:{base:s.base, mix:s.mix, name:s.name, vals:Object.assign({},s.vals), grain:s.grain, off:s.off}, lut:lutData?{name:lut,size:lutSize}:null, items:sessReal().map(sessRec)}; }
/* ---- what is read back: a file can come from anyone, so only known settings with sane values get in ---- */
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function cleanLook(v){ const o=Object.assign({},DEF); if (v) for (const k in DEF) if ((typeof v[k]==="number"&&isFinite(v[k])&&typeof DEF[k]==="number")||okStr(k,v[k])) o[k]=v[k]; return o; }
function cleanDev(d){ const o=Object.assign({},DEV0); if (!d||typeof d!=="object") return o;
  for (const p of DEV_PARAMS) if (typeof d[p[0]]==="number" && isFinite(d[p[0]])) o[p[0]]=d[p[0]];
  if (FORMATS.some(f=>f[0]===d.fmt)) o.fmt=d.fmt; if (["auto","land","port"].includes(d.orient)) o.orient=d.orient; if ([EXR_CS,VCS,SCS].some(t=>own(t,d.inCS))) o.inCS=d.inCS; if (own(RAW_HL,d.rawHL)) o.rawHL=+d.rawHL;
  const c=cleanPts(d.curve); if (d.profile==="flat") o.profile="flat"; else if (d.profile==="custom"&&c){ o.profile="custom"; o.curve=c; o.curveName=typeof d.curveName==="string"?d.curveName.slice(0,60):null; }
  return o; }

/* ---- opening the files again ---- */
async function sessOpenItem(rec,files){
  if (!rec.seq) return openerFor(files[0])(files[0]);
  const m=files.map(f=>f.name.match(SEQ_RE)); if (m.some(x=>!x)) throw new Error("not an image sequence");
  return seqProbe({prefix:m[0][1], ext:m[0][3].toLowerCase(), frames:files.map((f,i)=>({n:parseInt(m[i][2],10),digits:m[i][2].length,f}))}); }
function sessGive(it,rec){ it.dev=cleanDev(rec.dev); if (it.exr||it.kind==="exr"){ if (typeof rec.layer==="string"&&it.info&&(it.info.layers||[]).includes(rec.layer)) it.layer=rec.layer; } if (it.seq&&rec.fps>0&&rec.fps<=240) setSeqFps(it,rec.fps);
  if (it.dev.inCS!=="auto") inCsThumb(it); }
/* replace what is open by a session: files(rec) → its files, or null when they weren't kept */
async function sessLoad(st,files,lutF32){
  return withLock(async()=>{
    const box=$("vExp"), T=$("vExpT"), bar=$("vExpBar"); T.textContent="Opening your session…"; bar.style.width="0%"; box.hidden=false; let stop=false; vidConv={cancel(){ stop=true; }};
    const failed=[];
    try{
      for (const it of items.splice(0)) releaseItem(it); srcItem=null; srcReq++; cur=-1; sessWaiting.clear();
      const L=(Array.isArray(st.items)?st.items:[]).filter(r=>r&&Array.isArray(r.files)&&r.files.length); let k=0;
      for (const rec of L){ T.textContent=`Opening ${String(rec.name).slice(0,60)}  ·  ${++k} / ${L.length}`; bar.style.width=Math.round((k-1)/L.length*100)+"%";
        let fs=null; if (!stop) try{ fs=await files(rec); }catch(e){ console.error(e); }
        if (!fs){ sessWaiting.set(rec.sid,rec); continue; }
        try{ const it=await sessOpenItem(rec,fs); it.sid=rec.sid; if (typeof rec.name==="string" && !it.seq) it.name=rec.name.slice(0,200); sessGive(it,rec); items.push(it); }
        catch(e){ console.error(e); failed.push(rec.name); sessWaiting.set(rec.sid,rec); } }
      if (!items.length) await makeSample();
      /* the look: through the same door as undo. A saved look of the same name with other values keeps its own name */
      const l=st.look||{}, vals=cleanLook(l.vals); let name=typeof l.name==="string"&&l.name&&l.name!=="__proto__"?l.name.slice(0,80):DEFAULT_LOOK;
      if (!PRESETS[name] && userLooks[name] && JSON.stringify(cleanLook(userLooks[name]))!==JSON.stringify(vals)) name+=" (session)";
      const lu=st.lut&&lutF32&&st.lut.size>1&&st.lut.size<=129&&lutF32.length===st.lut.size**3*3 ? {name:String(st.lut.name||"LUT").slice(0,120),size:st.lut.size} : null;
      histApply({base:cleanLook(l.base), mix:typeof l.mix==="number"?Math.min(1,Math.max(0,l.mix)):1, name, vals, menu:(PRESETS[name]?"p:":"u:")+name, grain:typeof l.grain==="string"&&own(GRAIN_STOCKS,l.grain)?l.grain:"",
        off:Array.isArray(l.off)?l.off.filter(id=>own(bypassEls,id)):[], lut:lu&&lu.name, lutData:lu?lutF32:null, lutSize:lu?lu.size:2, lutNote:lu?lutNoteFor(lu.name,lu.size):LUT_NOTE0, items:new Map()});
      cur=-1; await select(Math.max(0,items.findIndex(it=>it.sid&&it.sid===st.cur))); histReset();
      const miss=[...sessWaiting.values()].map(r=>r.name);
      if (stop) toast(`Stopped. ${plural(miss.length,"file")} not opened, still kept: reload the page to try again.`,6000);
      else if (miss.length) toast(`Session open, without ${miss.join(", ").slice(0,110)}${failed.length?" (couldn't be read)":": too big to keep here"}. Add ${miss.length===1?"it":"them"} again and the settings come back.`,8000);
      else toast(`Session open: ${plural(sessReal().length,"file")}.`);
      return true;
    } finally{ vidConv=null; box.hidden=true; if (!items.length) await makeSample(); }
  }); }
/* a file that was missing is added again: give it its settings */
function sessMatch(it){ const fs=sessFiles(it); for (const [sid,r] of sessWaiting) if (r.files.length===fs.length && r.files[0].name===fs[0].name && r.files[0].size===fs[0].size){ sessWaiting.delete(sid); sessGive(it,r); toast(`${it.name} is back with its settings.`,2600); return; } }

/* ---- this browser's storage ---- */
let sessDB=null;
const idbReq=r=>new Promise((res,rej)=>{ r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
function idb(){ return sessDB||(sessDB=new Promise((res,rej)=>{ const r=indexedDB.open("ernestlab-session",1); r.onupgradeneeded=()=>{ r.result.createObjectStore("state"); r.result.createObjectStore("files"); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onblocked=()=>rej(new Error("blocked")); })); }
async function idbDo(stores,mode,fn){ const db=await idb(), tx=db.transaction(stores,mode); const done=new Promise((res,rej)=>{ tx.oncomplete=()=>res(); tx.onabort=()=>rej(tx.error||new Error("storage aborted")); tx.onerror=()=>rej(tx.error); }); done.catch(()=>{}); const v=await fn(tx); await done; return v; }
const sessPutState=st=>idbDo(["state"],"readwrite",tx=>idbReq(tx.objectStore("state").put(st,"current")));
function sessTick(){ if (!sessOn) return; clearTimeout(sessT); sessT=setTimeout(sessSave,700); }
async function sessSave(){
  clearTimeout(sessT); sessT=0; if (!sessOn) return; if (exporting||adding){ sessTick(); return; } if (sessBusy){ sessAgain=true; return; }
  sessBusy=true; const gen=sessGen, gone=()=>gen!==sessGen;
  try{
    const list=sessReal();
    if (!list.length && !sessWaiting.size && !sessTouched()){ await sessWipe(); return; }
    const write=()=>{ const st=sessState(); st.lutData=lutData; for (const r of st.items) r.stored=sessStored.has(r.sid); st.items.push(...[...sessWaiting.values()].map(r=>Object.assign({},r,{stored:sessStored.has(r.sid)}))); return sessPutState(st); };
    for (const it of list) if (!it.sid) sessRec(it);
    /* what is no longer in the strip goes first, then the new files, one by one */
    const keep=new Set([...list.map(it=>it.sid),...sessWaiting.keys()]);
    await write(); if (gone()) return;
    for (const sid of [...sessStored.keys()]) if (!keep.has(sid)){ await idbDo(["files"],"readwrite",tx=>idbReq(tx.objectStore("files").delete(sid))); sessStored.delete(sid); for (const it of list) delete it.sessNo; }   /* room again: try what didn't fit */
    let used=[...sessStored.values()].reduce((a,b)=>a+b,0);
    for (const it of list){ if (gone()) return; if (sessStored.has(it.sid)||it.sessNo||!items.includes(it)) continue; const fs=sessFiles(it), n=sessBytes(fs);
      if (used+n>SESS_CAP){ it.sessNo="big"; continue; }
      sessCopying=true; sessNote();
      try{ await idbDo(["files"],"readwrite",tx=>idbReq(tx.objectStore("files").put(fs.map(f=>({name:f.name,type:f.type,blob:f})),it.sid)));
        if (gone()){ await sessWipe(); return; } sessStored.set(it.sid,n); used+=n; await write(); }
      catch(e){ console.warn("session: not kept",it.name,e); it.sessNo=e&&e.name==="QuotaExceededError"?"full":"error"; } }
    if (!sessAsked && list.length){ sessAsked=true; if (navigator.storage&&navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(()=>{}); }   /* lasting storage; Firefox would interrupt with a question */
  }catch(e){ console.warn("session storage:",e); sessOn=false; sessWhy="This browser doesn't let Ernest Lab keep the session (a private window?). Save it as a file instead."; }
  finally{ sessBusy=false; sessCopying=false; sessNote(); if (sessAgain){ sessAgain=false; sessTick(); } } }
let sessAsked=false;
async function sessWipe(){ sessStored.clear(); await idbDo(["state","files"],"readwrite",tx=>{ tx.objectStore("files").clear(); return idbReq(tx.objectStore("state").clear()); }); }
function sessForget(){ sessGen++; sessWaiting.clear(); clearTimeout(sessT); if (sessMine) return sessWipe().catch(e=>console.warn("session:",e)); }
function sessNote(){ const real=sessReal(), kept=real.filter(it=>sessStored.has(it.sid)), no=real.filter(it=>it.sessNo).concat([...sessWaiting.values()]), n=[...sessStored.values()].reduce((a,b)=>a+b,0);
  $("sessNote").textContent = !sessOn ? sessWhy : sessCopying ? `Keeping your files in this browser… ${kept.length} / ${real.length}`
    : (kept.length ? `Kept in this browser, on this device: ${plural(kept.length,"file")}, ${mb(n)}, with all settings. A reload brings them back; Clear session removes them.` : "Your images, videos and settings are kept in this browser, on this device, until you clear the session. Nothing is uploaded.")
      + (no.length ? ` Only the settings are kept for ${no.map(x=>x.name).join(", ").slice(0,120)} (${mb(SESS_CAP)} is the most kept here): use Save session for everything.` : ""); }

/* ---- a question of our own (two buttons) ---- */
function sessAsk(title,text,yes,no){ return new Promise(res=>{ const m=$("sessModal"); $("sessTitle").textContent=title; $("sessText").textContent=text; $("sessYes").textContent=yes; $("sessNo").textContent=no; m.classList.add("open"); $("sessYes").focus();
  const end=v=>{ m.classList.remove("open"); $("sessYes").onclick=$("sessNo").onclick=null; res(v); }; $("sessYes").onclick=()=>end(true); $("sessNo").onclick=()=>end(false); }); }
addEventListener("keydown",ev=>{ if (ev.key==="Escape" && $("sessModal").classList.contains("open")){ ev.stopPropagation(); ev.preventDefault(); } },true);   /* it needs an answer */

/* ---- start: is there a session from last time? ---- */
/* one tab keeps the session; a second one open at the same time would overwrite it */
async function sessOwn(){ if (!navigator.locks) return true;
  for (let i=0;i<5;i++){ const ok=await new Promise(res=>{ navigator.locks.request("ernestlab-session",{ifAvailable:true},l=>{ res(!!l); return l?new Promise(()=>{}):undefined; }).catch(()=>res(true)); }); if (ok) return true; await new Promise(r=>setTimeout(r,250)); }   /* after a reload the old page lets go a moment later */
  return false; }
const sessReady=(async function sessStart(){
  await booted; sessLook0=histLook(histSnap()); sessWhy="Looking for your last session…"; let st=null;
  try{
    if (!window.indexedDB) throw new Error("no IndexedDB");
    if (!(await sessOwn())){ sessWhy="Ernest Lab is open in another tab, which keeps the session. This tab isn't kept: use Save session."; sessNote(); return; }
    sessMine=true; st=await idbDo(["state"],"readonly",tx=>idbReq(tx.objectStore("state").get("current")));
    if (st && st.type==="session" && st.format<=SESS_FORMAT){
      const L=st.items||[], nav=(performance.getEntriesByType("navigation")[0]||{}).type; let go=nav==="reload"||nav==="back_forward"||!!document.wasDiscarded;
      if (!go){ sessAsking=true; const d=new Date(st.saved), today=d.toDateString()===new Date().toDateString();
        const kept=L.filter(r=>r.stored), n=kept.reduce((a,r)=>a+r.files.reduce((x,f)=>x+f.size,0),0);
        go=await sessAsk("Welcome back",`Your last session is still here: ${L.length?`${plural(L.length,"file")}${n?` (${mb(n)})`:""}, `:""}look ${st.look.name}, from ${today?"today":d.toLocaleDateString([], {day:"numeric",month:"long"})} at ${d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}. Go on with it, or start clean? Starting clean deletes it from this browser; your own files aren't touched.`,"Go on","Start clean"); }
      if (go){ for (const r of L) if (r.stored) sessStored.set(r.sid,r.files.reduce((a,f)=>a+f.size,0));
        await sessLoad(st,async r=>{ if (!r.stored) return null; const v=await idbDo(["files"],"readonly",tx=>idbReq(tx.objectStore("files").get(r.sid))); return v?v.map(f=>new File([f.blob],f.name,{type:f.type})):null; }, st.lutData instanceof Float32Array?st.lutData:null); }
      else await sessForget();
      sessAsking=false;
    } else if (st) await sessForget();
    sessOn=true; sessWhy=""; sessNote(); sessTick();
  }catch(e){ sessAsking=false; console.warn("session:",e); sessWhy="This browser doesn't let Ernest Lab keep the session (a private window?). Save it as a file instead."; sessNote(); }
})();
/* leaving: write the last change now. Only while files are still being written does the browser ask before closing */
document.addEventListener("visibilitychange",()=>{ if (document.visibilityState==="hidden"){ if (histT && !histHeld.size) histCommit(); if (sessT) sessSave(); } });
addEventListener("beforeunload",ev=>{ if (exporting||sessCopying){ ev.preventDefault(); ev.returnValue=""; } });

/* ---- the container: zip, stored, with zip64 where a size or place needs it ---- */
const Z64=0xFFFFFFFF;
async function crcOf(blob,tick){ let c=0xFFFFFFFF, n=0; const rd=blob.stream().getReader(); for (;;){ const {done,value}=await rd.read(); if (done) break; for (let i=0;i<value.length;i++) c=CRC[(c^value[i])&255]^(c>>>8); n+=value.length; if (tick) await tick(value.length); }
  if (n!==blob.size) throw new Error("the file changed while it was read"); return (c^0xFFFFFFFF)>>>0; }
/* files: [{name, blob, crc}] → one Blob that points at the originals (nothing is copied into memory). lim: test hook for zip64 */
function zipBlob(files,lim=Z64){
  const enc=new TextEncoder(), parts=[], central=[]; let off=0;
  for (const f of files){ const nm=enc.encode(f.name), sz=f.blob.size, big=sz>=lim, far=off>=lim, at=off;
    const lx=big?20:0, h=new DataView(new ArrayBuffer(30+nm.length+lx)); h.setUint32(0,0x04034b50,true); h.setUint16(4,big?45:20,true); h.setUint16(6,0x0800,true); h.setUint16(12,0x21,true); h.setUint32(14,f.crc,true);
    h.setUint32(18,big?Z64:sz,true); h.setUint32(22,big?Z64:sz,true); h.setUint16(26,nm.length,true); h.setUint16(28,lx,true); new Uint8Array(h.buffer).set(nm,30);
    if (big){ const o=30+nm.length; h.setUint16(o,1,true); h.setUint16(o+2,16,true); h.setBigUint64(o+4,BigInt(sz),true); h.setBigUint64(o+12,BigInt(sz),true); }
    parts.push(h.buffer,f.blob); off+=h.byteLength+sz;
    const xs=[...(big?[sz,sz]:[]),...(far?[at]:[])], cx=xs.length?4+xs.length*8:0, c=new DataView(new ArrayBuffer(46+nm.length+cx)); c.setUint32(0,0x02014b50,true); c.setUint16(4,45,true); c.setUint16(6,cx?45:20,true); c.setUint16(8,0x0800,true); c.setUint16(14,0x21,true);
    c.setUint32(16,f.crc,true); c.setUint32(20,big?Z64:sz,true); c.setUint32(24,big?Z64:sz,true); c.setUint16(28,nm.length,true); c.setUint16(30,cx,true); c.setUint32(42,far?Z64:at,true); new Uint8Array(c.buffer).set(nm,46);
    if (cx){ const o=46+nm.length; c.setUint16(o,1,true); c.setUint16(o+2,xs.length*8,true); xs.forEach((v,i)=>c.setBigUint64(o+4+i*8,BigInt(v),true)); }
    central.push(c.buffer); }
  const csz=central.reduce((a,b)=>a+b.byteLength,0), n=files.length, z=off>=lim||csz>=lim||n>=0xFFFF, e=new DataView(new ArrayBuffer((z?76:0)+22)); let o=0;
  if (z){ e.setUint32(0,0x06064b50,true); e.setBigUint64(4,44n,true); e.setUint16(12,45,true); e.setUint16(14,45,true); e.setBigUint64(24,BigInt(n),true); e.setBigUint64(32,BigInt(n),true); e.setBigUint64(40,BigInt(csz),true); e.setBigUint64(48,BigInt(off),true);
    e.setUint32(56,0x07064b50,true); e.setBigUint64(64,BigInt(off+csz),true); e.setUint32(72,1,true); o=76; }
  e.setUint32(o,0x06054b50,true); e.setUint16(o+8,z?0xFFFF:n,true); e.setUint16(o+10,z?0xFFFF:n,true); e.setUint32(o+12,z?Z64:csz,true); e.setUint32(o+16,z?Z64:off,true);
  return new Blob([...parts,...central,e.buffer],{type:"application/octet-stream"}); }
/* → Map(path → Blob slice of the file): nothing is read until it's used */
async function unzip(file){
  const bad=()=>new Error("it isn't an Ernest Lab session, or the file is incomplete"), view=async(a,b)=>new DataView(await file.slice(a,b).arrayBuffer()), big=(v,o)=>Number(v.getBigUint64(o,true));
  const t0=Math.max(0,file.size-65557), t=await view(t0,file.size); let e=t.byteLength-22; while (e>=0 && t.getUint32(e,true)!==0x06054b50) e--; if (e<0) throw bad();
  let n=t.getUint16(e+10,true), csz=t.getUint32(e+12,true), coff=t.getUint32(e+16,true);
  if (n===0xFFFF||csz===Z64||coff===Z64){ const l=await view(t0+e-20,t0+e); if (l.byteLength<20||l.getUint32(0,true)!==0x07064b50) throw bad(); const p=big(l,8), z=await view(p,p+56); if (z.byteLength<56||z.getUint32(0,true)!==0x06064b50) throw bad(); n=big(z,32); csz=big(z,40); coff=big(z,48); }
  if (coff+csz>file.size) throw bad(); const c=await view(coff,coff+csz), out=new Map(), dec=new TextDecoder(); let o=0;
  for (let i=0;i<n;i++){ if (o+46>c.byteLength||c.getUint32(o,true)!==0x02014b50) throw bad(); const m=c.getUint16(o+10,true), nl=c.getUint16(o+28,true), xl=c.getUint16(o+30,true), kl=c.getUint16(o+32,true); let sz=c.getUint32(o+24,true), at=c.getUint32(o+42,true);
    const name=dec.decode(new Uint8Array(c.buffer,o+46,nl)); let x=o+46+nl; const xe=x+xl;
    while (x+4<=xe){ const id=c.getUint16(x,true), len=c.getUint16(x+2,true); if (id===1){ let q=x+4; if (sz===Z64){ sz=big(c,q); q+=16; } if (at===Z64) at=big(c,q); } x+=4+len; }
    if (!name.endsWith("/")){ if (m!==0) throw new Error("it was compressed again by another program"); const h=await view(at,at+30); if (h.byteLength<30||h.getUint32(0,true)!==0x04034b50) throw bad(); const s=at+30+h.getUint16(26,true)+h.getUint16(28,true); if (s+sz>file.size) throw bad(); out.set(name,file.slice(s,s+sz)); }
    o+=46+nl+xl+kl; }
  return out; }

const zipSafe=s=>s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g,"_").replace(/^\.+/,"_").slice(0,120)||"file";
async function saveSession(lim){
  const list=sessReal(); if (!list.length){ toast("Add your images or videos first."); return; }
  const d=new Date(), p=x=>String(x).padStart(2,"0"), name=`Ernest_Lab_${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}.ernestlab`; let fh=null;
  if (window.showSaveFilePicker && !window.claude) try{ fh=await showSaveFilePicker({suggestedName:name,types:[{description:"Ernest Lab session",accept:{"application/x-ernestlab":[".ernestlab"]}}]}); }catch(e){ if (e&&e.name==="AbortError") return; }
  return withLock(async()=>{
    const box=$("vExp"), T=$("vExpT"), bar=$("vExpBar"); let stop=false; T.textContent="Saving the session…"; bar.style.width="0%"; box.hidden=false; vidConv={cancel(){ stop=true; }}; let wr=null;
    try{
      const st=sessState(), files=[], lost=[], total=list.reduce((a,it)=>a+sessBytes(sessFiles(it)),0)||1; let done=0, last=0;
      const tick=async n=>{ done+=n; if (stop) throw Object.assign(new Error("cancelled"),{name:"cancel"}); if (done-last>1.6e7){ last=done; bar.style.width=Math.round(done/total*(fh?60:95))+"%"; await new Promise(r=>setTimeout(r)); } };
      for (let i=0;i<list.length;i++){ const it=list[i], rec=st.items[i], dir="files/"+String(i+1).padStart(3,"0")+(it.seq?"_"+zipSafe(it.name)+"/":"_"), got=[]; T.textContent=`Reading ${it.name}  ·  ${i+1} / ${list.length}`;
        try{ for (const [j,f] of sessFiles(it).entries()){ const path=dir+zipSafe(f.name); rec.files[j].path=path; got.push({name:path,blob:f,crc:await crcOf(f,tick)}); } files.push(...got); }
        catch(e){ if (e.name==="cancel") throw e; console.error(e); lost.push(it.name); rec.files=[]; } }   /* the original was moved or deleted since */
      if (!files.length) throw new Error("None of the files could be read. Were they moved or deleted?");
      st.items=st.items.filter(r=>r.files.length); for (const r of st.items) delete r.sid; st.cur=Math.max(0,list.filter(it=>!lost.includes(it.name)).indexOf(items[cur]));
      const extra=[["session.json",new Blob([JSON.stringify(st,null,1)])]]; if (lutData) extra.push(["lut.f32",new Blob([lutData])]);
      for (const [n,b] of extra.reverse()) files.unshift({name:n,blob:b,crc:await crcOf(b)});
      const blob=zipBlob(files,lim);
      if (fh){ T.textContent=`Writing ${mb(blob.size)}…`; wr=await fh.createWritable(); const step=3.2e7; for (let o=0;o<blob.size;o+=step){ if (stop) throw Object.assign(new Error("cancelled"),{name:"cancel"}); await wr.write(blob.slice(o,o+step)); bar.style.width=Math.round(60+40*Math.min(1,(o+step)/blob.size))+"%"; } await wr.close(); wr=null; toast(`Saved ${fh.name} (${mb(blob.size)}).`,3600); }
      else await offer(window.claude?name+".zip":name,blob);
      if (lost.length) toast(`Saved without ${lost.join(", ").slice(0,120)}: couldn't be read. Were they moved or deleted?`,7000);
    }catch(e){ if (wr) try{ await wr.abort(); }catch(x){} if (/cancel/i.test(e.name+e.message)) toast("Save cancelled."); else { console.error(e); toast("Couldn't save the session: "+String(e.message||e).slice(0,140),6000); } }
    finally{ vidConv=null; box.hidden=true; }
  }); }
async function openSessionFile(f){
  if (exporting||sessAsking) return; let z, st, lf=null;
  try{ z=await unzip(f); const j=z.get("session.json"); if (!j) throw new Error("it isn't an Ernest Lab session"); st=JSON.parse(await j.text()); if (!st||st.type!=="session"||!Array.isArray(st.items)) throw new Error("it isn't an Ernest Lab session");
    if (st.format>SESS_FORMAT) throw new Error("it was saved by a newer Ernest Lab. Reload the page to update");
    if (st.lut&&z.has("lut.f32")) lf=new Float32Array(await z.get("lut.f32").arrayBuffer()); }
  catch(e){ console.error(e); toast(`Could not open ${f.name}: ${String(e.message||e).slice(0,120)}.`,6000); return; }
  if (sessReal().length||sessTouched()){ if (!(await sessAsk("Open this session?",`${f.name} replaces what you have open now (${sessReal().length?plural(sessReal().length,"file"):"the look"}). To keep that, save it as a file first.`,"Open it","Cancel"))) return; }
  const at=st.items[+st.cur|0]; st.items=st.items.filter(r=>r&&typeof r==="object"&&Array.isArray(r.files)&&r.files.length&&r.files.every(x=>x&&typeof x==="object"));
  st.items.forEach((r,i)=>{ r.name=typeof r.name==="string"?r.name:"file"; r.sid="f"+Date.now().toString(36)+i; }); st.cur=at&&at.sid||null;
  await sessLoad(st,async r=>{ const o=r.files.map(x=>{ const b=x&&z.get(x.path); return b?new File([b],String(x.name).slice(0,200),{type:typeof x.type==="string"?x.type:""}):null; }); return o.length&&o.every(Boolean)?o:null; },lf);
  sessTick(); }
$("btnSaveSess").addEventListener("click",()=>saveSession());
$("btnOpenSess").addEventListener("click",()=>$("sessIn").click());
$("sessIn").addEventListener("change",ev=>{ const f=ev.target.files[0]; ev.target.value=""; if (f) openSessionFile(f); });
