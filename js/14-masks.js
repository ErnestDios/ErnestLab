/* Ernest Lab · js/14-masks.js · masks: the panel, the handles on the picture, painting. The data and shaders are in js/05-masks.js.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Masks panel (v2.0) ----------------
   While a mask is selected (and its section is open), the picture edits the mask: one finger or the left button draws,
   moves or paints, two fingers zoom and pan, the wheel zooms, the middle button (or dragging empty space) pans.
   Done, Esc or closing the section gives the picture back its usual clicks. */
let mkSel=null, mkSh=0, mkFresh=false, mkPick=false, mkView="auto", mkPeek=0, mkSig="", mkCr=null, mkSceneU=null, mkAt=null;
const mkTool={r:0.05,fe:0.6,fl:1,ed:0,er:false};
const curMasks=()=>masksOf(curDev()), selMask=()=>curMasks().find(m=>m.id===mkSel)||null, selShape=()=>{ const m=selMask(); return m?m.sh[Math.min(mkSh,m.sh.length-1)]:null; };
const mkOpen=()=>isPhone()?document.body.dataset.tab==="mask":$("masks").open;
const maskOn=()=>!!selMask() && mkOpen() && !bypass.masks && !exporting && !document.body.classList.contains("fs");
const svg=$("maskSvg"), mkEls={}, mkAdjEls={}, mkToolEls={};

/* ---- edits: always new objects ---- */
function setMasks(a){ const it=items[cur]; if (!it) return; it.dev=Object.assign({},curDev(),{masks:a.length?a:null}); syncDev(); schedule(); }
const editMask=p=>setMasks(curMasks().map(m=>m.id===mkSel?Object.assign({},m,p):m));
const editShape=p=>{ const m=selMask(); if (m) editMask({sh:m.sh.map((s,i)=>i===mkSh?Object.assign({},s,p):s)}); };
function pickMask(id,sh=0){ mkSel=id; mkSh=sh; mkFresh=false; mkPick=false; mkSig=""; syncMasks(); schedule(); }
const count=f=>curMasks().reduce((a,m)=>a+m.sh.filter(f).length,0);
/* a shape to start from, inside the frame as it is cropped now */
function newShape(t,op="add"){
  const c=cropRect(curDev(),srcW,srcH), L=Math.max(srcW,srcH), X=u=>c.x+u*c.w, Y=v=>c.y+v*c.h, s={t,op,inv:false};
  if (t==="lin") Object.assign(s,{x0:X(.5),y0:Y(.15),x1:X(.5),y1:Y(.55)}); else if (t==="rad"){ const r=.28*Math.min(c.w*srcW,c.h*srcH)/L; Object.assign(s,{cx:X(.5),cy:Y(.5),rx:r,ry:r,rot:0}); } else if (t==="brush") s.st=[];
  for (const p of SHAPE_PARAMS[t]) s[p[0]]=p[5]; return s; }
function canAdd(t){ if (count(()=>true)>=SHAPE_MAX){ toast(`Up to ${SHAPE_MAX} shapes on one image.`); return false; } if (t==="brush"&&count(s=>s.t==="brush")>=BRUSH_MAX){ toast(`Up to ${BRUSH_MAX} brushes on one image. Keep painting on one you have.`); return false; } return true; }
const started=t=>{ mkFresh=t==="lin"||t==="rad"; mkPick=t==="lum"||t==="hue"; mkTool.er=false; mkSig=""; if (bypass.masks) setBypass("masks",false); };
function addMask(t){ const a=curMasks(); if (!items[cur]) return; if (a.length>=MASK_MAX){ toast(`Up to ${MASK_MAX} masks on one image.`); return; } if (!canAdd(t)) return;
  let n=1; while (a.some(m=>m.name==="Mask "+n)) n++; const m={id:maskId(),name:"Mask "+n,on:true,amt:1,inv:false,sh:[newShape(t)],adj:maskAdj0()}; mkSel=m.id; mkSh=0; started(t); setMasks([...a,m]);
  toast({lin:"Drag on the picture: full where you start, fading out where you stop.",rad:"Drag from the middle of what you want to change.",brush:"Paint on the picture. Alt erases, [ and ] change the size.",lum:"Click a tone in the picture, or set the range here.",hue:"Click a colour in the picture."}[t],3200); }
function addShape(t,op){ const m=selMask(); if (!m||!canAdd(t)) return; mkSh=m.sh.length; started(t); editMask({sh:[...m.sh,newShape(t,op)]}); }
function dropShape(i){ const m=selMask(); if (!m) return; if (m.sh.length<2){ dropMask(m.id); return; } const sh=m.sh.filter((_,k)=>k!==i); if (sh[0].op!=="add") sh[0]=Object.assign({},sh[0],{op:"add"}); mkSh=Math.max(0,Math.min(mkSh>=i?mkSh-1:mkSh,sh.length-1)); mkFresh=mkPick=false; mkSig=""; editMask({sh}); }
function dropMask(id){ if (mkSel===id){ mkSel=null; mkFresh=mkPick=false; } mkSig=""; setMasks(curMasks().filter(m=>m.id!==id)); }

/* ---- the panel ---- */
function mkRow(p,id,get,set,reset){ const [k,label,mn,mx,st]=p, row=document.createElement("div"); row.className="ctl"; row.innerHTML=`<label for="${id}">${label}</label><input type="range" id="${id}" min="${mn}" max="${mx}" step="${st}"${k==="h"?' class="hue"':""}><output for="${id}"></output>`;
  const inp=row.querySelector("input"), out=row.querySelector("output"), P=["mk_"+k,...p.slice(1)]; inp.addEventListener("input",()=>set(+inp.value)); const r=()=>set(reset===undefined?p[5]:reset); out.addEventListener("dblclick",r); inp.addEventListener("dblclick",r); scrubOut(out,P,get,set);
  return {row,inp,out,show(v){ inp.value=v; out.textContent=fmtVal(p,v); row.classList.toggle("changed",Math.abs(v-(reset===undefined?p[5]:reset))>1e-9); }}; }
function peek(){ mkPeek=performance.now()+900; setTimeout(()=>{ if (performance.now()>=mkPeek) schedule(); },950); }   /* show the mask while its shape is being set */
(function buildMasks(){
  makeSwitch("masks",$("masks").querySelector("summary"),$("masks"));
  for (const t in SHAPE_NAMES){ const b=document.createElement("button"); b.className="btn"; b.textContent=SHAPE_NAMES[t]; b.dataset.t=t; b.addEventListener("click",()=>addMask(t)); $("mkAdd").appendChild(b); }
  const c=$("mkCombine"); for (const [op,l] of [["add","Add"],["sub","Subtract"],["int","Intersect with"]]){ const g=document.createElement("optgroup"); g.label=l; for (const t in SHAPE_NAMES){ const o=document.createElement("option"); o.value=op+":"+t; o.textContent=`${l} ${SHAPE_NAMES[t].toLowerCase()}`; g.appendChild(o); } c.appendChild(g); }
  c.addEventListener("change",()=>{ const [op,t]=c.value.split(":"); c.value=""; if (t) addShape(t,op); });
  const amt=mkEls.amt=mkRow(["amt","Amount",0,1,0.01,1,""],"mk_amt",()=>selMask()?selMask().amt:1,v=>editMask({amt:v})); $("mkAdj").appendChild(amt.row);
  for (const p of MASK_ADJ){ const e=mkAdjEls[p[0]]=mkRow(p,"mk_"+p[0],()=>selMask()?selMask().adj[p[0]]:0,v=>{ const m=selMask(); if (m) editMask({adj:Object.assign({},m.adj,{[p[0]]:v})}); }); $("mkAdj").appendChild(e.row); }
  for (const [k,l,a,b,s,d] of [["r","Size",.002,.3,.001,.05],["fe","Feather",0,1,.01,.6],["fl","Flow",.05,1,.01,1],["ed","Edges",0,1,.01,0]]){ const e=mkToolEls[k]=mkRow([k,l,a,b,s,d,""],"mkt_"+k,()=>mkTool[k],v=>{ mkTool[k]=v; e.show(v); if (k==="ed") $("mkEdNote").hidden=!(v>0); handles(); }); $("mkBrush").insertBefore(e.row,$("mkErase").parentElement); }
  for (const [id,v] of [["mkPaint",false],["mkErase",true]]) $(id).addEventListener("click",()=>{ mkTool.er=v; syncMasks(); });
  document.querySelectorAll("#mkView button").forEach(b=>b.addEventListener("click",()=>{ mkView=b.dataset.v; syncMasks(); schedule(); }));
  $("mkName").addEventListener("change",()=>{ const v=$("mkName").value.trim().slice(0,40); if (v) editMask({name:v}); else syncMasks(); });
  $("mkInv").addEventListener("change",()=>editMask({inv:$("mkInv").checked})); $("mkShInv").addEventListener("change",()=>editShape({inv:$("mkShInv").checked}));
  $("mkPickBtn").addEventListener("click",()=>{ mkPick=!mkPick; syncMasks(); schedule(); });
  $("mkDone").addEventListener("click",()=>pickMask(null)); $("mkDel").addEventListener("click",()=>dropMask(mkSel));
  $("mkDup").addEventListener("click",()=>{ const m=selMask(), a=curMasks(); if (!m) return; if (a.length>=MASK_MAX||count(()=>true)+m.sh.length>SHAPE_MAX||count(s=>s.t==="brush")+m.sh.filter(s=>s.t==="brush").length>BRUSH_MAX){ toast("No room for another one on this image."); return; } const n=Object.assign({},m,{id:maskId(),name:(m.name+" copy").slice(0,40),sh:m.sh.map(s=>Object.assign({},s))}); mkSel=n.id; mkSig=""; setMasks([...a,n]); });
  $("mkZero").addEventListener("click",()=>editMask({amt:1,adj:maskAdj0()}));
  $("mkAll").addEventListener("click",()=>{ const a=curMasks(); items.forEach((it,i)=>{ if (i!==cur) it.dev=Object.assign({},it.dev||DEV0,{masks:a.length?a.map(m=>Object.assign({},m,{id:maskId()})):null}); }); toast(`Masks copied to ${items.length-1} other image${items.length===2?"":"s"}. Shapes keep their place in the frame.`,3200); });
  $("masks").addEventListener("toggle",()=>{ syncMasks(); schedule(); });
})();
function syncMasks(){
  if (!mkEls.amt) return; const a=curMasks(), m=selMask(), s=selShape(); if (mkSel&&!m) mkFresh=mkPick=false; if (m&&mkSh>=m.sh.length) mkSh=m.sh.length-1;
  $("tick-masks").classList.toggle("live",a.some(x=>x.on&&!maskNeutral(x)));
  const sig=JSON.stringify([cur,mkSel,mkSh,a.map(x=>[x.id,x.name,x.on,maskNeutral(x),x.sh.map(z=>[z.t,z.op,z.inv])])]);
  if (sig!==mkSig){ mkSig=sig; const L=$("mkList"); L.innerHTML="";
    for (const x of a){ const r=document.createElement("div"); r.className="mkrow"+(x.id===mkSel?" sel":"")+(x.on?"":" off"); r.innerHTML='<button class="mkeye" role="switch"></button><button class="mkname"><b></b><span></span></button><button class="mkx">✕</button>';
      const [eye,nm,del]=r.children; eye.setAttribute("aria-checked",String(x.on)); eye.title=x.on?"On (also in exports). Click to turn off":"Off. Click to turn on"; eye.setAttribute("aria-label",`${x.name} on or off`); eye.addEventListener("click",()=>setMasks(curMasks().map(y=>y.id===x.id?Object.assign({},y,{on:!y.on}):y)));
      nm.firstChild.textContent=x.name; nm.lastChild.textContent=x.sh.map((z,i)=>(i?{add:"+ ",sub:"− ",int:"∩ "}[z.op]:"")+SHAPE_NAMES[z.t]).join(" ")+(maskNeutral(x)?" · no correction yet":""); nm.addEventListener("click",()=>pickMask(x.id===mkSel?null:x.id)); del.setAttribute("aria-label","Delete "+x.name); del.addEventListener("click",()=>dropMask(x.id)); L.appendChild(r); }
    const S=$("mkShapes"); S.innerHTML=""; if (m) m.sh.forEach((z,i)=>{ const r=document.createElement("div"); r.className="mkrow"+(i===mkSh?" sel":""); r.innerHTML='<select aria-label="How this shape combines"><option value="add">Add</option><option value="sub">Subtract</option><option value="int">Intersect</option></select><button class="mkname"><b></b><span></span></button><button class="mkx">✕</button>';
      const [op,nm,del]=r.children; op.value=z.op; op.disabled=i===0; op.addEventListener("change",()=>{ mkSh=i; editShape({op:op.value}); }); nm.firstChild.textContent=SHAPE_NAMES[z.t]; nm.lastChild.textContent=z.inv?"inverted":""; nm.addEventListener("click",()=>{ mkSh=i; mkFresh=mkPick=false; mkSig=""; syncMasks(); schedule(); }); del.setAttribute("aria-label","Remove this shape"); del.addEventListener("click",()=>dropShape(i)); S.appendChild(r); });
    const P=$("mkParams"); P.innerHTML=""; mkEls.par={}; if (s) for (const p of SHAPE_PARAMS[s.t]){ const e=mkEls.par[p[0]]=mkRow(p,"mks_"+p[0],()=>selShape()?selShape()[p[0]]:0,v=>{ editShape({[p[0]]:v}); peek(); }); P.appendChild(e.row); } }
  $("mkEdit").hidden=!m; $("mkEmpty").hidden=a.length>0; $("mkAll").hidden=!a.length||items.length<2;
  if (m){ if (document.activeElement!==$("mkName")) $("mkName").value=m.name; $("mkInv").checked=m.inv; $("mkShInv").checked=s.inv; mkEls.amt.show(m.amt); for (const p of MASK_ADJ) mkAdjEls[p[0]].show(m.adj[p[0]]); for (const k in mkEls.par) mkEls.par[k].show(s[k]);
    $("mkBrush").hidden=s.t!=="brush"; for (const k in mkToolEls) mkToolEls[k].show(mkTool[k]); $("mkPaint").classList.toggle("on",!mkTool.er); $("mkErase").classList.toggle("on",mkTool.er); { const mv=!edgesOk(); mkToolEls.ed.row.hidden=mv; $("mkEdNote").hidden=mv||!(mkTool.ed>0); }
    const rg=s.t==="lum"||s.t==="hue"; $("mkPickBtn").hidden=!rg; $("mkPickBtn").classList.toggle("on",mkPick); $("mkPickBtn").textContent=mkPick?"Click the picture…":s.t==="hue"?"Pick a colour":"Pick a tone"; }
  document.querySelectorAll("#mkView button").forEach(b=>b.classList.toggle("on",b.dataset.v===mkView)); handles(); }

/* ---- on screen: the overlay (called at the end of every render) and the handles ---- */
function maskScreen(cr,sceneU,key,scr){ mkCr=cr; mkSceneU=sceneU; const m=selMask();
  if (m && maskOn() && scr && !showOrig && viewChan===0){ const busy=mkDrag&&mkDrag.k!=="pan"||performance.now()<mkPeek, mode=mkView==="auto"?(busy||maskNeutral(m)?"red":null):mkView==="off"?null:mkView;
    if (mode && !(m.sh.length===1&&m.sh[0].t==="brush"&&!m.sh[0].st.length&&!m.inv)) drawMaskView(m,mode,cr,sceneU,key,[vcx,vcy,1/vz],compare?Math.max(0,split):0); }
  handles(); }
const geoK=()=>[srcW/Math.max(srcW,srcH),srcH/Math.max(srcW,srcH)];
function toScr(x,y){ const r=canvas.getBoundingClientRect(), o=svg.getBoundingClientRect(), u=(x-mkCr.x)/mkCr.w, v=1-(y-mkCr.y)/mkCr.h; return [r.left-o.left+((u-vcx)*vz+.5)*r.width, r.top-o.top+(.5-(v-vcy)*vz)*r.height]; }
function toSrc(cx,cy){ const [u,v]=imgUv(cx,cy); return [mkCr.x+u*mkCr.w, mkCr.y+(1-v)*mkCr.h]; }
const pxPer=()=>canvas.getBoundingClientRect().width*vz/(mkCr.w*geoK()[0]);   /* screen px for a length of 1 (the long side) */
/* the points of a shape that can be dragged, in source coordinates */
function knobs(s){ const [ax,ay]=geoK();
  if (s.t==="lin") return [["p0",s.x0,s.y0],["p1",s.x1,s.y1],["mv",(s.x0+s.x1)/2,(s.y0+s.y1)/2]];
  if (s.t==="rad"){ const c=Math.cos(s.rot), n=Math.sin(s.rot), at=(k,x,y)=>[k,s.cx+(x*c-y*n)/ax,s.cy+(x*n+y*c)/ay], up=s.ry+26/pxPer(); return [at("rx",s.rx,0),at("rx",-s.rx,0),at("ry",0,s.ry),at("ry",0,-s.ry),at("rot",0,-up),["mv",s.cx,s.cy]]; }
  return []; }
function pinOf(m){ for (const s of m.sh){ if (s.t==="lin") return [(s.x0+s.x1)/2,(s.y0+s.y1)/2]; if (s.t==="rad") return [s.cx,s.cy]; if (s.t==="brush"&&s.st.length) return s.st[0].p.slice(0,2); } return null; }
function handles(){
  const on=maskOn()&&mkCr&&!!srcItem, s=on?selShape():null, geo=!!s&&(s.t==="lin"||s.t==="rad"||s.t==="brush"||mkPick);
  svg.style.display=on?"":"none"; svg.classList.toggle("edit",geo&&!compare); svg.classList.toggle("paint",!!s&&s.t==="brush"); canvas.classList.toggle("masking",on); if (!on) return;
  const f=v=>v.toFixed(1), P=(x,y)=>toScr(x,y).map(f); let h="";
  if (!(s&&s.t==="brush")&&!mkFresh&&!mkPick) for (const m of curMasks()) if (m.id!==mkSel){   /* never in the way of painting, drawing or picking */ const p=pinOf(m); if (p){ const [x,y]=P(...p); h+=`<g class="pin" data-id="${m.id}"><circle cx="${x}" cy="${y}" r="15" class="hit"/><circle cx="${x}" cy="${y}" r="6"/></g>`; } }
  if (!showOrig && s && !(mkFresh&&!mkDrag&&s.t!=="brush")){ const k=pxPer(), [ax,ay]=geoK();
    if (s.t==="lin"){ const a=toScr(s.x0,s.y0), b=toScr(s.x1,s.y1), dx=b[0]-a[0], dy=b[1]-a[1], l=Math.hypot(dx,dy)||1, nx=-dy/l*4000, ny=dx/l*4000, line=(x,y,c)=>`<line x1="${f(x-nx)}" y1="${f(y-ny)}" x2="${f(x+nx)}" y2="${f(y+ny)}" class="${c}"/>`; h+=line(a[0],a[1],"ln")+line((a[0]+b[0])/2,(a[1]+b[1])/2,"ln mid")+line(b[0],b[1],"ln dash"); }
    if (s.t==="rad"){ const [x,y]=toScr(s.cx,s.cy), d=s.rot*180/Math.PI, el=(q,c)=>`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(Math.max(1,s.rx*k*q))}" ry="${f(Math.max(1,s.ry*k*q))}" transform="rotate(${f(d)} ${f(x)} ${f(y)})" class="${c}"/>`; h+=el(1,"ln")+(s.fe>.02&&s.fe<.98?el(1-s.fe,"ln dash"):""); }
    if (!compare) for (const [n,x,y] of knobs(s)){ const [a,b]=P(x,y); h+=`<circle cx="${a}" cy="${b}" r="${n==="mv"?7:5.5}" class="knob ${n}"/>`; } }
  if (s&&s.t==="brush"&&mkAt&&!compare){ const r=mkTool.r*pxPer(), o=svg.getBoundingClientRect(), x=f(mkAt[0]-o.left), y=f(mkAt[1]-o.top); h+=`<circle cx="${x}" cy="${y}" r="${f(r)}" class="ln${mkErasing()?" dash":""}"/><circle cx="${x}" cy="${y}" r="${f(r*(1-mkTool.fe))}" class="ln thin"/>`; if (mkTool.ed>0&&edgesOk()) h+=`<path d="M${x-6} ${y}h12M${x} ${y-6}v12" class="ln"/>`; }   /* with Edges the middle decides: mark it */
  svg.innerHTML=h; }   /* numbers and our own ids only */
let mkAlt=false; const mkErasing=()=>mkTool.er!==mkAlt;

/* ---- pointers on the picture ---- */
let mkDrag=null; const mkPtr=new Map(); let mkPinch=null, mkLast=null;
const pinchOf=()=>{ const [a,b]=[...mkPtr.values()]; return {d:Math.hypot(a[0]-b[0],a[1]-b[1])||1, x:(a[0]+b[0])/2, y:(a[1]+b[1])/2}; };
const r5=v=>Math.round(v*1e5)/1e5;
svg.addEventListener("pointerdown",ev=>{ const pin=ev.target.closest&&ev.target.closest(".pin"); if (pin&&!mkDrag&&ev.button===0){ ev.preventDefault(); pickMask(pin.dataset.id); return; }
  if (!svg.classList.contains("edit")||ev.pointerType==="mouse"&&ev.button>1) return; ev.preventDefault(); svg.setPointerCapture(ev.pointerId); mkPtr.set(ev.pointerId,[ev.clientX,ev.clientY]); mkAlt=ev.altKey; $("hint").classList.add("gone");
  if (mkPtr.size===2){ if (mkDrag&&mkDrag.back&&mkDrag.n<12) setMasks(mkDrag.back); mkDrag=null; const p=pinchOf(); mkPinch={d:p.d,z:vz,uv:imgUv(p.x,p.y)}; return; }   /* a second finger: it was a zoom, not a stroke */
  if (mkPtr.size>2) return; const s=selShape(), [x,y]=toSrc(ev.clientX,ev.clientY), pan=()=>{ mkDrag={k:"pan",x:ev.clientX,y:ev.clientY,cx:vcx,cy:vcy}; };
  if (ev.button===1){ pan(); return; }
  if (mkPick&&(s.t==="lum"||s.t==="hue")){ mkDrag={k:"pick"}; pickAt(x,y); return; }
  if (s.t==="brush"){ if (s.st.length>=2000) return; const p=ev.shiftKey&&mkLast&&mkLast.sh===mkSel+mkSh?[...mkLast.p,r5(x),r5(y)]:[r5(x),r5(y)]; mkDrag={k:"brush",back:curMasks(),n:1,st:s.st,p,s:{r:mkTool.r,fe:mkTool.fe,fl:mkTool.fl,er:mkErasing(),...(mkTool.ed>0&&edgesOk()?{ed:mkTool.ed}:{})}}; editShape({st:[...s.st,Object.assign({p},mkDrag.s)]}); return; }
  if (!mkFresh){ let best=null, bd=ev.pointerType==="mouse"?14:26; for (const [k,a,b] of knobs(s)){ const q=toScr(a,b), o=svg.getBoundingClientRect(), d=Math.hypot(q[0]+o.left-ev.clientX,q[1]+o.top-ev.clientY); if (d<bd){ bd=d; best=k; } }
    if (!best){ pan(); return; } mkDrag={k:best,s,x,y,back:curMasks(),n:0}; return; }
  mkDrag={k:"new",s,x,y,back:curMasks(),n:0}; });
svg.addEventListener("pointermove",ev=>{ mkAt=[ev.clientX,ev.clientY]; mkAlt=ev.altKey; if (!mkPtr.has(ev.pointerId)){ if (selShape()&&selShape().t==="brush") handles(); return; } mkPtr.set(ev.pointerId,[ev.clientX,ev.clientY]);
  if (mkPinch&&mkPtr.size>=2){ const p=pinchOf(), r=canvas.getBoundingClientRect(); vz=mkPinch.z*p.d/mkPinch.d; clampView(); vcx=mkPinch.uv[0]-((p.x-r.left)/r.width-.5)/vz; vcy=mkPinch.uv[1]+((p.y-r.top)/r.height-.5)/vz; clampView(); updZoomUI(); schedule(); return; }
  const D=mkDrag; if (!D) return; const [x,y]=toSrc(ev.clientX,ev.clientY), [ax,ay]=geoK(); D.n=(D.n||0)+1;
  if (D.k==="pan"){ const r=canvas.getBoundingClientRect(); vcx=D.cx-(ev.clientX-D.x)/(r.width*vz); vcy=D.cy+(ev.clientY-D.y)/(r.height*vz); clampView(); schedule(); return; }
  if (D.k==="pick"){ pickAt(x,y); return; }
  if (D.k==="brush"){ const gap=Math.max(mkTool.r*.08,.0006), evs=ev.getCoalescedEvents&&ev.getCoalescedEvents().length?ev.getCoalescedEvents():[ev]; let add=false; for (const e of evs){ const [a,b]=toSrc(e.clientX,e.clientY), n=D.p.length; if (n<8000&&Math.hypot((a-D.p[n-2])*ax,(b-D.p[n-1])*ay)>=gap){ D.p.push(r5(a),r5(b)); add=true; } } if (add) editShape({st:[...D.st,Object.assign({p:D.p},D.s)]}); else handles(); return; }
  const s=D.s, dx=x-D.x, dy=y-D.y, far=Math.hypot(dx*ax,dy*ay)*pxPer(); if (D.k==="new"&&far<5) return; if (D.k!=="new"&&!D.go&&far<3) return; D.go=true;
  const snap=(x0,y0,x1,y1)=>{ if (!ev.shiftKey) return [x1,y1]; const gx=(x1-x0)*ax, gy=(y1-y0)*ay, l=Math.hypot(gx,gy), a=Math.round(Math.atan2(gy,gx)/(Math.PI/12))*(Math.PI/12); return [x0+Math.cos(a)*l/ax,y0+Math.sin(a)*l/ay]; };
  if (s.t==="lin"){ if (D.k==="new"){ const [a,b]=snap(D.x,D.y,x,y); editShape({x0:D.x,y0:D.y,x1:a,y1:b}); } else if (D.k==="mv") editShape({x0:s.x0+dx,y0:s.y0+dy,x1:s.x1+dx,y1:s.y1+dy}); else if (D.k==="p0"){ const [a,b]=snap(s.x1,s.y1,x,y); editShape({x0:a,y0:b}); } else { const [a,b]=snap(s.x0,s.y0,x,y); editShape({x1:a,y1:b}); } return; }
  const least=.004; if (D.k==="new"){ let rx=Math.max(least,Math.abs(dx)*ax*1.0), ry=Math.max(least,Math.abs(dy)*ay); if (ev.shiftKey||Math.min(rx,ry)<Math.max(rx,ry)*.12) rx=ry=Math.hypot(dx*ax,dy*ay); editShape({cx:D.x,cy:D.y,rx,ry,rot:0}); return; }
  if (D.k==="mv"){ editShape({cx:s.cx+dx,cy:s.cy+dy}); return; }
  const gx=(x-s.cx)*ax, gy=(y-s.cy)*ay, c=Math.cos(s.rot), n=Math.sin(s.rot); if (D.k==="rot"){ let a=Math.atan2(gy,gx)+Math.PI/2; if (ev.shiftKey) a=Math.round(a/(Math.PI/12))*(Math.PI/12); editShape({rot:Math.atan2(Math.sin(a),Math.cos(a))}); return; }
  const v=Math.max(least,Math.abs(D.k==="rx"?gx*c+gy*n:-gx*n+gy*c)), q=v/s[D.k]; editShape(ev.shiftKey?{rx:Math.max(least,s.rx*q),ry:Math.max(least,s.ry*q)}:{[D.k]:v}); });
function mkUp(ev){ if (!mkPtr.delete(ev.pointerId)) return; if (mkPtr.size<2) mkPinch=null; const D=mkDrag; if (mkPtr.size||!D) return; mkDrag=null;
  if (D.k==="brush") mkLast={sh:mkSel+mkSh,p:D.p.slice(-2)}; if (D.k==="new") mkFresh=false; if (D.k==="pick") mkPick=false; if (ev.pointerType!=="mouse") mkAt=null; syncMasks(); schedule(); }
svg.addEventListener("pointerup",mkUp); svg.addEventListener("pointercancel",mkUp); svg.addEventListener("pointerleave",ev=>{ if (!mkPtr.has(ev.pointerId)){ mkAt=null; handles(); } });
svg.addEventListener("contextmenu",ev=>ev.preventDefault()); svg.addEventListener("dblclick",ev=>ev.stopPropagation());
/* pickers: a colour sets hue; a tone sets a range around it */
function pickAt(x,y){ if (!mkSceneU||x<0||y<0||x>1||y>1) return; const q=maskPick(x,y,mkSceneU,mkCr), s=selShape();
  if (s.t==="hue"){ if (q.s<.03){ toast("That spot is grey: it has no colour to follow.",1800); return; } editShape({h:Math.round(q.h),mi:+Math.min(.6,q.s*.5).toFixed(2)}); }
  else { const w=Math.max(.06,(s.hi-s.lo)>=.35?.12:(s.hi-s.lo)/2); editShape({lo:+Math.max(0,q.l-w).toFixed(2),hi:+Math.min(1,q.l+w).toFixed(2)}); } }
document.addEventListener("keydown",ev=>{ if (!maskOn()||ev.ctrlKey||ev.metaKey||document.querySelector(".modal.open")) return; if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&document.activeElement.type!=="range") return;
  if (ev.key==="Alt"){ mkAlt=true; if (selShape().t==="brush"){ ev.preventDefault(); handles(); } return; }
  if (ev.key==="["||ev.key==="]"){ ev.preventDefault(); mkTool.r=Math.min(.3,Math.max(.002,mkTool.r*(ev.key==="]"?1.15:1/1.15))); syncMasks(); }
  else if (ev.code==="KeyO"){ ev.preventDefault(); mkView=mkView==="red"?"off":"red"; syncMasks(); schedule(); }
  else if (ev.key==="Delete"||ev.key==="Backspace"){ ev.preventDefault(); dropShape(mkSh); }
  else if (ev.key==="Escape"){ ev.preventDefault(); if (mkPick){ mkPick=false; syncMasks(); } else pickMask(null); } });
document.addEventListener("keyup",ev=>{ if (ev.key==="Alt"){ mkAlt=false; if (maskOn()) handles(); } });
