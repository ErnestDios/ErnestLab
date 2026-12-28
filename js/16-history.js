/* Ernest Lab · js/16-history.js · undo and redo.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Undo / redo (v1.10) ----------------
   Every edit goes through many hands (sliders, wheels, curves, menus, Reset, loaded looks, Apply to all…), so nothing
   records itself. Instead the whole editable state is compared with the last one known whenever a gesture ends (pointer
   and keys up, then a short rest): if it differs, that is one step. A new control is undoable without doing anything.
   State = the look (values, strength, menu, section switches, LUT) and, per image, Development, EXR layer and sequence
   fps. Not in it: which image is shown, zoom, before / after, channels, adding or removing images, saved looks. */
const HIST_MAX=200;
let histPast=[], histNext=[], histCur=null, histT=0;
const histHeld=new Set();   /* pointers and keys that are down: the gesture isn't over */
function histSnap(){
  return {base:Object.assign({},base), mix:lookMix, name:presetName, vals:presetVals, menu:$("preset").value, grain:$("grainStock").value,
    off:Object.keys(bypass).filter(k=>bypass[k]).sort(), lut, lutData, lutSize, lutNote:$("lutNote").textContent,
    items:new Map(items.map(it=>[it,{dev:it.dev||DEV0, layer:it.layer??null, fps:it.seq?it.fps:0}]))}; }
const histLook=s=>JSON.stringify([s.base,s.mix,s.off]);
const histDev=(a,b)=>a.dev===b.dev || JSON.stringify(Object.assign({},DEV0,a.dev))===JSON.stringify(Object.assign({},DEV0,b.dev));
/* images whose settings differ; only those in both states (adding or removing one is not a step) */
const histItems=(a,b)=>[...a.items].filter(([it,x])=>{ const y=b.items.get(it); return y && !(histDev(x,y) && x.layer===y.layer && x.fps===y.fps); }).map(([it])=>it);
const histDiffers=(a,b)=>histLook(a)!==histLook(b) || a.lutData!==b.lutData || histItems(a,b).length>0;

/* what a step did, in the words of the panel */
const DEV_NAMES=Object.assign(Object.fromEntries(DEV_PARAMS.map(p=>[p[0],p[1]])),{fmt:"Format",orient:"Orientation",inCS:"Input colour",rawHL:"Clipped highlights"});
function histLabel(a,b){
  if (a.lutData!==b.lutData) return b.lutData ? "LUT "+b.lut : "Remove LUT";
  const ks=Object.keys(b.base).filter(k=>a.base[k]!==b.base[k]);
  if (a.name!==b.name && ks.length) return "Look "+b.name;
  if (ks.length===1 || ks.length && ks.every(k=>k===ks[0]||NONMIX.includes(k)&&!DEF_GROUP[k])){ const k=ks[0];
    if (/^hh/.test(k)) return "Hue curve · "+HC_NAMES[+k.slice(2)]; if (/^hs/.test(k)) return "Saturation curve · "+HC_NAMES[+k.slice(2)];
    if (MIX_KEYS.includes(k)||k==="mxLum") return "Channel mixer"; if (k==="stock") return "Film stock"; if (k==="gGauge") return "Gauge"; if (k==="halPhys") return "Halation model";
    const p=DEF_GROUP[k]; return p ? p[1] : "Look settings"; }
  if (ks.length){ if (ks.every(k=>b.base[k]===b.vals[k])) return "Reset look"; if (ks.includes("stock")) return "Film stock";
    if (ks.every(k=>MIX_KEYS.includes(k)||k==="mxLum")) return "Channel mixer";
    const g=new Set(ks.map(k=>DEF_GROUP[k]&&DEF_GROUP[k][0]).filter(Boolean)); return g.size===1 ? [...g][0] : "Look settings"; }
  if (a.mix!==b.mix) return "Look strength";
  const sw=[...new Set([...a.off,...b.off])].filter(k=>a.off.includes(k)!==b.off.includes(k));
  if (sw.length){ const g=GROUPS.find(x=>x.id===sw[0]); return `${g?g.title:"Development"} ${b.off.includes(sw[0])?"off":"on"}`; }
  const its=histItems(a,b); if (its.length>1) return `Development on ${its.length} images`;
  const x=a.items.get(its[0]), y=b.items.get(its[0]); if (x.layer!==y.layer) return "EXR layer"; if (x.fps!==y.fps) return "Frame rate";
  const X=Object.assign({},DEV0,x.dev), Y=Object.assign({},DEV0,y.dev), d=Object.keys(Y).filter(k=>JSON.stringify(X[k])!==JSON.stringify(Y[k]));
  if (d.length===1 && d[0]==="masks") return maskStep(masksOf(X),masksOf(Y)); if (d.includes("fmt")) return "Format"; if (d.some(k=>/^(profile|curve|curveName)$/.test(k)) && d.length<=3) return "Tone curve";
  if (d.length===1 && DEV_NAMES[d[0]]) return DEV_NAMES[d[0]];
  return devActive(Y) ? "Development" : "Reset Development"; }
function maskStep(a,b){
  if (b.length>a.length) return "Add mask"; if (b.length<a.length) return "Delete mask"; const i=b.findIndex((m,k)=>JSON.stringify(m)!==JSON.stringify(a[k])), x=a[i], y=b[i]; if (!x||!y) return "Masks"; if (x.id!==y.id) return "Masks";
  const ks=MASK_ADJ.filter(p=>x.adj[p[0]]!==y.adj[p[0]]); if (ks.length) return `${y.name} · ${ks.length===1?ks[0][1]:"correction"}`; if (x.on!==y.on) return `${y.name} ${y.on?"on":"off"}`; if (x.amt!==y.amt) return `${y.name} · Amount`; if (x.name!==y.name) return "Rename mask"; if (x.inv!==y.inv) return `${y.name} · Invert`;
  if (y.sh.length!==x.sh.length) return `${y.name} · ${y.sh.length>x.sh.length?"add":"remove"} shape`; const s=y.sh.findIndex((q,k)=>JSON.stringify(q)!==JSON.stringify(x.sh[k])); return `${y.name} · ${s<0?"shape":y.sh[s].t==="brush"&&y.sh[s].st!==x.sh[s].st&&y.sh[s].op===x.sh[s].op?(y.sh[s].st[y.sh[s].st.length-1]||{}).er?"erase":"brush stroke":SHAPE_NAMES[y.sh[s].t].toLowerCase()}`; }
const DEF_GROUP=Object.fromEntries(GROUPS.flatMap(g=>g.params.map(p=>[p[0],[g.title,p[1]]])));

/* ---- recording ---- */
function histCommit(){
  clearTimeout(histT); histT=0; const now=histSnap();
  if (histCur && histDiffers(histCur,now)){ histPast.push({before:histCur, after:now, label:histLabel(histCur,now)}); if (histPast.length>HIST_MAX) histPast.shift(); histNext=[]; }
  histCur=now; histUI(); if (typeof sessTick==="function") sessTick(); }
function histTick(){ if (!histCur) return; clearTimeout(histT); histT=setTimeout(()=>{ if (histHeld.size) histTick(); else histCommit(); },180); }
function histReset(){ clearTimeout(histT); histT=0; histPast=[]; histNext=[]; histCur=histSnap(); histUI(); }
/* ---- going back and forth ---- */
function histApply(s){
  const was=histSnap(), lookToo=histLook(was)!==histLook(s)||was.lutData!==s.lutData;
  if (lookToo){
    base=Object.assign({},s.base); lookMix=s.mix; presetName=s.name; presetVals=s.vals;
    if (!PRESETS[presetName] && !userLooks[presetName]){ userLooks[presetName]=Object.assign({},s.vals); saveUserLooks(); }   /* back to before a look was deleted */
    if (lutData!==s.lutData){ if (lutTex) gl.deleteTexture(lutTex); lut=s.lut; lutData=s.lutData; lutSize=s.lutSize; lutTex=lutData?makeLutTex(lutSize,lutData):null; $("lutNote").textContent=s.lutNote; }
    for (const id in bypassEls) if (!!bypass[id]!==s.off.includes(id)) setBypass(id,s.off.includes(id));
    buildPresetSelect(); $("preset").value=s.menu; if (!$("preset").value) $("preset").value=(PRESETS[presetName]?"p:":"u:")+presetName; $("btnDelLook").disabled=!$("preset").value.startsWith("u:");
    syncUI(); $("grainStock").value=s.grain; }
  const ch=histItems(was,s).filter(it=>items.includes(it));
  for (const it of ch){ const v=s.items.get(it), cs=(it.dev||DEV0).inCS; it.dev=Object.assign({},DEV0,v.dev);
    if (v.fps && it.fps!==v.fps) setSeqFps(it,v.fps);
    if ((it.layer??null)!==v.layer) setLayer(it,v.layer); else if (cs!==it.dev.inCS) inCsThumb(it); }
  /* Development of an image that isn't on screen: show it, so the change is seen */
  if (ch.length && !ch.includes(items[cur])) select(items.indexOf(ch[0])); else if (ch.length) syncDev();
  schedule(); return lookToo||ch.length>0; }
function histGo(back){
  if (exporting || !histCur || [...histHeld].some(h=>h[0]==="p")) return;   /* not in the middle of a drag */
  if (histT) histCommit();   /* the edit just made is a step of its own */
  const from=back?histPast:histNext, to=back?histNext:histPast;
  while (from.length){ const t=from.pop(); to.push(t);
    if (histApply(back?t.before:t.after)){ clearTimeout(histT); histT=0; histCur=histSnap(); histUI(); toast(`${back?"Undo":"Redo"}: ${t.label}`,1500); return; } }   /* a step on an image since removed changes nothing: go on to the next */
  histCur=histSnap(); histUI(); }
const undo=()=>histGo(true), redo=()=>histGo(false);

/* ---- buttons and keys ---- */
const MAC=/Mac|iPhone|iPad/.test(navigator.platform||"");
function histUI(){
  const u=histPast[histPast.length-1], r=histNext[histNext.length-1], k=MAC?["⌘Z","⇧⌘Z"]:["Ctrl+Z","Ctrl+Shift+Z"];
  for (const [ids,t,name,key] of [[["btnUndo","mUndo"],u,"Undo",k[0]],[["btnRedo","mRedo"],r,"Redo",k[1]]]) for (const id of ids){ const b=$(id); b.disabled=!t; const s=t?`${name}: ${t.label}`:`Nothing to ${name.toLowerCase()}`; b.title=`${s} (${key})`; b.setAttribute("aria-label",s); }
  $("undoPill").hidden=!u&&!r; if ((u||r) && isPhone()) $("hint").classList.add("gone"); }
for (const [id,f] of [["btnUndo",undo],["mUndo",undo],["btnRedo",redo],["mRedo",redo]]) $(id).addEventListener("click",f);
document.addEventListener("keydown",ev=>{
  if (!(MAC?ev.metaKey:ev.ctrlKey) || ev.altKey) return; const z=ev.key.toLowerCase(); if (z!=="z" && !(z==="y"&&!MAC)) return;
  const a=document.activeElement; if (document.querySelector(".modal.open") || a.tagName==="TEXTAREA" || a.tagName==="INPUT" && !/^(range|checkbox|button)$/.test(a.type)) return;   /* text boxes keep their own undo */
  ev.preventDefault(); if (z==="y"||ev.shiftKey) redo(); else undo(); });
/* a gesture: from the first pointer or key down to the last one up */
const histUp=id=>{ histHeld.delete(id); histTick(); };
const histNew=()=>{ if (histT && !histHeld.size) histCommit(); };   /* a new gesture closes the step before it, however fast they follow */
addEventListener("pointerdown",ev=>{ histNew(); histHeld.add("p"+ev.pointerId); },true);
for (const n of ["pointerup","pointercancel"]) addEventListener(n,ev=>histUp("p"+ev.pointerId),true);
addEventListener("keydown",ev=>{ if (/^(Arrow|Page|Home|End)/.test(ev.key) && !histHeld.has("k"+ev.code)){ histNew(); histHeld.add("k"+ev.code); } },true);
addEventListener("keyup",ev=>histUp("k"+ev.code),true);
addEventListener("blur",()=>{ histHeld.clear(); histTick(); });
for (const n of ["input","change","click","dblclick"]) addEventListener(n,histTick,true);
histReset();
