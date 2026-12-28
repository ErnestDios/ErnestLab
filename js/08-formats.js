/* Ernest Lab · js/08-formats.js · export formats (PNG 16, TIFF 16, DPX, Cineon, OpenEXR, same as source), file names, folder / zip output.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Export formats (v1.3) ----------------
   What every format holds: the finished picture, film look and display rendering included, as you see it on an sRGB
   screen. High-bit formats read the graded image from the GPU as floats (half-float target, ~11 bits), so gradients
   and grain keep their precision instead of being quantised to 8 bits first.
   · PNG 16 / TIFF 16 / DPX: display-referred sRGB code values (DPX tagged Rec.709 video, which reads back as display).
   · Cineon: the same light as Cineon printing density (display white = 685, black = 95), so a Cineon read gives it back.
   · OpenEXR: the same light linearised (sRGB decoded), Rec.709 chromaticities, half, ZIP: view it in Nuke / Resolve with
     a plain sRGB view (not an ACES / Filmic / AgX one, which would tone-map the film look a second time).
   · Same as source: each file in its own type when it can be written: JPEG, PNG (16-bit stays 16), WebP, EXR, DPX
     (10 or 16-bit like the source), Cineon; camera RAW → TIFF 16-bit; anything else → JPEG. */
const XF={   /* export formats: ext, label, bytes per pixel (size estimate), high = read floats from the GPU */
  jpg:  {ext:"jpg", name:"JPEG · quality 95", bpp:0.5},
  png:  {ext:"png", name:"PNG · 8-bit", bpp:2},
  png16:{ext:"png", name:"PNG · 16-bit", bpp:4, high:1},
  webp: {ext:"webp",name:"WebP", bpp:0.3},
  tif16:{ext:"tif", name:"TIFF · 16-bit", bpp:6, high:1},
  dpx10:{ext:"dpx", name:"DPX · 10-bit", bpp:4, high:1},
  dpx16:{ext:"dpx", name:"DPX · 16-bit", bpp:6, high:1},
  cin:  {ext:"cin", name:"Cineon · 10-bit log", bpp:4, high:1},
  exr:  {ext:"exr", name:"OpenEXR · half, linear", bpp:3, high:1},
};
const srcExt=it=>{ const f=it.seq?it.frames[0]:it.file; const m=f&&f.name.match(/\.([^.]+)$/); return m?m[1].toLowerCase():"jpg"; };
/* the format a source is written back as ("Same as source") */
function fmtForSource(it){
  const e=srcExt(it), k=it.seq?it.kind:it.exr?"exr":it.dpx?"dpx":it.raw?"raw":"img";
  if (k==="exr") return "exr";
  if (k==="dpx") return e==="cin" ? "cin" : ((it.info&&it.info.bits)>10 ? "dpx16" : "dpx10");
  if (k==="raw") return "tif16";
  if (e==="png") return it.png16 ? "png16" : "png";
  if (e==="webp") return "webp";
  return "jpg";
}
const fmtFor=(it,choice)=>choice==="src"?fmtForSource(it):choice;

/* ---- reading the graded image back from the GPU ----
   v1.9: as the half floats the GPU holds where the browser allows it (the same values as before in half the memory), and
   without drawing the screen: the graded picture is all it needs. */
function renderFloat(){
  render(true);
  const w=T.A.w, h=T.A.h, n=w*h; let px;
  gl.bindFramebuffer(gl.FRAMEBUFFER,T.A.fb);
  if (hasFloat){
    if (gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT)===gl.RGBA && gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE)===gl.HALF_FLOAT){
      px=new Uint16Array(n*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.HALF_FLOAT,px); }
    else { px=new Float32Array(n*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,px); } }
  else { const b=new Uint8Array(n*4); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b); px=new Float32Array(n*4); for (let i=0;i<n*4;i++) px[i]=b[i]/255; }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {w,h,px};   /* RGBA, row 0 = bottom of the image (GL); display-encoded sRGB */
}
/* ---- encoding away from the page (v1.9): js/08-encode.js as a worker, started on the first high-bit export. Where a
   worker can't start (the app opened from disk), the same code runs on the page, as before. ---- */
let encW=null, encId=0; const encWait=new Map();
function encWorker(){ return encW||(encW=new Promise(res=>{
  let w, on=false; const none=()=>{ if (!on){ on=true; if (w) w.terminate(); res(null); } }, t=setTimeout(none,8000);
  try{ w=new Worker(new URL(`js/08-encode.js?v=${APP_VERSION}`,document.baseURI).href); }catch(e){ clearTimeout(t); none(); return; }
  w.onmessage=e=>{ const d=e.data; if (d.ready){ clearTimeout(t); if (!on){ on=true; res(w); } return; }
    const j=encWait.get(d.id); if (!j) return; encWait.delete(d.id); d.error?j.rej(new Error(d.error)):j.res(d.data); };
  w.onerror=e=>{ e.preventDefault(); clearTimeout(t); if (!on){ none(); return; }   /* it died at work (out of memory): say so, start a new one next time */
    encW=null; w.terminate(); for (const j of encWait.values()) j.rej(new Error("The export ran out of memory or its encoder crashed. Try a smaller batch or an 8-bit format.")); encWait.clear(); };
})); }
async function encodeAway(f,F,meta){
  const w=await encWorker(); if (!w) return encodeF(f,F,meta);
  return new Promise((res,rej)=>{ const id=++encId; encWait.set(id,{res,rej}); w.postMessage({id,f,F,meta,version:APP_VERSION},[F.px.buffer]); }); }
/* render the current source to one file of format f */
async function encodeCurrent(f,meta){
  await filmReady();
  if (!XF[f].high){
    const [t,q]= f==="png"?["image/png"]: f==="webp"?["image/webp",0.95]:["image/jpeg",0.95];
    const b=await renderToBlob(t,q); return {data:new Uint8Array(await b.arrayBuffer()), ext: f==="webp"&&b.type!=="image/webp" ? "png" : XF[f].ext};
  }
  const F=renderFloat(); glCheck(); const data=await encodeAway(f,F,meta);
  return {data, ext:XF[f].ext};
}

/* ---- names: one file per source; when two sources would give the same name, the source type is added, then a number ---- */
function exportNames(list,choice){
  const look=slug(presetName), base=it=>it.seq?it.name.replace(/\s*\[.*\]$/,""):it.name, out=new Map(), used=new Set();
  const plain=it=>`${base(it)}_${look}.${XF[fmtFor(it,choice)].ext}`;
  const count={}; for (const it of list) count[plain(it).toLowerCase()]=(count[plain(it).toLowerCase()]||0)+1;
  for (const it of list){
    let nm=plain(it); if (count[nm.toLowerCase()]>1) nm=`${base(it)}_${srcExt(it)}_${look}.${XF[fmtFor(it,choice)].ext}`;
    let k=2, stem=nm.replace(/\.[^.]+$/,""), ext=nm.slice(stem.length); while (used.has(nm.toLowerCase())) nm=`${stem}_${k++}${ext}`;
    used.add(nm.toLowerCase()); out.set(it,it.seq?nm.replace(/\.[^.]+$/,""):nm);   /* sequences: a folder of that name */
  }
  return out;
}
/* ---- where the files go: straight into a folder (Chrome / Edge desktop) or one zip ---- */
const canFolder=()=>!!window.showDirectoryPicker && !window.claude;
async function folderSink(){
  const root=await window.showDirectoryPicker({id:"ernestlab-export",mode:"readwrite"}); let n=0;
  return {kind:"folder", async put(path,data){ const parts=path.split("/"); let d=root; for (const p of parts.slice(0,-1)) d=await d.getDirectoryHandle(p,{create:true});
      const fh=await d.getFileHandle(parts[parts.length-1],{create:true}), wr=await fh.createWritable(); await wr.write(data); await wr.close(); n++; },
    async done(){ toast(`Saved ${n} files into ${root.name}.`,4200); } };
}
function zipSink(name){ const files=[]; return {kind:"zip", async put(path,data){ files.push({name:path,data}); },
  async done(){ await offer(name, makeZip(files)); } }; }
const estBytes=(list,choice)=>list.reduce((a,it)=>a+(it.w||1000)*(it.h||1000)*XF[fmtFor(it,choice)].bpp*(it.seq?it.frames.length:1),0);
async function pickSink(list,choice,zipName){
  const est=estBytes(list,choice), seq=list.some(it=>it.seq);
  if (canFolder() && (seq || est>1e9)){
    toast("Choose a folder: the files are saved straight into it.",3200);
    try{ return await folderSink(); }catch(e){ if (e&&e.name==="AbortError") return null; console.warn(e); }
  }
  if (est>3.5e9){ toast("That's too big for a zip in the browser (over 3.5 GB). Use Chrome or Edge on a computer to save straight into a folder, or export fewer frames.",6000); return null; }
  if (est>1.2e9) toast("This is a big export; the zip is built in memory, so keep this tab in front.",4200);
  return zipSink(zipName);
}
/* ---- one export run over some sources (stills and sequences) ---- */
const exportMany=(...a)=>withLock(()=>exportManyRun(...a));
async function exportManyRun(list,choice,label,zipName){
  if (vidConv) return; const sink=await pickSink(list,choice,zipName); if (!sink) return;
  const names=exportNames(list,choice), keep=cur, btn=label; let done=0, total=list.reduce((a,it)=>a+(it.seq?it.frames.length:1),0), cancelled=false; const unread=[];
  const box=$("vExp"), T=$("vExpT"), bar=$("vExpBar"); T.textContent="Preparing…"; box.hidden=false; bar.style.width="0%"; vidConv={cancel(){ cancelled=true; }};
  try{
    for (const it of list){
      const i=items.indexOf(it), f=fmtFor(it,choice), look=presetName;
      if (it.seq){
        cur=i; if (!(await ensureSource(i))){ unread.push(it.name); continue; } it.el.pause();
        const pad=it.pad||4, prefix=it.prefix!=null?it.prefix:(it.name.replace(/\s*\[.*\]$/,"")+".");
        for (let k=0;k<it.frames.length;k++){
          if (cancelled) throw Object.assign(new Error("cancelled"),{name:"cancel"});
          const r=await it.el.frame(k); it.el.prefetch(k,3); it.el.idx=k; seqUpload(it,r); grainFrame=k;
          const num=String(it.nums[k]).padStart(pad,"0"), e=await encodeCurrent(f,{frame:it.nums[k],fps:it.fps,look,file:`${prefix}${num}`});
          await sink.put(`${names.get(it)}/${prefix}${num}.${e.ext}`,e.data);
          done++; bar.style.width=Math.round(done/total*100)+"%"; T.textContent=`${it.name}: frame ${k+1} / ${it.frames.length}`;
        }
        grainFrame=0; it.el.idx=0;
      } else {
        if (cancelled) throw Object.assign(new Error("cancelled"),{name:"cancel"});
        cur=i; if (!(await ensureSource(i))){ unread.push(it.name); continue; }
        T.textContent=`Rendering ${it.name}… (${done+1} / ${total})`;
        const e=await encodeCurrent(f,{look,file:it.name}); let nm=names.get(it); if (!nm.endsWith("."+e.ext)) nm=nm.replace(/\.[^.]+$/,"."+e.ext);
        await sink.put(nm,e.data); done++; bar.style.width=Math.round(done/total*100)+"%";
      }
    }
    if (!done) throw new ExportError(`Nothing was exported: ${unread.join(", ")} couldn't be read.`);
    const lj=lookJSON(); const dv={}; for (const it of list) if (it.dev && (devActive(it.dev)||it.dev.masks)) dv[it.name]=it.dev;
    if (Object.keys(dv).length) lj.development=dv;
    await sink.put("look.json",new TextEncoder().encode(JSON.stringify(lj,null,2)));
    T.textContent= sink.kind==="zip" ? "Zipping…" : "Finishing…"; await sink.done();
    if (unread.length) toast(`Exported without ${unread.join(", ").slice(0,120)}: couldn't be read.`,6000);
  }catch(err){
    if (err && /cancel/i.test(err.name+err.message)) toast("Export cancelled.");
    else { console.error(err); toast(String(err&&err.message||err).slice(0,160),5000); }
  }finally{ vidConv=null; box.hidden=true; select(keep); }
}
/* PNG bit depth, from the file (IHDR byte 24), so "same as source" keeps 16-bit PNGs 16-bit */
async function pngBits(f){ try{ const b=new Uint8Array(await f.slice(0,26).arrayBuffer()); return b[1]===80&&b[2]===78 ? b[24] : 8; }catch(e){ return 8; } }
