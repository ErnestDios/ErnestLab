/* Ernest Lab · js/17-session.js · the session: kept in this browser through a reload, and saved to / opened from one file.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Session (v1.11) ----------------
   A session = the files, each one's Development, EXR layer and frame rate, and the look with its LUT. Two places for it:
   · This browser's own storage (IndexedDB), written by itself shortly after every change: the settings, and where the files
     are on the disk. Never the files: nothing is copied. Linking to a file needs the File System Access API (Chrome and Edge
     on a computer, files added with the button or dropped); other browsers only give a page the file for this visit, so there
     the settings wait until the same file is added again. After a reload or on the next visit it asks: go on, or start clean.
     (A page can't ask while it is being closed: browsers only allow their own fixed "Leave site?" there.) The click is also
     what the browser wants before it lets a page read linked files again. Clear session empties the storage.
   · A .ernestlab file: a plain, uncompressed zip with session.json and the original files, so the images and videos can
     also be taken out with any zip tool. Files are streamed, never held in memory whole. */
const SESS_FORMAT=2;   /* 2 (v2.0): masks. A session without them is still written as 1, which v1.11 opens */
const isSessionFile=f=>/\.ernestlab(\.zip)?$/i.test(f.name);
let sessOn=false, sessMine=false, sessAsking=false,   /* sessMine: this tab holds the storage */
  sessWhy="", sessT=0, sessBusy=false, sessAgain=false, sessGen=0;
const sessWaiting=new Map();   /* sid → record of an item whose file isn't loaded: not linked, moved, unreadable, or stopped */
/* where a file is: File → {h} its own handle, {h, path} inside a folder that was dropped or picked, {h, path, zip} in a .ernestlab file */
const fileLink=new WeakMap(), canLink=()=>!!window.showOpenFilePicker && !window.claude;
const sessFiles=it=>it.seq?it.frames:[it.file], sessBytes=fs=>fs.reduce((a,f)=>a+f.size,0);
const mb=n=>n>=1e9?(n/1e9).toFixed(1)+" GB":Math.max(1,Math.round(n/1e6))+" MB";
const plural=(n,w)=>`${n} ${w}${n===1?"":"s"}`;
let sessLook0="", sessCur=null;   /* sessCur: the image that was on screen, while its file is missing */
const sessReal=()=>items.filter(it=>!it.sample), sessTouched=()=>lutData!==null || histLook(histSnap())!==sessLook0;

/* ---- what is written ---- */
function sessRec(it){ if (!it.sid) it.sid=(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2)); const fs=sessFiles(it);
  return {sid:it.sid, name:it.name, dev:Object.assign({},it.dev||DEV0), layer:it.layer??null, fps:it.seq?it.fps:0, seq:!!it.seq, files:fs.map(f=>({name:f.name,size:f.size,type:f.type,link:fileLink.get(f)||null}))}; }
function sessState(){ const s=histSnap(); return {type:"session", format:sessReal().some(it=>it.dev&&it.dev.masks)?2:1, app:"Ernest Lab", appVersion:APP_VERSION, saved:Date.now(), cur:items[cur]&&items[cur].sid||(sessWaiting.has(sessCur)?sessCur:null),
  look:{base:s.base, mix:s.mix, name:s.name, vals:Object.assign({},s.vals), grain:s.grain, off:s.off}, lut:lutData?{name:lut,size:lutSize}:null, items:sessReal().map(sessRec)}; }
/* ---- what is read back: a file can come from anyone, so only known settings with sane values get in ---- */
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function cleanLook(v){ const o=Object.assign({},DEF); if (v) for (const k in DEF) if ((typeof v[k]==="number"&&isFinite(v[k])&&typeof DEF[k]==="number")||okStr(k,v[k])) o[k]=v[k]; return o; }
function cleanDev(d){ const o=Object.assign({},DEV0); if (!d||typeof d!=="object") return o;
  for (const p of DEV_PARAMS) if (typeof d[p[0]]==="number" && isFinite(d[p[0]])) o[p[0]]=d[p[0]];
  if (FORMATS.some(f=>f[0]===d.fmt)) o.fmt=d.fmt; if (["auto","land","port"].includes(d.orient)) o.orient=d.orient; if ([EXR_CS,VCS,SCS].some(t=>own(t,d.inCS))) o.inCS=d.inCS; if (own(RAW_HL,d.rawHL)) o.rawHL=+d.rawHL;
  o.masks=cleanMasks(d.masks); const c=cleanPts(d.curve); if (d.profile==="flat") o.profile="flat"; else if (d.profile==="custom"&&c){ o.profile="custom"; o.curve=c; o.curveName=typeof d.curveName==="string"?d.curveName.slice(0,60):null; }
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
      for (const it of items.splice(0)) releaseItem(it); srcItem=null; srcReq++; cur=-1; sessWaiting.clear(); sessCur=st.cur;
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
      else if (miss.length) toast(`${sessReal().length?"Session open, without":"The settings are back. Now add the files again:"} ${miss.join(", ").slice(0,110)}. Use Find files, or add ${miss.length===1?"it":"them"} again: the settings come back with ${miss.length===1?"it":"them"}.`,9000);
      else toast(`Session open: ${plural(sessReal().length,"file")}.`);
      return true;
    } finally{ vidConv=null; box.hidden=true; if (!items.length) await makeSample(); }
  }); }
/* a file that was missing is added again: give it its settings. Same name and size, else the only one with that name (phones
   and re-saved files change the size) */
function sessFind(fs){ const all=[...sessWaiting], n=fs[0].name.toLowerCase(), same=all.filter(([,r])=>r.files.length===fs.length&&r.files[0].name.toLowerCase()===n);
  return (same.find(([,r])=>r.files[0].size===fs[0].size)||(same.length===1?same[0]:null)); }
function sessMatch(it){ const hit=sessWaiting.size&&sessFind(sessFiles(it)); if (!hit) return; sessWaiting.delete(hit[0]); sessGive(it,hit[1]); toast(`${it.name} is back with its settings.`,2600); }

/* ---- links to files on the disk ---- */
async function* walkDir(dir,path=[]){ for await (const [n,h] of dir.entries()){ if (n.startsWith(".")) continue; if (h.kind==="directory") yield* walkDir(h,[...path,n]); else yield {h,path:[...path,n]}; } }
async function dirFiles(dir){ const out=[]; for await (const e of walkDir(dir)){ const f=await e.h.getFile(); fileLink.set(f,{h:dir,path:e.path}); out.push(f); } return out; }
/* add files: the browser's own dialog that also gives the place, or the plain one */
async function pickFiles(){
  if (canLink()) try{
    const ext=$("fileIn").accept.split(",").filter(x=>x[0]==="."), hs=await showOpenFilePicker({id:"ernestlab-add",multiple:true,types:[{description:"Images, RAW, video, sessions",accept:{"image/*":[".jpg",".jpeg",".png",".webp",".avif",".bmp",".tif",".tiff",...ext.filter(x=>!/^\.(mp4|m4v|mov|webm|mkv|ernestlab)$/.test(x))],"video/*":[".mp4",".m4v",".mov",".webm",".mkv"],"application/x-ernestlab":[".ernestlab"]}}]});
    const fs=[]; for (const h of hs){ const f=await h.getFile(); fileLink.set(f,{h}); fs.push(f); } addFiles(fs); return; }
  catch(e){ if (e&&e.name==="AbortError") return; console.warn("file dialog:",e); }
  $("fileIn").click(); }
/* the files of a drop with their places; null where the browser doesn't give them. Must be called inside the drop event */
function dropLinks(dt){ const its=[...(dt.items||[])].filter(i=>i.kind==="file"); if (!its.length||window.claude||!its.every(i=>i.getAsFileSystemHandle)) return null;
  const ps=its.map(i=>i.getAsFileSystemHandle()); return (async()=>{ const out=[]; for (const h of await Promise.all(ps)){ if (!h) return null; if (h.kind==="directory") out.push(...await dirFiles(h)); else { const f=await h.getFile(); fileLink.set(f,{h}); out.push(f); } } return out; })().catch(e=>{ console.warn("drop:",e); return null; }); }
/* may the page read these places? ask: only inside a click; Chrome asks once for all of them */
async function linkAccess(recs,ask){ const hs=[]; for (const r of recs) for (const f of r.files) if (f.link&&f.link.h&&!hs.includes(f.link.h)) hs.push(f.link.h); let ok=true;
  for (const h of hs) try{ if (!h.queryPermission || await h.queryPermission({mode:"read"})==="granted") continue; ok=false; if (ask && await h.requestPermission({mode:"read"})==="granted") ok=true; else if (!ask) return false; }catch(e){ console.warn("access:",e); ok=false; if (!ask) return false; }
  return ok; }
const zipOpen=new Map();   /* containers opened during one load */
async function linkedFile(f){ const l=f.link; if (!l||!l.h) return null; let g;
  if (l.zip){ let z=zipOpen.get(l.h); if (!z) zipOpen.set(l.h,z=await unzip(await l.h.getFile())); const b=z.get(l.path); if (!b) return null; g=new File([b],f.name,{type:f.type}); }
  else { let h=l.h; if (l.path) for (const [i,n] of l.path.entries()) h= i===l.path.length-1 ? await h.getFileHandle(n) : await h.getDirectoryHandle(n); g=await h.getFile(); }
  fileLink.set(g,l); return g; }
async function linkedFiles(rec){ const o=[]; for (const f of rec.files){ const g=await linkedFile(f); if (!g) return null; o.push(g); } return o; }
/* Find files: look through a folder (and what's in it) for everything that is missing, like relinking media */
async function findFiles(){
  if (exporting||!sessWaiting.size) return;
  if (canLink()&&window.showDirectoryPicker){ let d; try{ d=await showDirectoryPicker({id:"ernestlab-find",mode:"read"}); }catch(e){ if (e&&e.name==="AbortError") return; $("findIn").click(); return; }
    const want=new Set([...sessWaiting.values()].flatMap(r=>r.files.map(f=>f.name.toLowerCase()))), fs=[]; toast(`Looking in ${d.name}…`,4000);
    try{ for await (const e of walkDir(d)) if (want.has(e.path[e.path.length-1].toLowerCase())){ const f=await e.h.getFile(); fileLink.set(f,{h:d,path:e.path}); fs.push(f); } }catch(e){ console.warn("find:",e); }
    return findIn(fs); }
  if ("webkitdirectory" in $("findIn") && !isPhone()) $("findIn").click(); else $("fileIn").click(); }
async function findIn(fs){
  const by=new Map(); for (const f of fs){ const k=f.name.toLowerCase(); if (!by.has(k)) by.set(k,[]); by.get(k).push(f); } const hits=[];
  for (const [sid,r] of sessWaiting){ const got=r.files.map(x=>{ const c=by.get(x.name.toLowerCase())||[]; return c.find(f=>f.size===x.size)||(c.length===1?c[0]:null); }); if (got.every(Boolean)) hits.push([sid,r,got]); }
  if (!hits.length){ toast(`None of the missing files are there: ${[...sessWaiting.values()].map(r=>r.name).join(", ").slice(0,120)}.`,5000); return; }
  let n=0, first=null;
  await withLock(async()=>{ const box=$("vExp"), T=$("vExpT"), bar=$("vExpBar"); bar.style.width="0%"; box.hidden=false; let stop=false; vidConv={cancel(){ stop=true; }};
    try{ for (const [i,[sid,r,got]] of hits.entries()){ if (stop) break; T.textContent=`Opening ${r.name}  ·  ${i+1} / ${hits.length}`; bar.style.width=Math.round(i/hits.length*100)+"%";
        try{ const it=await sessOpenItem(r,got); it.sid=sid; if (!it.seq) it.name=String(r.name).slice(0,200); sessWaiting.delete(sid); sessGive(it,r); items.push(it); n++; first=first||it; }catch(e){ console.error(e); } } }
    finally{ vidConv=null; box.hidden=true; } });
  if (items.length>1 && items[0].sample) removeItem(0);
  buildStrip(); if (first) await select(items.indexOf(first)); toast(`${plural(n,"file")} found and back with ${n===1?"its":"their"} settings.${sessWaiting.size?` Still missing: ${sessWaiting.size}.`:""}`,4200); }

/* ---- this browser's storage ---- */
let sessDB=null;
const idbReq=r=>new Promise((res,rej)=>{ r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); });
function idb(){ return sessDB||(sessDB=new Promise((res,rej)=>{ const r=indexedDB.open("ernestlab-session",2); r.onupgradeneeded=()=>{ const d=r.result; if (d.objectStoreNames.contains("files")) d.deleteObjectStore("files"); if (!d.objectStoreNames.contains("state")) d.createObjectStore("state"); }; r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); r.onblocked=()=>rej(new Error("blocked")); })); }
async function idbDo(stores,mode,fn){ const db=await idb(), tx=db.transaction(stores,mode); const done=new Promise((res,rej)=>{ tx.oncomplete=()=>res(); tx.onabort=()=>rej(tx.error||new Error("storage aborted")); tx.onerror=()=>rej(tx.error); }); done.catch(()=>{}); const v=await fn(tx); await done; return v; }
const sessPutState=st=>idbDo(["state"],"readwrite",tx=>idbReq(tx.objectStore("state").put(st,"current")));
function sessTick(){ if (!sessOn) return; clearTimeout(sessT); sessT=setTimeout(sessSave,700); }
async function sessSave(){
  clearTimeout(sessT); sessT=0; if (!sessOn) return; if (exporting||adding){ sessTick(); return; } if (sessBusy){ sessAgain=true; return; }
  sessBusy=true; const gen=sessGen;
  try{
    const list=sessReal(); if (!list.length && !sessWaiting.size && !sessTouched()){ await sessWipe(); return; }
    const st=sessState(); st.lutData=lutData; st.items.push(...sessWaiting.values());
    await sessPutState(st); if (gen!==sessGen){ await sessWipe(); return; }
    if (!sessAsked && list.length){ sessAsked=true; if (navigator.storage&&navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(()=>{}); }   /* lasting storage; Firefox would interrupt with a question */
  }catch(e){ console.warn("session storage:",e); sessOn=false; sessWhy="This browser doesn't let Ernest Lab remember the session (a private window?). Save it as a file instead."; }
  finally{ sessBusy=false; sessNote(); if (sessAgain){ sessAgain=false; sessTick(); } } }
let sessAsked=false;
const sessWipe=()=>idbDo(["state"],"readwrite",tx=>idbReq(tx.objectStore("state").clear()));
function sessForget(){ sessGen++; sessWaiting.clear(); clearTimeout(sessT); if (sessMine) return sessWipe().catch(e=>console.warn("session:",e)); }
function sessNote(){ const real=sessReal(), on=real.filter(it=>sessFiles(it).every(f=>fileLink.has(f))).length, miss=[...sessWaiting.values()].map(r=>r.name);
  $("btnFindSess").hidden=!miss.length;
  $("sessNote").textContent = (miss.length ? `Missing: ${miss.join(", ").slice(0,160)}. Find files looks for ${miss.length===1?"it":"them"} in a folder; adding ${miss.length===1?"it":"them"} again works too. ` : "")
    + (!sessOn ? sessWhy : !real.length ? "The settings and where your files are get remembered in this browser until you clear the session. The files themselves are never copied or uploaded."
      : on===real.length ? `Remembered in this browser: all settings, and where your ${plural(on,"file")} ${on===1?"is":"are"}. Nothing is copied, so leave ${on===1?"it":"them"} in place.`
      : on ? `Remembered in this browser: all settings, and where ${on} of your ${real.length} files are. The others need adding again after a reload.`
      : "Remembered in this browser: all settings. This browser can't remember where files are, so after a reload add the same ones again and their settings come back. Save session keeps everything in one file."); }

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
    if (!(await sessOwn())){ sessWhy="Ernest Lab is open in another tab, which remembers the session. This tab isn't remembered: use Save session."; sessNote(); return; }
    sessMine=true; st=await idbDo(["state"],"readonly",tx=>idbReq(tx.objectStore("state").get("current")));
    if (st && st.type==="session" && st.format<=SESS_FORMAT){
      const L=st.items||[], nav=(performance.getEntriesByType("navigation")[0]||{}).type, linked=L.filter(r=>r.files.every(f=>f.link)).length, again=nav==="reload"||nav==="back_forward"||!!document.wasDiscarded;
      let go=again && await linkAccess(L,false);   /* a reload where nothing needs asking just goes on */
      if (!go){ sessAsking=true; const d=new Date(st.saved), today=d.toDateString()===new Date().toDateString();
        go=await sessAsk(again?"Go on with your session?":"Welcome back",`${L.length?`${plural(L.length,"file")}, `:""}look ${st.look.name}, from ${today?"today":d.toLocaleDateString([], {day:"numeric",month:"long"})} at ${d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}. `
          +(linked?"Your browser may ask if Ernest Lab can read your files again. ":L.length?"This browser remembers only the settings: you'll add the files again. ":"")+"Starting clean forgets the session; your files aren't touched.","Go on","Start clean");
        if (go) await linkAccess(L,true); }
      if (go){ await sessLoad(st,linkedFiles,st.lutData instanceof Float32Array?st.lutData:null); zipOpen.clear(); }
      else await sessForget();
      sessAsking=false;
    } else if (st) await sessForget();
    sessOn=true; sessWhy=""; sessNote(); sessTick();
  }catch(e){ sessAsking=false; console.warn("session:",e); sessWhy="This browser doesn't let Ernest Lab remember the session (a private window?). Save it as a file instead."; sessNote(); }
})();
/* leaving: write the last change now. Only while an export or a save is running does the browser ask before closing */
document.addEventListener("visibilitychange",()=>{ if (document.visibilityState==="hidden"){ if (histT && !histHeld.size) histCommit(); if (sessT) sessSave(); } });
addEventListener("beforeunload",ev=>{ if (exporting){ ev.preventDefault(); ev.returnValue=""; } });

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
      st.items=st.items.filter(r=>r.files.length); for (const r of st.items){ delete r.sid; for (const f of r.files) delete f.link; }   /* places on this disk mean nothing elsewhere */
      st.cur=Math.max(0,list.filter(it=>!lost.includes(it.name)).indexOf(items[cur]));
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
  if (exporting||sessAsking) return; const at0=fileLink.get(f); let z, st, lf=null;
  try{ z=await unzip(f); const j=z.get("session.json"); if (!j) throw new Error("it isn't an Ernest Lab session"); st=JSON.parse(await j.text()); if (!st||st.type!=="session"||!Array.isArray(st.items)) throw new Error("it isn't an Ernest Lab session");
    if (st.format>SESS_FORMAT) throw new Error("it was saved by a newer Ernest Lab. Reload the page to update");
    if (st.lut&&z.has("lut.f32")) lf=new Float32Array(await z.get("lut.f32").arrayBuffer()); }
  catch(e){ console.error(e); toast(`Could not open ${f.name}: ${String(e.message||e).slice(0,120)}.`,6000); return; }
  if (sessReal().length||sessTouched()){ if (!(await sessAsk("Open this session?",`${f.name} replaces what you have open now (${sessReal().length?plural(sessReal().length,"file"):"the look"}). To keep that, save it as a file first.`,"Open it","Cancel"))) return; }
  const at=st.items[+st.cur|0]; st.items=st.items.filter(r=>r&&typeof r==="object"&&Array.isArray(r.files)&&r.files.length&&r.files.every(x=>x&&typeof x==="object"));
  st.items.forEach((r,i)=>{ for (const x of r.files) delete x.link; r.name=typeof r.name==="string"?r.name:"file"; r.sid="f"+Date.now().toString(36)+i; }); st.cur=at&&at.sid||null;
  await sessLoad(st,async r=>{ const o=r.files.map(x=>{ const b=x&&z.get(x.path); if (!b) return null; const g=new File([b],String(x.name).slice(0,200),{type:typeof x.type==="string"?x.type:""}); if (at0&&!at0.path) fileLink.set(g,{h:at0.h,path:x.path,zip:true}); return g; }); return o.length&&o.every(Boolean)?o:null; },lf);
  sessTick(); }
$("btnSaveSess").addEventListener("click",()=>saveSession());
$("btnOpenSess").addEventListener("click",async()=>{
  if (canLink()) try{ const [h]=await showOpenFilePicker({id:"ernestlab-session",types:[{description:"Ernest Lab session",accept:{"application/x-ernestlab":[".ernestlab"],"application/zip":[".zip"]}}]}), f=await h.getFile(); fileLink.set(f,{h}); openSessionFile(f); return; }catch(e){ if (e&&e.name==="AbortError") return; }
  $("sessIn").click(); });
$("btnFindSess").addEventListener("click",findFiles);
$("findIn").addEventListener("change",ev=>{ const fs=[...ev.target.files]; ev.target.value=""; if (fs.length) findIn(fs); });
$("sessIn").addEventListener("change",ev=>{ const f=ev.target.files[0]; ev.target.value=""; if (f) openSessionFile(f); });
