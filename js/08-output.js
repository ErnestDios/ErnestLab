/* Ernest Lab · js/08-output.js · export, LUT in / out, looks and JSON, share / copy, clear session.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Export ---------------- */
/* v1.8.1: while an export of several files or frames runs, everything but its Cancel button rests. Before, the strip and
   the sliders stayed live, and a click there changed the files still being written. Files still opening go first. */
let exporting=false;
async function withLock(run){
  if (exporting) return; if (adding){ toast("Still opening files. Export again when they're in the strip."); return; }
  const els=[...document.body.children, ...$("view").children].filter(e=>!["view","toast","vExp","saveModal"].includes(e.id) && !e.inert), was=document.activeElement;
  exporting=true; document.body.classList.add("exporting"); for (const e of els) e.inert=true; $("vExpCancel").focus();
  try{ return await run(); }
  finally{ exporting=false; document.body.classList.remove("exporting"); for (const e of els) e.inert=false; if (was&&was.focus) was.focus({preventScroll:true}); }
}
/* the selected image is the one on the GPU, with its film loaded; else an ExportError says why */
async function exportReady(){
  const it=items[cur]; await filmReady();
  if (!it || !(await ensureSource(cur)) || items[cur]!==it) throw new ExportError(`${it?it.name:"This image"} wasn't exported: it isn't loaded.`);
}
let downloads=null;
(async()=>{ try{ if (window.claude && window.claude.use){ downloads=await window.claude.use("downloads"); } }catch(e){ downloads=null; } })();

/* v1.6.1: if the canvas can't hold the whole frame (phones cap canvas size; iOS ≈ 16.7 MP), the export is read back from a
   full-size target and encoded by the browser from a 2D canvas, or, when a canvas that big doesn't work either, by
   Ernest Lab itself (JPEG: jpeg/encoder.js, loaded on demand; PNG / WebP: an 8-bit PNG). Otherwise exactly as before. */
const CANVAS_SAFE=16777216;
async function renderToBlob(type,q){ await filmReady();
  const cr=cropRect(curDev(),srcW,srcH);
  if (cr.W*cr.H<=CANVAS_SAFE){
    const b=await new Promise(res=>{ renderClean=true; render(); if (canvasShort()){ renderClean=false; render(); res(null); return; } canvas.toBlob(x=>{ renderClean=false; render(); res(x); }, type, q); });
    glCheck(); if (b) return b; }
  const P8=cleanPixels(); glCheck(); return encodePixels(P8, type, q); }
async function encodePixels(P,type,q){
  const {w,h,data}=P;
  try{ const c=document.createElement("canvas"); c.width=w; c.height=h; const x=c.getContext("2d",{alpha:false});
    if (x){ x.putImageData(new ImageData(new Uint8ClampedArray(data.buffer,data.byteOffset,data.length),w,h),0,0);
      const k=(w*h-1)*4, t=x.getImageData(w-1,h-1,1,1).data;   /* a canvas past the browser's limit may draw nothing */
      if (t[0]===data[k]&&t[1]===data[k+1]&&t[2]===data[k+2]){ const b=await new Promise(r=>c.toBlob(r,type,q)); c.width=c.height=0; if (b) return b; }
      c.width=c.height=0; } }catch(e){ console.warn("canvas encode failed, using Ernest Lab's encoder",e); }
  if (type==="image/jpeg"){ await loadJpegEnc(); const r=window["jpeg-js"].encode({data,width:w,height:h}, Math.round((q==null?0.92:q)*100)); return new Blob([r.data],{type:"image/jpeg"}); }
  return new Blob([await encPNG8(P)],{type:"image/png"});
}
let jpegEncJob=null;
function loadJpegEnc(){ return jpegEncJob||(jpegEncJob=new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=new URL("jpeg/encoder.js",document.baseURI).href; s.onload=()=>res(); s.onerror=()=>{ jpegEncJob=null; rej(new Error("Could not load the JPEG encoder")); }; document.head.appendChild(s); })); }
async function offer(filename, blob){
  if (downloads){
    try{ await downloads.save({filename, data:blob}); toast("Saved "+filename); return; }
    catch(err){ if (err && err.code==="declined"){ toast("Save cancelled."); return; } if (err && err.code==="rate_limited"){ toast("A save prompt is already open. Finish it, then try again."); return; } }
  }
  // Standalone (opened from disk or a normal web host): regular browser download.
  if (!window.claude){
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    a.href=url; a.download=filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000); toast("Saved "+filename); return;
  }
  if (blob.type.startsWith("image/")){ $("saveImg").src=URL.createObjectURL(blob); $("saveModal").classList.add("open"); }
  else toast("Downloads are not available in this view. Open this page on claude.ai to save files.",4200);
}
function fmtInfo(){ return $("fmt").value==="png" ? ["image/png",undefined,"png"] : ["image/jpeg",0.95,"jpg"]; }
function slug(s){ return s.replace(/[^\w\-· ]+/g,"").replace(/[\s·]+/g,"_").replace(/_+/g,"_").slice(0,40); }
$("btnExport").addEventListener("click", async()=>{
  if (cur<0) return; const it=items[cur]; if (it.video){ exportVideo(it); return; }
  const choice=$("fmt").value, f=fmtFor(it,choice), btn=$("btnExport"); btn.disabled=true;
  try{ await exportReady(); let nm=exportNames([it],choice).get(it); const e=await encodeCurrent(f,{look:presetName,file:it.name}); if (!nm.endsWith("."+e.ext)) nm=nm.replace(/\.[^.]+$/,"."+e.ext);
    const mime={jpg:"image/jpeg",png:"image/png",webp:"image/webp",tif:"image/tiff",exr:"image/x-exr",dpx:"image/x-dpx",cin:"image/x-cineon"}[e.ext]||"application/octet-stream";
    await offer(nm,new Blob([e.data],{type:mime})); }
  catch(err){ console.error(err); toast(String(err&&err.message||err).slice(0,160),5000); }
  finally{ btn.disabled=false; }
});
$("btnFrames").addEventListener("click",()=>{ const it=items[cur]; if (it&&it.seq) exportMany([it],$("fmt").value,null,`${it.name.replace(/\s*\[.*\]$/,"")}_${slug(presetName)}.zip`); });
$("btnExportAll").addEventListener("click", async()=>{
  const list=items.filter(it=>!it.sample && (!it.video || it.seq));
  if (!list.length){ toast(items.some(it=>it.video)?"Export all renders stills and image sequences; export each video clip on its own (MP4).":"Add your stills first."); return; }
  const btn=$("btnExportAll"); btn.disabled=true;
  try{ await exportMany(list,$("fmt").value,null,`ernest_lab_${slug(presetName)}.zip`); } finally{ btn.disabled=false; }
});
/* store-only zip */
function makeZip(files){
  const enc=new TextEncoder(); const parts=[]; const central=[]; let off=0;
  for (const f of files){
    const nm=enc.encode(f.name), crc=crc32(f.data), sz=f.data.length;
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true); lh.setUint16(4,20,true); lh.setUint16(6,0x0800,true); lh.setUint16(8,0,true);
    lh.setUint16(10,0,true); lh.setUint16(12,0x21,true); lh.setUint32(14,crc,true); lh.setUint32(18,sz,true); lh.setUint32(22,sz,true);
    lh.setUint16(26,nm.length,true); lh.setUint16(28,0,true);
    parts.push(new Uint8Array(lh.buffer),nm,f.data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true); ch.setUint16(4,20,true); ch.setUint16(6,20,true); ch.setUint16(8,0x0800,true); ch.setUint16(10,0,true);
    ch.setUint16(12,0,true); ch.setUint16(14,0x21,true); ch.setUint32(16,crc,true); ch.setUint32(20,sz,true); ch.setUint32(24,sz,true);
    ch.setUint16(28,nm.length,true); ch.setUint32(42,off,true);
    central.push(new Uint8Array(ch.buffer),nm);
    off+=30+nm.length+sz;
  }
  const csz=central.reduce((a,p)=>a+p.length,0);
  const end=new DataView(new ArrayBuffer(22)); end.setUint32(0,0x06054b50,true); end.setUint16(8,files.length,true); end.setUint16(10,files.length,true); end.setUint32(12,csz,true); end.setUint32(16,off,true);
  return new Blob([...parts,...central,new Uint8Array(end.buffer)],{type:"application/zip"});
}

/* ---------------- LUT in / out ---------------- */
function parseCube(text){
  let size=0; const vals=[];
  for (const raw of text.split(/\r?\n/)){
    const line=raw.trim(); if(!line||line[0]==="#") continue;
    if (/^LUT_3D_SIZE/i.test(line)){ size=parseInt(line.split(/\s+/)[1]); continue; }
    if (/^[A-Z_]/i.test(line)) continue;
    const p=line.split(/\s+/).map(Number); if (p.length>=3 && p.every(n=>!isNaN(n))) vals.push(p[0],p[1],p[2]);
  }
  if (!size || vals.length!==size*size*size*3) throw new Error("not a 3D .cube");
  return {size, data:new Float32Array(vals)};
}
const lutNoteFor=(name,size)=>`Loaded ${name} (${size}-point). It runs after the film curve and colour, blended by "External LUT". The exported .cube includes it.`;
$("btnLut").addEventListener("click",()=>$("lutIn").click());
$("lutIn").addEventListener("change", async ev=>{
  const f=ev.target.files[0]; if(!f) return; ev.target.value="";
  try{ const L=parseCube(await f.text()); if (lutTex) gl.deleteTexture(lutTex); lutTex=makeLutTex(L.size,L.data); lutSize=L.size; lutData=L.data; lut=f.name;
    $("lutNote").textContent=lutNoteFor(f.name,L.size); markChanged(); schedule(); toast("LUT loaded: "+f.name);
  }catch(e){ toast("That file is not a 3D .cube LUT (1D LUTs are not supported)."); }
});
/* v1.8: what an exported .cube takes as input. The look is the same transform whichever is chosen; only the encoding of
   its input changes. Display (as before) takes Rec.709/sRGB display values, so it goes after an output transform. The
   log encodings take scene light (mid grey 0.18), so the .cube can sit before any display transform and do that job
   itself, like a print-emulation LUT: each grid point is decoded as Ernest Lab reads that footage (curve + primaries to
   the working space), then the look runs as on an image. Out: always Rec.709/sRGB display. Code values are full range
   (code / 1023), as Resolve and Nuke feed a LUT. */
const CUBE_IN={
  display:{name:"Display · Rec.709 / sRGB", tag:"", xfer:0, cs:null,
    note:"for display-referred images: apply it after the output transform (Rec.709 timeline, after the ACES output, a graded JPEG)"},
  log2:{name:"Ernest Lab log2 · Unreal", tag:"log2", xfer:9, cs:null,
    note:`scene light in Rec.709 primaries, log2 from ${STOCK_LO} to +${STOCK_HI} stops around mid grey (the stocks' shaper): for Ernest Lab for Unreal, which encodes the frame the same way`},
  acescct:{name:"ACEScct · AP1", tag:"ACEScct", xfer:10, cs:()=>EXR_CS.acescg.c,
    note:"ACEScct in AP1: in an ACES pipeline it goes where the output transform would, on ACEScct (Resolve: ACEScct timeline, the LUT last, output transform bypassed)"},
  logc3:{name:"ARRI LogC3 · AWG3 (EI 800)", tag:"LogC3", xfer:6, cs:()=>VCS_LOGS().logc3.c,
    note:"ALEXA footage in LogC3 / Wide Gamut 3 (EI 800): in place of ARRI's LogC-to-Rec.709 LUT"},
  logc4:{name:"ARRI LogC4 · AWG4", tag:"LogC4", xfer:7, cs:()=>VCS_LOGS().logc4.c,
    note:"ALEXA 35 footage in LogC4 / Wide Gamut 4: in place of ARRI's LogC4-to-Rec.709 LUT"},
  cineon:{name:"Cineon log · Rec.709 primaries", tag:"Cineon", xfer:8, cs:null,
    note:"Cineon printing density (black 95, white 685): film scans and log DPX plates"},
};
function cubeInKey(){ const v=$("cubeIn")&&$("cubeIn").value; return CUBE_IN[v]?v:"display"; }
async function buildCube(N=33, inKey="display"){
  const X=CUBE_IN[inKey]||CUBE_IN.display;
  const data=new Float32Array(N*N*N*4);
  for(let b=0;b<N;b++) for(let g=0;g<N;g++) for(let r=0;r<N;r++){ const x=r+b*N, y=g; const i=(y*N*N+x)*4; data[i]=r/(N-1); data[i+1]=g/(N-1); data[i+2]=b/(N-1); data[i+3]=1; }
  const W=N*N, H=N;
  const src=mkTex(W,H,gl.RGBA32F,gl.RGBA,gl.FLOAT,data,gl.NEAREST);
  const ifmt=hasFloat?gl.RGBA32F:gl.RGBA8;
  const out=mkTex(W,H,ifmt,gl.RGBA,hasFloat?gl.FLOAT:gl.UNSIGNED_BYTE,null,gl.NEAREST);
  const fb=gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER,fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,out,0);
  gl.viewport(0,0,W,H); gl.useProgram(P.grade.p); const u=P.grade.u;
  bindTex(0,src); gl.uniform1i(u.uSrc,0); setGradeUniforms(u,effective());
  gl.uniform1i(u.uInXfer,X.xfer); gl.uniformMatrix3fv(u.uInMat,true,X.cs?csToRec709(X.cs()):IDENT3);   /* after the scene uniforms: development stays at its defaults (the look only) */
  gl.drawArrays(gl.TRIANGLES,0,3);
  let px; if (hasFloat){ px=new Float32Array(W*H*4); gl.readPixels(0,0,W,H,gl.RGBA,gl.FLOAT,px); } else { const b=new Uint8Array(W*H*4); gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,b); px=Float32Array.from(b,v=>v/255); }
  gl.deleteFramebuffer(fb); gl.deleteTexture(src); gl.deleteTexture(out);
  let s=`TITLE "Ernest Lab - ${presetName.replace(/"/g,"")}"\n`
    + (X.xfer===0 ? `# Display-referred Rec.709/sRGB in and out. Colour only: no grain, halation or lens effects.\n`
                  : `# In: ${X.name}, scene-referred, full-range code values. Out: Rec.709/sRGB display. Colour only: no grain, halation or lens effects.\n`)
    + `# ErnestLab-input: ${inKey}\n# ErnestLab-version: ${APP_VERSION}\nLUT_3D_SIZE ${N}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n`;
  for(let b=0;b<N;b++) for(let g=0;g<N;g++) for(let r=0;r<N;r++){ const i=(g*W+(r+b*N))*4; s+=`${px[i].toFixed(6)} ${px[i+1].toFixed(6)} ${px[i+2].toFixed(6)}\n`; }
  schedule(); return s;
}
$("btnCube").addEventListener("click", async()=>{
  try{ await filmReady(); }catch(e){ toast(e.message,5000); return; }   /* v1.8.1: never a .cube without its stock */
  const k=cubeInKey(), X=CUBE_IN[k], txt=await buildCube(33,k), name=`ErnestLab_${slug(presetName)}${X.tag?"_"+X.tag:""}`;
  const lj=Object.assign(lookJSON(),{cubeInput:k});   /* v1.8: which input the .cube in this zip expects */
  const zip=makeZip([{name:name+".cube",data:new TextEncoder().encode(txt)},{name:"look.json",data:new TextEncoder().encode(JSON.stringify(lj,null,2))}]);
  await offer(name+"_cube.zip", zip);
});
/* v1.8 the .cube's input: the choice is remembered in this browser */
(function cubeInUI(){ const sel=$("cubeIn"); if (!sel) return;
  for (const [k,v] of Object.entries(CUBE_IN)){ const o=document.createElement("option"); o.value=k; o.textContent="For: "+v.name; sel.appendChild(o); }
  try{ const v=localStorage.getItem("filmlab.cubeIn"); if (v&&CUBE_IN[v]) sel.value=v; }catch(e){}
  const note=()=>{ $("cubeNote").textContent=`The exported .cube holds the colour part of the look (exposure, balance, channel mixer, curve or stock, colour, hue curves, loaded LUT) as a 33-point LUT. Its input: ${CUBE_IN[cubeInKey()].note}. Grain, halation, aberration, softness and vignette are spatial and stay in Ernest Lab.`; };
  sel.addEventListener("change",()=>{ try{ localStorage.setItem("filmlab.cubeIn",sel.value); }catch(e){} note(); });
  note(); })();

/* ---------------- Looks / JSON ---------------- */
/* look.json format: 1 = v0.1 (no "format" field), 2 = v0.2 (scene-linear working space),
   3 = v0.3 (emulsion grain layers: gAmt*, gSize*, gClump*; older files get the colour-negative defaults).
   The slider values mean the same in both, so format 1 loads unchanged. Future changes migrate here. */
const LOOK_FORMAT=3;
function migrateLook(j){ const f=+j.format||1; if (f>LOOK_FORMAT) toast("This look was saved by a newer Ernest Lab; some settings may be ignored.",4000);
  /* v1.6: light values in a pre-1.6 look without a stock were inert; keep them so (emulated lights start at 1.6) */
  const ver=String(j.appVersion||"0").split(".").map(Number); if (ver[0]<1 || (ver[0]===1 && (ver[1]||0)<6)) plInert(j.values||j);
  return j; }
/* string settings (v1.4: the measured stock key) load only when they name something that exists */
const okStr=(k,v)=>typeof DEF[k]==="string" && typeof v==="string" && (k!=="stock" || v==="" || !!STOCK_LIB[v]);
function lookJSON(){ return {app:"Ernest Lab", appVersion:APP_VERSION, format:LOOK_FORMAT, name:presetName, base:presetName, strength:lookMix, values:Object.fromEntries(Object.keys(DEF).map(k=>[k, typeof DEF[k]==="string" ? String(base[k]||"") : +(+base[k]).toFixed(4)]))}; }
$("preset").addEventListener("change",ev=>{ const v=ev.target.value; applyPreset(v.slice(2), v.startsWith("u:")); });
$("mix").addEventListener("input",ev=>{ lookMix=+ev.target.value; $("mixOut").textContent=Math.round(lookMix*100)+"%"; presetLabelSync(); schedule(); });
$("btnReset").addEventListener("click",()=>{ base=Object.assign({},presetVals); lookMix=1; syncUI(); schedule(); });
$("btnSaveLook").addEventListener("click",()=>{
  const n=$("lookName").value.trim(); if(!n){ toast("Type a name for the look first."); $("lookName").focus(); return; }
  userLooks[n]=Object.assign({},base); saveUserLooks(); presetName=n; presetVals=Object.assign({},base); buildPresetSelect(); $("preset").value="u:"+n; $("btnDelLook").disabled=false; $("lookName").value=""; markChanged(); toast(`Saved look "${n}" in this browser.`);
});
$("btnDelLook").addEventListener("click",()=>{ const v=$("preset").value; if(!v.startsWith("u:")) return; delete userLooks[v.slice(2)]; saveUserLooks(); buildPresetSelect(); applyPreset(DEFAULT_LOOK,false); $("preset").value="p:"+DEFAULT_LOOK; toast("Look deleted."); });
$("btnJson").addEventListener("click",()=>{ $("jsonText").value=JSON.stringify(lookJSON(),null,2); $("jsonModal").classList.add("open"); });
$("btnCloseJson").addEventListener("click",()=>$("jsonModal").classList.remove("open"));
$("btnCloseSave").addEventListener("click",()=>$("saveModal").classList.remove("open"));
$("btnCopyJson").addEventListener("click",async()=>{ try{ await navigator.clipboard.writeText($("jsonText").value); toast("Copied."); }catch(e){ $("jsonText").select(); toast("Select the text and copy it with Ctrl/Cmd+C."); } });
$("btnApplyJson").addEventListener("click",()=>{
  try{ const j=migrateLook(JSON.parse($("jsonText").value)); const v=j.values||j; for(const k in DEF) if (typeof v[k]==="number" || okStr(k,v[k])) base[k]=v[k]; if (typeof j.strength==="number") lookMix=j.strength; syncUI(); schedule(); $("jsonModal").classList.remove("open"); toast("Look applied."); }
  catch(e){ toast("That text is not valid look JSON."); }
});
/* Load look(s) from .json files: applies the look and adds it to "My looks" in this browser. */
function lookNameFor(j, fileName){
  let n=(typeof j.name==="string"&&j.name.trim()) || "";
  const stem=fileName.replace(/\.json$/i,"").trim();
  if (!n) n = (stem && stem.toLowerCase()!=="look") ? stem : ((typeof j.base==="string"&&j.base.trim()) || "Imported look");
  if (PRESETS[n]) n += " (imported)";
  return n;
}
async function loadLookFiles(files){
  let last=null, ok=0, bad=[];
  for (const f of files){
    try{
      const parsed=JSON.parse(await f.text()); if (parsed && parsed.type==="profile"){ const n=importProfile(parsed,f.name); if (n){ toast(`Loaded profile "${n}" and applied it to this still.`); continue; } }
      const j=migrateLook(parsed); const v=(j&&typeof j.values==="object"&&j.values)||j;
      const vals={}; let hits=0;
      for (const k in DEF) if ((typeof v[k]==="number" && isFinite(v[k])) || okStr(k,v[k])){ vals[k]=v[k]; hits++; }
      if (!hits) throw new Error("no values");
      const n=lookNameFor(j,f.name);
      userLooks[n]=Object.assign({},DEF,vals); last={n, strength:(typeof j.strength==="number"?Math.min(1,Math.max(0,j.strength)):1)}; ok++;
    }catch(e){ bad.push(f.name); }
  }
  if (ok){
    saveUserLooks(); applyPreset(last.n,true); lookMix=last.strength; syncUI(); schedule(); buildPresetSelect(); $("preset").value="u:"+last.n; $("btnDelLook").disabled=false;
    toast(ok===1 ? `Loaded look "${last.n}" and added it to My looks.` : `Loaded ${ok} looks into My looks; showing "${last.n}".`);
  }
  if (bad.length) toast((ok?`Loaded ${ok}. `:"")+`${bad.join(", ")} ${bad.length===1?"is":"are"} not an Ernest Lab look file.`, 4000);
}
const isJsonFile=f=>/\.json$/i.test(f.name)||f.type==="application/json";
function handleDropped(fileList){
  if (exporting){ toast("Finish or cancel the export first, then add files."); return; }
  const sess=[...fileList].find(isSessionFile); if (sess){ openSessionFile(sess); return; }
  const all=[...fileList], looks=all.filter(isJsonFile), imgs=all.filter(f=>!isJsonFile(f));
  if (looks.length) loadLookFiles(looks);
  if (imgs.length || !looks.length) addFiles(imgs);
}
$("btnLoadLook").addEventListener("click",()=>$("lookIn").click());
$("lookIn").addEventListener("change",ev=>{ loadLookFiles([...ev.target.files]); ev.target.value=""; });

/* ---------------- Share / copy ----------------
   No direct posting: images never leave the device. Share hands the finished image to the OS share menu
   (Web Share API; on phones this lists Instagram, WhatsApp, TikTok…). Copy puts a PNG on the clipboard for
   pasting into web composers. Each button only shows where the browser supports it; inside the claude.ai
   preview (a sandboxed frame) they usually don't. */
let editStamp=0, shareCache=null;
function shareName(ext){ return `${items[cur].name}_${slug(presetName)}.${ext}`; }
(function initShare(){
  let canFiles=false;
  try{ canFiles = !!(navigator.canShare && navigator.share && navigator.canShare({files:[new File([new Uint8Array(1)],"t.jpg",{type:"image/jpeg"})]})); }catch(e){}
  $("btnShare").hidden=!canFiles;
  $("btnCopy").hidden=!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem && window.isSecureContext);
})();
$("btnShare").addEventListener("click", async()=>{
  if (cur<0) return; const [t,q,ext]=fmtInfo();
  try{
    await exportReady();
    /* Some browsers (Safari) only allow sharing right after the tap: reuse a render made for the same edit. */
    if (!shareCache || shareCache.stamp!==editStamp || shareCache.type!==t){ shareCache={stamp:editStamp,type:t,file:new File([await renderToBlob(t,q)], shareName(ext), {type:t})}; }
    await navigator.share({files:[shareCache.file], title:"Ernest Lab"});
  }catch(err){
    if (err && err.name==="AbortError") return;
    if (err instanceof ExportError){ toast(err.message,5000); return; }
    if (err && err.name==="NotAllowedError") { toast("Ready — tap Share again to open the share menu."); return; }
    toast("Sharing isn't available here. Use Export or Copy image instead.",3600);
  }
});
$("btnCopy").addEventListener("click", async()=>{
  if (cur<0) return; let why=null;
  try{
    await navigator.clipboard.write([new ClipboardItem({"image/png": exportReady().then(()=>renderToBlob("image/png")).catch(e=>{ why=e; throw e; })})]);   /* promise keeps the tap's permission in Safari */
    toast("Image copied — paste it into your post.");
  }catch(err){ toast(why instanceof ExportError ? why.message : "Copying images isn't allowed here. Use Export instead.",3600); }
});

/* ---------------- Clear session ---------------- */
const LUT_NOTE0=$("lutNote").textContent;
async function clearSession(){
  sessForget();   /* also what this browser keeps for next time */
  for (const it of items.splice(0)) releaseItem(it);
  srcItem=null;
  cur=-1;
  if (lutTex){ gl.deleteTexture(lutTex); lutTex=null; } lut=null; lutData=null; lutSize=2; $("lutNote").textContent=LUT_NOTE0;
  for (const id in bypass) if (bypass[id]) setBypass(id,false);
  compare=false; split=-1; showOrig=false; clickOrig=false; $("btnCompare").classList.remove("on"); view.classList.remove("cmp"); if (viewChan) setChan(viewChan); updateBadge();
  const d=DEFAULT_LOOK; applyPreset(d,false); lookMix=1; buildPresetSelect(); $("preset").value="p:"+d; $("lookName").value="";
  syncUI(); await makeSample(); schedule(); histReset();   /* the images are gone: nothing left to go back to */
  toast("Session cleared, also from this browser's storage. Saved looks are still in My looks.",3600);
}
{ const b=$("btnClear"); let armed=0;
  b.addEventListener("click",()=>{
    if (!armed){ armed=setTimeout(()=>{ armed=0; b.textContent="Clear session"; b.classList.remove("danger"); },3000); b.textContent="Click again to clear"; b.classList.add("danger"); return; }
    clearTimeout(armed); armed=0; b.textContent="Clear session"; b.classList.remove("danger"); clearSession();
  });
}

