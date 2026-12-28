/* Ernest Lab · js/05-masks.js · masks: the data, the shaders, the brush raster. The panel and the handles are in js/14-masks.js.
   Classic script (not a module): files load in order from index.html and share one global scope. */
"use strict";
/* ---------------- Masks (v2.0): local corrections, per image ----------------
   it.dev.masks = [mask…], each {id, name, on, amt, inv, sh:[shape…], adj:{…}}. Treated as immutable: every edit makes new
   objects, so undo, the session and the caches can compare references.
   Where: in scene light, after Development and before the look's exposure, the lens, the grain and the film. A lamp made
   brighter gets more halation and grain follows the new exposure; changing the look never moves a mask.
   Shapes live in the source image's coordinates (0..1 from the top left; lengths as a fraction of the long side), so Format,
   Push in and Reframe don't move them, and they are the same at any size.
     lin   x0,y0 → x1,y1: full at the first line (and before it), nothing from the second
     rad   cx,cy, rx,ry, rot (radians), fe (feather 0..1)
     brush st:[{r, fe, fl (flow), er (eraser), ed (edges 0..1, absent = 0), p:[x,y,x,y…]}…]
     lum   lo,hi (0..1, display brightness), so (softness), sm (smoothness)
     hue   h (degrees), w (width), so, mi (least saturation), sm
   Shapes combine in order: op add (union), sub (minus), int (intersect); each can be inverted, and so can the whole mask.
   Ranges read the developed image before any correction: grading one mask doesn't move another. The correction scales the
   settings with the mask (exposure × mask in stops…), not a mix of two pictures, so a soft edge falls off like light.
   No active mask = the ordinary scene pass, same bytes as before. */
const MASK_MAX=8, SHAPE_MAX=24, BRUSH_MAX=8;
const MASK_ADJ=[["exp","Exposure",-4,4,0.01,0,"EV"],["con","Contrast",-1,1,0.01,0,""],["hi","Highlights",-1.5,1.5,0.01,0,"EV"],["shd","Shadows",-1.5,1.5,0.01,0,"EV"],
  ["temp","Temperature",-1,1,0.01,0,""],["tint","Tint",-1,1,0.01,0,""],["sat","Saturation",-1,1,0.01,0,""],["hue","Hue",-180,180,1,0,"°"]];
const SHAPE_PARAMS={
  lin:[], rad:[["fe","Feather",0,1,0.01,0.5,""]], brush:[],
  lum:[["lo","From",0,1,0.01,0.6,""],["hi","To",0,1,0.01,1,""],["so","Softness",0,0.5,0.01,0.12,""],["sm","Smoothness",0,1,0.01,0.25,""]],
  hue:[["h","Hue",0,360,1,30,"°"],["w","Width",2,120,1,20,"°"],["so","Softness",0,90,1,15,"°"],["mi","Least saturation",0,0.6,0.01,0.12,""],["sm","Smoothness",0,1,0.01,0.25,""]] };
const SHAPE_NAMES={lin:"Linear",rad:"Radial",brush:"Brush",lum:"Luminance",hue:"Colour"};
const maskAdj0=()=>Object.fromEntries(MASK_ADJ.map(p=>[p[0],0]));
const maskNeutral=m=>MASK_ADJ.every(p=>!m.adj[p[0]]);
const masksOf=d=>(d&&d.masks)||[];
/* the ones that change the picture */
function masksActive(d){ if (bypass.masks) return null; const a=masksOf(d).filter(m=>m.on && m.amt>0 && m.sh.length && !maskNeutral(m)); return a.length?a:null; }
/* a short name for an object, for cache keys (a brush can hold thousands of points) */
const refIds=new WeakMap(); let refN=0; const refId=o=>{ let i=refIds.get(o); if (!i) refIds.set(o,i=++refN); return i; };
/* masks from a file or an older session: known fields, sane values */
function cleanMasks(a){
  if (!Array.isArray(a)) return null; const num=(v,lo,hi,d)=>typeof v==="number"&&isFinite(v)?Math.min(hi,Math.max(lo,v)):d, out=[]; let ns=0, nb=0;
  for (const m of a.slice(0,MASK_MAX)){ if (!m||typeof m!=="object") continue; const sh=[];
    for (const s of Array.isArray(m.sh)?m.sh:[]){ if (!s||!Object.prototype.hasOwnProperty.call(SHAPE_PARAMS,s.t)||ns>=SHAPE_MAX) continue; const o={t:s.t, op:["add","sub","int"].includes(s.op)&&sh.length?s.op:"add", inv:!!s.inv};
      if (s.t==="lin") Object.assign(o,{x0:num(s.x0,-3,4,.5),y0:num(s.y0,-3,4,.1),x1:num(s.x1,-3,4,.5),y1:num(s.y1,-3,4,.5)});
      else if (s.t==="rad") Object.assign(o,{cx:num(s.cx,-3,4,.5),cy:num(s.cy,-3,4,.5),rx:num(s.rx,.002,6,.2),ry:num(s.ry,.002,6,.2),rot:num(s.rot,-7,7,0)});
      else if (s.t==="brush"){ if (nb>=BRUSH_MAX) continue; nb++; o.st=(Array.isArray(s.st)?s.st:[]).slice(0,2000).filter(k=>k&&Array.isArray(k.p)&&k.p.length>=2&&k.p.length%2===0&&k.p.length<=20000&&k.p.every(v=>typeof v==="number"&&isFinite(v)&&Math.abs(v)<5)).map(k=>({r:num(k.r,.0005,1,.05),fe:num(k.fe,0,1,.5),fl:num(k.fl,.01,1,1),er:!!k.er,...(num(k.ed,0,1,0)>0?{ed:num(k.ed,0,1,0)}:{}),p:k.p.slice()})); }
      for (const p of SHAPE_PARAMS[s.t]) o[p[0]]=num(s[p[0]],p[2],p[3],p[5]); sh.push(o); ns++; }
    if (!sh.length) continue; const adj=maskAdj0(); for (const p of MASK_ADJ) adj[p[0]]=num(m.adj&&m.adj[p[0]],p[2],p[3],0);
    out.push({id:maskId(), name:typeof m.name==="string"&&m.name?m.name.slice(0,40):"Mask "+(out.length+1), on:m.on!==false, amt:num(m.amt,0,1,1), inv:!!m.inv, sh, adj}); }
  return out.length?out:null; }
const maskId=()=>"m"+Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---- shaders (compiled when the first mask is used) ---- */
const MASK_FN=()=>`
uniform sampler2D uSrc; uniform vec4 uCrop; uniform highp sampler2DArray uBrush;
uniform vec3 uGeo;   /* source width and height over its long side; long side in px */
uniform float uLodMax; uniform int uMN;
uniform vec4 uMA[${MASK_MAX}], uMB[${MASK_MAX}], uMC[${MASK_MAX}];   /* exposure, contrast, highlights, shadows | temperature, tint, saturation, hue | first shape, shapes, inverted, amount */
uniform vec4 uSA[${SHAPE_MAX}], uSB[${SHAPE_MAX}], uSC[${SHAPE_MAX}];   /* type, op, inverted, brush layer | geometry | more */
const vec3 HA=vec3(${HC_A.map(v=>v.toFixed(9)).join(",")}), HB=vec3(${HC_B.map(v=>v.toFixed(9)).join(",")});
vec3 encM(vec3 c){ c=max(c,0.0); return mix(c*12.92, 1.055*pow(c,vec3(1.0/2.4))-0.055, step(vec3(0.0031308),c)); }
/* the developed image around a point, for the ranges: nine taps on the source's smaller copies, so noise and JPEG blocks don't speckle the mask */
vec3 rangeRGB(vec2 uv,float sm){
  float r=sm*sm*0.012; if (r<=0.0) return encM(inputTransform(textureLod(uSrc,uv,0.0).rgb));
  vec2 d=r/uGeo.xy; float l=min(max(log2(r*uGeo.z*0.7),0.0),uLodMax);
  vec3 c=textureLod(uSrc,uv,l).rgb*0.25;
  c+=(textureLod(uSrc,uv+vec2(d.x,0.0),l).rgb+textureLod(uSrc,uv-vec2(d.x,0.0),l).rgb+textureLod(uSrc,uv+vec2(0.0,d.y),l).rgb+textureLod(uSrc,uv-vec2(0.0,d.y),l).rgb)*0.125;
  c+=(textureLod(uSrc,uv+d*0.7071,l).rgb+textureLod(uSrc,uv-d*0.7071,l).rgb+textureLod(uSrc,uv+vec2(d.x,-d.y)*0.7071,l).rgb+textureLod(uSrc,uv+vec2(-d.x,d.y)*0.7071,l).rgb)*0.0625;
  return encM(inputTransform(c)); }
/* hue in degrees on the RGB hexagon (as the hue curves), saturation 0..1, brightness as displayed */
vec3 hsl(vec3 e){ float a=e.r-0.5*(e.g+e.b), b=0.8660254*(e.g-e.b), mx=max(e.r,max(e.g,e.b)); float h=(a*a+b*b)<1e-12 ? 0.0 : degrees(atan(b,a)); return vec3(h<0.0?h+360.0:h, sqrt(a*a+b*b)/max(mx,1e-3), dot(e,W)); }
float up(float a,float b,float x){ return b-a<1e-5 ? step(b,x) : smoothstep(a,b,x); }
float shapeV(int i,vec2 uv){
  vec4 A=uSA[i], B=uSB[i], C=uSC[i]; int t=int(A.x+0.5); float v=0.0;
  if (t==0){ vec2 a=B.xy*uGeo.xy, d=B.zw*uGeo.xy-a; v=1.0-smoothstep(0.0,1.0,dot(uv*uGeo.xy-a,d)/max(dot(d,d),1e-10)); }
  else if (t==1){ vec2 p=(uv-B.xy)*uGeo.xy; float c=cos(C.x), s=sin(C.x); p=vec2(p.x*c+p.y*s,-p.x*s+p.y*c)/B.zw; float px=1.5/(uGeo.z*min(B.z,B.w)); v=1.0-smoothstep(min(1.0-C.y,1.0-px),1.0,length(p)); }
  else if (t==2) v=texture(uBrush,vec3(uv,A.w)).r;
  else { vec3 q=hsl(rangeRGB(uv,C.y));
    if (t==3) v=(B.x<=0.0?1.0:up(B.x-B.z,B.x,q.z))*(B.y>=1.0?1.0:1.0-up(B.y,B.y+B.z,q.z)*step(B.y,q.z));
    else { float d=abs(q.x-B.x); d=min(d,360.0-d); v=(1.0-up(B.y,B.y+B.z,d))*(C.x<=0.0?1.0:up(C.x*0.5,C.x,q.y)); } }
  v=clamp(v,0.0,1.0); return A.z>0.5 ? 1.0-v : v; }
float maskV(int m,vec2 uv){ int a=int(uMC[m].x+0.5), n=int(uMC[m].y+0.5); float v=0.0;
  for (int k=0;k<${SHAPE_MAX};k++){ if (k>=n) break; float s=shapeV(a+k,uv); int op=k==0?0:int(uSA[a+k].y+0.5); v= op==1 ? v*(1.0-s) : op==2 ? v*s : v+s-v*s; }
  return uMC[m].z>0.5 ? 1.0-v : v; }
vec3 maskAdjust(vec3 l,int i,float m){
  vec4 a=uMA[i]*m, b=uMB[i]*m; l=max(l,0.0)*exp2(a.x);
  vec3 wb=vec3(1.0+0.25*b.x,1.0-0.18*b.y,1.0-0.25*b.x); l*=wb/dot(wb,W);
  float y=max(dot(l,W),1e-7), st=log2(y/0.18), x=st;
  x+=(exp2(a.y)-1.0)*3.0*tanh(clamp(x/3.0,-10.0,10.0));   /* contrast: slope around mid grey, easing off three stops away */
  x+=a.w*(1.0-ssd(-5.0,-0.5,x)); x+=a.z*ssd(0.5,3.5,x);
  l*=exp2(x-st);
  if (b.z!=0.0){ float Y=dot(l,W); l=max(Y+(l-Y)*(1.0+b.z),0.0); }
  if (b.w!=0.0){ float Y=dot(l,W); vec3 d=l-Y; float u=d.r-0.5*(d.g+d.b), v=0.8660254*(d.g-d.b), c=cos(b.w), s=sin(b.w); l=max(Y+HA*(u*c-v*s)+HB*(u*s+v*c),0.0); }
  return l; }`;
/* the scene pass with masks in it (replaces P.scene) */
const FS_MSCENE=()=>HEAD+SCENE_FN+MASK_FN()+`
void main(){ vec2 uv=uCrop.xy+vec2(vUv.x,1.0-vUv.y)*uCrop.zw; vec3 s=textureLod(uSrc,uv,0.0).rgb;
  float clip = uInXfer==0 ? smoothstep(0.94,1.0,max(s.r,max(s.g,s.b))) : 0.0;
  vec3 l=inputTransform(s);
  for (int i=0;i<${MASK_MAX};i++){ if (i>=uMN) break; float m=maskV(i,uv)*uMC[i].w; if (m>0.0) l=maskAdjust(l,i,m); }
  o=vec4(stEnc(sceneLinear(l)),clip); }`;
/* one mask as a picture (for the overlay), or one point's hue, saturation and brightness (for the pickers) */
const FS_MVIEW=()=>HEAD+SCENE_FN+MASK_FN()+`
uniform vec3 uPick;
void main(){ if (uPick.z>0.0){ vec3 q=hsl(rangeRGB(uPick.xy,0.35)); o=vec4(q.x/360.0,q.y,q.z,1.0); return; }
  o=vec4(vec3(maskV(0,uCrop.xy+vec2(vUv.x,1.0-vUv.y)*uCrop.zw)),1.0); }`;
const FS_MOVER=HEAD+`
uniform sampler2D uTex; uniform vec3 uView; uniform float uFrom; uniform int uBWv;
void main(){ if (vUv.x<uFrom) discard; float m=texture(uTex,uView.xy+(vUv-0.5)*uView.z).r; o= uBWv==1 ? vec4(vec3(m),1.0) : vec4(0.90,0.10,0.06,m*0.55); }`;
/* a brush stroke: every segment a box around its capsule, the largest coverage wins inside one stroke */
const VS_DAB=`#version 300 es
layout(location=0) in vec4 aSeg; uniform vec3 uRW; flat out vec4 vS; out vec2 vP;
void main(){ vec2 a=aSeg.xy, b=aSeg.zw, d=b-a; float L=length(d), r=uRW.x+1.0; vec2 t=L>1e-4?d/L:vec2(1.0,0.0), n=vec2(-t.y,t.x); int i=gl_VertexID;
  vec2 e=vec2((i==1||i==2||i==4)?1.0:0.0,(i==2||i==4||i==5)?1.0:-1.0); vec2 p=mix(a-t*r,b+t*r,e.x)+n*r*e.y; vS=aSeg; vP=p; gl_Position=vec4(p/uRW.yz*2.0-1.0,0.0,1.0); }`;
const FS_DAB=`#version 300 es
precision highp float; flat in vec4 vS; in vec2 vP; out vec4 o; uniform vec3 uRW, uFF; uniform sampler2D uGuide;   /* radius px, size | feather, flow, edge tolerance (0 = off) */
void main(){ vec2 a=vS.xy, d=vS.zw-a, q=vP-a; float t=clamp(dot(q,d)/max(dot(d,d),1e-8),0.0,1.0), x=length(q-d*t)/uRW.x, v=(1.0-smoothstep(min(1.0-uFF.x,1.0-1.5/max(uRW.x,1.51)),1.0,x))*uFF.y;
  if (uFF.z>0.0 && v>0.0){ vec3 e=textureLod(uGuide,vP/uRW.yz,0.0).rgb-textureLod(uGuide,(a+d*t)/uRW.yz,0.0).rgb; float y=dot(e,vec3(0.2126,0.7152,0.0722)); v*=1.0-smoothstep(0.6,1.3,length(vec4(y,(e-y)*1.6))/uFF.z); }
  o=vec4(v); }`;
/* what "Edges" looks at: the file's own light at the raster's size, without Development (so no slider ever moves a painted
   edge), brought to a middle exposure and display-like steps; then a filter that flattens noise and keeps edges sharp
   (Kuwahara: the calmest of the four squares around the pixel, three times, the second one wider) */
const FS_GUIDE1=()=>HEAD+SCENE_FN+`
uniform sampler2D uSrc; uniform vec3 uG;   /* level to read, last level, gain (0 = measure the average brightness, in stops) */
vec3 lin(vec3 c){ return max(uInXfer==1 ? uInMat*c : uInXfer>=2 ? uInMat*xferToLin(c) : srgbToLin(c),0.0); }
void main(){ if (uG.z<=0.0){ float s=0.0; for (int i=0;i<64;i++) s+=log2(max(dot(lin(textureLod(uSrc,(vec2(i%8,i/8)+0.5)/8.0,max(uG.y-3.0,0.0)).rgb),W),1e-4)); o=vec4(vec3((s/64.0+16.0)/24.0),1.0); return; }
  vec3 c=lin(textureLod(uSrc,vUv,uG.x).rgb)*uG.z; c=c/(1.0+c*0.15);
  o=vec4(clamp(mix(c*12.92,1.055*pow(c,vec3(1.0/2.4))-0.055,step(vec3(0.0031308),c)),0.0,1.0),1.0); }`;
const FS_GUIDE2=`#version 300 es
precision highp float; uniform sampler2D uTex; uniform int uStep; out vec4 o;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), hi=textureSize(uTex,0)-1; float best=1e9; vec3 m=vec3(0.0);
  for (int k=0;k<4;k++){ ivec2 d=ivec2((k&1)*2-1,(k&2)-1); vec3 a=vec3(0.0), b=a;
    for (int j=0;j<16;j++){ vec3 c=texelFetch(uTex,clamp(p+ivec2(j&3,j>>2)*d*uStep,ivec2(0),hi),0).rgb; a+=c; b+=c*c; }
    a/=16.0; b=b/16.0-a*a; float v=b.r+b.g+b.b; if (v<best){ best=v; m=a; } }
  o=vec4(m,1.0); }`;
const FS_STAMP=`#version 300 es
precision highp float; uniform sampler2D uTex; out vec4 o; void main(){ o=vec4(texelFetch(uTex,ivec2(gl_FragCoord.xy),0).r); }`;

/* ---- GL side ---- */
let MG=null;   /* made on first use; dropped after a graphics reset */
function maskGL(){ if (MG) return MG;
  const vao0=gl.getParameter(gl.VERTEX_ARRAY_BINDING), prog=(vs,fs)=>{ const p=gl.createProgram(); for (const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){ const h=gl.createShader(t); gl.shaderSource(h,s); gl.compileShader(h); if (!gl.getShaderParameter(h,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p,h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return {p,u:Object.fromEntries(["uRW","uFF","uTex","uGuide"].map(n=>[n,gl.getUniformLocation(p,n)]))}; };
  MG={scene:compile(FS_MSCENE()), view:compile(FS_MVIEW()), over:compile(FS_MOVER), dab:prog(VS_DAB,FS_DAB), stamp:prog(VS,FS_STAMP), vao0, vao:gl.createVertexArray(), buf:gl.createBuffer(), fbA:gl.createFramebuffer(), fbB:gl.createFramebuffer(), br:null, mv:null, mvKey:"", pick:null};
  gl.bindVertexArray(MG.vao); gl.bindBuffer(gl.ARRAY_BUFFER,MG.buf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0); gl.vertexAttribDivisor(0,1); gl.bindVertexArray(vao0);
  MG.none=gl.createTexture(); bindTex(7,MG.none,gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.R8,1,1,1); gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  MG.blank=gl.createTexture(); bindTex(15,MG.blank); gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8,1,1); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  return MG; }
/* brushes: one layer each in a half-float array, up to 3072 px on the long side whatever the image or screen (the edges are
   soft; the same raster feeds the view and the export). Strokes are replayed only when they change: a new stroke adds to the
   layer, the one being painted is redone from a copy taken just before it. */
const BR_LONG=3072;
function brushLayers(masks,sceneU){
  const sh=[]; for (const m of masks) for (const s of m.sh) if (s.t==="brush") sh.push(s); const at=new Map(sh.map((s,i)=>[s,i])); if (!sh.length) return at;
  const g=maskGL(), long=Math.min(BR_LONG,Math.max(1024,srcW,srcH)), k=long/Math.max(srcW,srcH), w=Math.max(1,Math.round(srcW*k)), h=Math.max(1,Math.round(srcH*k)), fmt=hasFloat?gl.R16F:gl.R8;
  if (!g.br || g.br.w!==w || g.br.h!==h || g.br.n<sh.length){ if (g.br) for (const t of [g.br.tex,g.br.tmp,g.br.back,g.br.guide]) if (t) gl.deleteTexture(t);
    const n=Math.min(BRUSH_MAX,Math.max(sh.length,g.br&&g.br.w===w&&g.br.h===h?g.br.n+1:1)), flat=()=>{ const t=gl.createTexture(); bindTex(15,t); gl.texStorage2D(gl.TEXTURE_2D,1,fmt,w,h); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST); return t; };
    const tex=gl.createTexture(); bindTex(7,tex,gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,fmt,w,h,n); for (const [a,b] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY,a,b);
    g.br={w,h,n,tex,tmp:flat(),back:flat(),done:Array.from({length:n},()=>null),dk:[],bl:-1,bd:null,tg:null,guide:null,gk:""}; }
  const gk=edgesOk()&&sh.some(s=>s.st.some(k=>k.ed>0))?JSON.stringify([srcVer,srcXfer,srcInMat()]):""; if (gk && g.br.gk!==gk) brushGuide(g,gk,sceneU);
  sh.forEach((s,i)=>brushLayer(g,i,s.st,gk)); return at; }
/* Edges need a picture that stays: a mask on video doesn't move, so there the brush paints as if they were off */
const edgesOk=()=>!!srcItem&&!srcItem.video&&!srcItem.seq;
function brushGuide(g,gk,sceneU){ const B=g.br, mk=()=>{ const t=gl.createTexture(); bindTex(15,t); gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGB10_A2,B.w,B.h); for (const [a,b] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,a,b); return t; };
  if (!g.g1){ g.g1=compile(FS_GUIDE1()); g.g2=compile(FS_GUIDE2); } if (!B.guide) B.guide=mk(); const raw=mk(), on=t=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,g.fbA); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); gl.viewport(0,0,B.w,B.h); };
  const long=Math.max(srcW,srcH); maskMips(true); g.pick=g.pick||mkTarget(1,1); const top=srcMip?Math.floor(Math.log2(long)):0; drawTo(g.pick,g.g1,u=>{ sceneU(u); gl.uniform3f(u.uG,0,top,0); }); const avg=Math.pow(2,readPick(g)[0]*24-16);
  on(raw); gl.useProgram(g.g1.p); sceneU(g.g1.u); gl.uniform3f(g.g1.u.uG,srcMip?Math.max(0,Math.log2(long/Math.max(B.w,B.h))):0,top,Math.min(32,Math.max(.25,.18/avg))); gl.drawArrays(gl.TRIANGLES,0,3); maskMips(false);
  const mid=mk(), f=(to,from,step)=>{ on(to); gl.useProgram(g.g2.p); bindTex(15,from); gl.uniform1i(g.g2.u.uTex,15); gl.uniform1i(g.g2.u.uStep,step); gl.drawArrays(gl.TRIANGLES,0,3); }; f(mid,raw,1); f(raw,mid,2); f(B.guide,raw,1); gl.deleteTexture(raw); gl.deleteTexture(mid); B.gk=gk; B.tg=null; }
function brushLayer(g,i,st,gk){
  if (!st.some(s=>s.ed>0)) gk="";   /* strokes without Edges don't depend on the picture */
  const B=g.br, had=B.dk[i]===gk?B.done[i]:null; if (had && had.length===st.length && had.every((s,k)=>s===st[k])) return;
  const layer=fb=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,fb); gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,B.tex,0,i); }, flat=(fb,t)=>{ gl.bindFramebuffer(gl.FRAMEBUFFER,fb); gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0); };
  const copy=back=>{ if (back){ flat(g.fbA,B.back); layer(g.fbB); } else { layer(g.fbA); flat(g.fbB,B.back); } gl.bindFramebuffer(gl.READ_FRAMEBUFFER,g.fbA); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,g.fbB); gl.blitFramebuffer(0,0,B.w,B.h,0,0,B.w,B.h,gl.COLOR_BUFFER_BIT,gl.NEAREST); };
  const starts=(a,n)=>a && a.length>=n && a.slice(0,n).every((s,k)=>s===st[k]);
  gl.disable(gl.SCISSOR_TEST); let k=0;
  if (had && had.length<=st.length && starts(had,had.length)) k=had.length;                     /* strokes were added */
  else if (B.bl===i && B.bk===gk && B.bd.length<=st.length && starts(B.bd,B.bd.length)){ copy(true); k=B.bd.length; }   /* the last one changed or was undone */
  else { layer(g.fbA); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.viewport(0,0,B.w,B.h); const L=Math.max(B.w,B.h);
  for (;k<st.length;k++){ const s=st[k], n=s.p.length/2, r=Math.max(0.6,s.r*L);
    if (k===st.length-1){ copy(false); B.bl=i; B.bk=gk; B.bd=st.slice(0,k); }
    /* the first point as a dot, then a segment to each next one. A stroke being painted only grows, so what is already in tmp stays */
    const ed=gk&&s.ed>0?0.6*Math.pow(0.05/0.6,s.ed):0, T=B.tg, grow=T&&T.p===s.p&&T.i===i&&T.k===k&&T.n<=n&&T.r===r&&T.fe===s.fe&&T.fl===s.fl&&T.ed===ed&&T.gk===gk, from=grow?T.n:0; B.tg={p:s.p,i,k,n,r,fe:s.fe,fl:s.fl,ed,gk};
    const seg=new Float32Array((n-from)*4); let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for (let q=0;q<n;q++){ const x=s.p[2*q]*B.w, y=s.p[2*q+1]*B.h, z=Math.max(0,q-1); x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); if (q>=from) seg.set([s.p[2*z]*B.w,s.p[2*z+1]*B.h,x,y],(q-from)*4); }
    const sx=Math.max(0,Math.floor(x0-r-2)), sy=Math.max(0,Math.floor(y0-r-2)), sw=Math.min(B.w,Math.ceil(x1+r+2))-sx, shh=Math.min(B.h,Math.ceil(y1+r+2))-sy; if (sw<=0||shh<=0){ B.tg=null; continue; }
    flat(g.fbA,B.tmp); gl.scissor(sx,sy,sw,shh); if (!grow){ if (k<st.length-1) gl.enable(gl.SCISSOR_TEST); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT); } gl.enable(gl.SCISSOR_TEST);   /* the last stroke may grow past its box: clear all of tmp for it */
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE,gl.ONE); gl.useProgram(g.dab.p); gl.uniform3f(g.dab.u.uRW,r,B.w,B.h); gl.uniform3f(g.dab.u.uFF,s.fe,s.fl,ed); bindTex(15,ed?B.guide:g.blank); gl.uniform1i(g.dab.u.uGuide,15);
    gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER,g.buf); gl.bufferData(gl.ARRAY_BUFFER,seg,gl.STREAM_DRAW); if (seg.length) gl.drawArraysInstanced(gl.TRIANGLES,0,6,seg.length/4); gl.bindVertexArray(g.vao0);
    layer(g.fbA); gl.blendEquation(gl.FUNC_ADD); if (s.er) gl.blendFunc(gl.ZERO,gl.ONE_MINUS_SRC_COLOR); else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);
    gl.useProgram(g.stamp.p); bindTex(15,B.tmp); gl.uniform1i(g.stamp.u.uTex,15); gl.drawArrays(gl.TRIANGLES,0,3); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); }
  B.done[i]=st.slice(); B.dk[i]=gk; }
const maskSmooth=masks=>masks.some(m=>m.sh.some(s=>(s.t==="lum"||s.t==="hue")));
function maskUniforms(u,g,masks,at,cr){
  gl.uniform1i(u.uSrc,0); gl.uniform4f(u.uCrop,cr.x,cr.y,cr.w,cr.h); bindTex(7,g.br&&at.size?g.br.tex:g.none,gl.TEXTURE_2D_ARRAY); gl.uniform1i(u.uBrush,7);
  const long=Math.max(srcW,srcH); gl.uniform3f(u.uGeo,srcW/long,srcH/long,long); gl.uniform1f(u.uLodMax,srcMip?Math.floor(Math.log2(long)):0); gl.uniform1i(u.uMN,masks.length);
  const A=new Float32Array(MASK_MAX*4), Bm=A.slice(), C=A.slice(), SA=new Float32Array(SHAPE_MAX*4), SB=SA.slice(), SC=SA.slice(); let n=0;
  masks.forEach((m,i)=>{ const a=m.adj; A.set([a.exp,a.con,a.hi,a.shd],i*4); Bm.set([a.temp,a.tint,a.sat,a.hue*Math.PI/180],i*4); const n0=n;
    for (const s of m.sh){ if (n>=SHAPE_MAX) break; const t=["lin","rad","brush","lum","hue"].indexOf(s.t); SA.set([t,["add","sub","int"].indexOf(s.op),s.inv?1:0,t===2?at.get(s)||0:0],n*4);
      if (t===0) SB.set([s.x0,s.y0,s.x1,s.y1],n*4); else if (t===1){ SB.set([s.cx,s.cy,s.rx,s.ry],n*4); SC.set([s.rot,s.fe,0,0],n*4); }
      else if (t===3){ SB.set([Math.min(s.lo,s.hi),Math.max(s.lo,s.hi),s.so,0],n*4); SC.set([0,s.sm,0,0],n*4); } else if (t===4){ SB.set([s.h,s.w,s.so,0],n*4); SC.set([s.mi,s.sm,0,0],n*4); } n++; }
    C.set([n0,n-n0,m.inv?1:0,m.amt],i*4); });
  gl.uniform4fv(u.uMA,A); gl.uniform4fv(u.uMB,Bm); gl.uniform4fv(u.uMC,C); gl.uniform4fv(u.uSA,SA); gl.uniform4fv(u.uSB,SB); gl.uniform4fv(u.uSC,SC); }
/* ranges read smaller copies of the source; the main fetch stays on the full one (textureLod 0) */
function maskMips(on){ bindTex(5,srcTex); if (on && !srcMip && (srcXfer===0||hasFloat)){ gl.generateMipmap(gl.TEXTURE_2D); srcMip=true; } gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,on&&srcMip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR); }
/* the scene pass with these masks. sceneU sets what P.scene also needs */
function drawMasked(target,sceneU,masks,cr){ const g=maskGL(), at=brushLayers(masksOf(curDev()),sceneU), sm=maskSmooth(masks); if (sm) maskMips(true);
  drawTo(target,g.scene,u=>{ sceneU(u); maskUniforms(u,g,masks,at,cr); }); if (sm) maskMips(false); }
/* one mask over the picture on screen: mode "red" or "bw" */
function drawMaskView(mask,mode,cr,sceneU,key,view,from){
  const g=maskGL(), k=Math.min(1,1600/Math.max(cr.W,cr.H)), w=Math.max(1,Math.round(cr.W*k)), h=Math.max(1,Math.round(cr.H*k)), kk=JSON.stringify([refId(mask),key,w,h]);
  if (!g.mv||g.mv.w!==w||g.mv.h!==h){ if (g.mv) freeTarget(g.mv); g.mv=mkTarget(w,h); g.mvKey=""; }
  if (g.mvKey!==kk||stageOff){ const at=brushLayers(masksOf(curDev()),sceneU), sm=maskSmooth([mask]); if (sm) maskMips(true); drawTo(g.mv,g.view,u=>{ sceneU(u); maskUniforms(u,g,[mask],at,cr); gl.uniform3f(u.uPick,0,0,0); }); if (sm) maskMips(false); g.mvKey=kk; }
  gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  drawTo(null,g.over,u=>{ bindTex(0,g.mv.tex); gl.uniform1i(u.uTex,0); gl.uniform3f(u.uView,view[0],view[1],view[2]); gl.uniform1f(u.uFrom,from); gl.uniform1i(u.uBWv,mode==="bw"?1:0); }); gl.disable(gl.BLEND); }
/* the developed image at a point (source coordinates): {h, s, l} */
function maskPick(x,y,sceneU,cr){ const g=maskGL(); g.pick=g.pick||mkTarget(1,1); maskMips(true); drawTo(g.pick,g.view,u=>{ sceneU(u); maskUniforms(u,g,[],new Map(),cr); gl.uniform3f(u.uPick,x,y,1); }); maskMips(false);
  const v=readPick(g); return {h:v[0]*360, s:v[1], l:Math.min(1,v[2])}; }
function readPick(g){ gl.bindFramebuffer(gl.FRAMEBUFFER,g.pick.fb); let v; if (hasFloat){ v=new Float32Array(4); gl.readPixels(0,0,1,1,gl.RGBA,gl.FLOAT,v); } else { const b=new Uint8Array(4); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b); v=[b[0]/255,b[1]/255,b[2]/255]; } gl.bindFramebuffer(gl.FRAMEBUFFER,null); return v; }
