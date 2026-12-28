"""The render cache (v1.9) must never show or export anything a full render wouldn't.
Makes random edits (sliders, looks, stocks, Development, crop, LUT, switches, images, zoom, channels) and after each one
compares the cached picture with a full redraw, on screen and in the exported floats, bit for bit.
Usage: python tools/regression/cache_check.py [edits=260] [seed=12345]"""
import asyncio, functools, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
ROOT=str(pathlib.Path(__file__).resolve().parents[2]); N=int(sys.argv[1]) if len(sys.argv)>1 else 260; SEED=int(sys.argv[2]) if len(sys.argv)>2 else 12345
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
JS="""async([N,seed])=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms)), R=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff, pick=a=>a[Math.floor(R()*a.length)];
  const pic=async(name,w,h)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'), g=x.createLinearGradient(0,0,w,h); g.addColorStop(0,'#fff'); g.addColorStop(.5,'#c86030'); g.addColorStop(1,'#081018'); x.fillStyle=g; x.fillRect(0,0,w,h);
    for (let i=0;i<60;i++){ x.fillStyle='hsl('+i*37+',70%,60%)'; x.beginPath(); x.arc((i*397)%w,(i*631)%h,w/60,0,7); x.fill(); } return new File([await new Promise(r=>c.toBlob(r,'image/jpeg',.95))],name,{type:'image/jpeg'}); };
  const px=new Float32Array(800*600*4); for (let i=0;i<px.length;i+=4){ px[i]=(i%977)/977; px[i+1]=(i%613)/613; px[i+2]=(i%331)/331; px[i+3]=1; }
  await addFiles([await pic('a.jpg',900,600),await pic('b.jpg',700,820),new File([await encEXR({w:800,h:600,px},{})],'c.exr')]); await wait(600);
  const hash=u=>{ let h=2166136261; for (let i=0;i<u.length;i++){ h^=u[i]; h=Math.imul(h,16777619); } return h>>>0; };
  const screen=()=>{ render(); const w=canvas.width,h=canvas.height,u=new Uint8Array(w*h*4); gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,u); return hash(new Uint32Array(u.buffer)); };
  const floats=()=>hash(new Uint32Array(renderFloat().px.buffer)), keys=Object.keys(ctlEls), bad=[];
  for (let s=0;s<N;s++){ const r=R(); let what;
    if (r<.45){ const k=pick(keys), p=ctlEls[k].p; base[k]=p[2]+(p[3]-p[2])*R(); syncUI(); what=k; }
    else if (r<.58){ const n=pick(Object.keys(PRESETS)); applyPreset(n,false); await stockReady(); what='look '+n; }
    else if (r<.68){ const d=pick(DEV_PARAMS); setDev(d[0],d[2]+(d[3]-d[2])*R()); what='dev '+d[0]; }
    else if (r<.72){ setDev('fmt',pick(FORMATS)[0]); what='format'; }
    else if (r<.78){ await select(Math.floor(R()*items.length)); what='image'; }
    else if (r<.83){ const g=pick([...GROUPS.map(g=>g.id),'dev']); setBypass(g,!bypass[g]); what='switch '+g; }
    else if (r<.86){ lookMix=R(); what='strength'; }
    else if (r<.89){ setCurve([[-6,-6-R()],[0,R()-.5],[4,3+R()]]); what='curve'; }
    else if (r<.90){ const s=()=>{ const t=pick(['lin','rad','brush','lum','hue']), o=newShape(t,pick(['add','sub','int'])); for (const p of SHAPE_PARAMS[t]) o[p[0]]=p[2]+(p[3]-p[2])*R(); if (t==='brush') o.st=[0,1].map(i=>({r:.02+.1*R(),fe:R(),fl:.3+.7*R(),er:i>0,...(R()<.5?{ed:R()}:{}),p:[R(),R(),R(),R()]})); return o; }; const a=curMasks(); if (a.length>3) setMasks(a.slice(1)); else setMasks([...a,{id:maskId(),name:'x',on:R()<.9,amt:R(),inv:R()<.3,sh:[Object.assign(s(),{op:'add'}),s()],adj:Object.fromEntries(MASK_ADJ.map(p=>[p[0],R()<.4?p[2]+(p[3]-p[2])*R():0]))}]); mkSel=R()<.6&&curMasks().length?pick(curMasks()).id:null; $('masks').open=true; what='masks'; }
    else if (r<.92){ if (lutTex) gl.deleteTexture(lutTex); const n=5, q=.7+R(), d=new Float32Array(n**3*3).map((_,i)=>((Math.floor(Math.floor(i/3)/n**(i%3))%n)/(n-1))**q); lutTex=makeLutTex(n,d); lutSize=n; base.lutMix=R(); what='lut'; }
    else { vz=1+3*R(); vcx=R(); vcy=R(); clampView(); viewChan=Math.floor(R()*5); compare=R()<.3; split=R(); showOrig=R()<.2; what='view'; }
    await wait(0); if (rafId){ cancelAnimationFrame(rafId); rafId=0; }
    stageOff=false; const a=screen(), b=floats(), a2=screen(); stageOff=true; const c=screen(), d=floats(); stageOff=false;
    if (a!==c||b!==d||a2!==a) bad.push(s+': '+what); if (s%40===39) await wait(1700); }   /* 1.7 s: the blur levels are freed at rest */
  return {edits:N, mismatches:bad}; }"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]); pg=await b.new_page(service_workers="block",viewport={"width":1100,"height":760})
        await pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html"); await pg.wait_for_timeout(2500); r=await pg.evaluate(JS,[N,SEED]); await b.close()
    print(r); sys.exit(1 if r["mismatches"] else 0)
asyncio.run(main())
