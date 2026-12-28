"""Undo / redo (v1.10): real mouse, keys and menus, then random edits all the way back and forward again.
Every state must come back exactly: settings and exported floats. Usage: python tools/regression/undo_check.py [edits=80] [seed=4242]"""
import asyncio, functools, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
ROOT=str(pathlib.Path(__file__).resolve().parents[2]); N=int(sys.argv[1]) if len(sys.argv)>1 else 80; SEED=int(sys.argv[2]) if len(sys.argv)>2 else 4242
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
HELP="""()=>{ window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.pic=async(name,w,h,css)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'), g=x.createLinearGradient(0,0,w,h); g.addColorStop(0,'#fff'); g.addColorStop(.5,css); g.addColorStop(1,'#081018'); x.fillStyle=g; x.fillRect(0,0,w,h); return new File([await new Promise(r=>c.toBlob(r,'image/png'))],name,{type:'image/png'}); };
 window.hash=()=>{ const u=new Uint32Array(renderFloat().px.buffer); let h=2166136261; for (let i=0;i<u.length;i++){ h^=u[i]; h=Math.imul(h,16777619); } return h>>>0; };
 window.full=()=>JSON.stringify([base,lookMix,presetName,$('preset').value,Object.keys(bypass).filter(k=>bypass[k]).sort(),lut,items.map(it=>Object.assign({},DEV0,it.dev))]);
 window.names=()=>histPast.map(t=>t.label); }"""
bad=0
def show(n,ok,info=""):
    global bad; bad+=not ok; print("PASS" if ok else "FAIL",n,"" if ok else info,flush=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]); errs=[]
        pg=await b.new_page(service_workers="block",viewport={"width":1300,"height":850}); pg.on("pageerror",lambda e:errs.append(str(e)))
        U=f"http://127.0.0.1:{srv.server_address[1]}/index.html"; await pg.goto(U); await pg.wait_for_timeout(2500); await pg.evaluate(HELP)
        rest=lambda: pg.wait_for_timeout(350)
        await pg.evaluate("async()=>{ await addFiles([await pic('a.png',600,400,'#c63'),await pic('b.png',500,500,'#36c')]); await select(0); await wait(400); }")
        show("adding images and choosing one is not a step", await pg.evaluate("histPast.length===0 && $('btnUndo').disabled"), await pg.evaluate("names()"))
        # one mouse drag with a pause in the middle = one step
        el=pg.locator("#p_con"); await el.scroll_into_view_if_needed(); r=await el.bounding_box(); y=r["y"]+r["height"]/2
        await pg.mouse.move(r["x"]+r["width"]*.5,y); await pg.mouse.down(); await pg.mouse.move(r["x"]+r["width"]*.6,y,steps=4); await pg.wait_for_timeout(700); await pg.mouse.move(r["x"]+r["width"]*.8,y,steps=4); await pg.mouse.up(); await rest()
        show("a slider drag with a pause is one step", await pg.evaluate("names().join()==='Contrast' && base.con>0.3"), await pg.evaluate("[names(),base.con]"))
        # held arrow key = one step
        await el.focus(); await pg.keyboard.down("ArrowRight"); await pg.wait_for_timeout(500)
        for _ in range(4): await pg.keyboard.down("ArrowRight")
        await pg.keyboard.up("ArrowRight"); await rest(); show("a held arrow key is one step", await pg.evaluate("histPast.length===2"), await pg.evaluate("names()"))
        await pg.keyboard.press("Control+z"); await pg.keyboard.press("Control+z"); await rest(); show("Ctrl+Z twice is back to the start", await pg.evaluate("base.con===0 && !histPast.length && histNext.length===2 && +$('p_con').value===0"), await pg.evaluate("[base.con,names()]"))
        await pg.keyboard.press("Control+Shift+Z"); await pg.keyboard.press("Control+y"); show("Ctrl+Shift+Z and Ctrl+Y redo", await pg.evaluate("histPast.length===2 && !histNext.length && base.con>0.3"))
        await pg.fill("#lookName","abc"); await pg.keyboard.press("Control+z"); show("a text box keeps its own undo", await pg.evaluate("histPast.length===2"))
        n0=await pg.evaluate("()=>{ document.activeElement.blur(); return histPast.length; }"); el2=pg.locator("#p_roll"); await el2.scroll_into_view_if_needed(); r1=await el.bounding_box(); r2b=await el2.bounding_box()
        await pg.mouse.click(r1["x"]+20,r1["y"]+r1["height"]/2); await pg.mouse.click(r2b["x"]+60,r2b["y"]+r2b["height"]/2); await rest()
        show("two quick edits are two steps", await pg.evaluate(f"histPast.length==={n0}+2"), await pg.evaluate("names()")); await pg.evaluate("()=>{ undo(); undo(); }")
        # an edit right before undo is a step of its own
        await pg.evaluate("()=>{ document.activeElement.blur(); base.sat=0.4; syncUI(); schedule(); undo(); }"); show("undo right after an edit undoes that edit", await pg.evaluate("base.sat===1 && histNext[0].label==='Saturation' && histPast.length===2"), await pg.evaluate("[base.sat,names()]"))
        await rest()
        r2=await pg.evaluate("""async()=>{ setDev('dMid',0.8); await wait(300); await select(1); await wait(300); undo(); await wait(400); const a=cur===0&&!(items[0].dev.dMid); redo(); await wait(300); return a&&items[0].dev.dMid===0.8&&names().pop()==='Midtones'; }"""); show("undoing Development of another image shows that image", r2)
        r3=await pg.evaluate("""async()=>{ await select(0); $('btnDevAll').click(); await wait(300); const l=names().pop(), on=items[1].dev.dMid===0.8; undo(); await wait(300); const off=!(items[1].dev||DEV0).dMid; redo(); await wait(300); return [l,on,off,items[1].dev.dMid===0.8]; }"""); show("Apply to all is one step", r3[0]=="Midtones" and r3[1:]==[True]*3, r3)
        r4=await pg.evaluate("""async()=>{ $('lookName').value='Mine'; $('btnSaveLook').click(); await wait(300); const n=histPast.length; $('btnDelLook').click(); await wait(300); const gone=!userLooks.Mine; undo(); await wait(300); return {back:!!userLooks.Mine&&$('preset').value==='u:Mine'&&gone, saveNoStep:n===histPast.length}; }"""); show("undo brings back a deleted look; saving one is not a step", all(r4.values()), r4)
        r5=await pg.evaluate("""async()=>{ const n=histPast.length; vz=2; schedule(); $('btnCompare').click(); setChan(1); await wait(300); setChan(1); $('btnCompare').click(); vz=1; await select(1); await wait(300); return histPast.length===n; }"""); show("zoom, before / after, channels and images are not steps", r5)
        r6=await pg.evaluate("""async()=>{ setDev('dHigh',1); await wait(300); removeItem(1); await select(0); await wait(300); const n=histPast.length; undo(); await wait(300); return !!histNext.length && items.length===1 && histPast.length<n-1; }"""); show("a step on a removed image is skipped", r6)
        r7=await pg.evaluate("""async()=>{ base.con=0.1; syncUI(); schedule(); await wait(300); const v=base.con; let tried=0; const p=withLock(async()=>{ await wait(50); undo(); tried=1; await wait(50); }); await p; return tried&&base.con===v; }"""); show("no undo while an export runs", r7)
        # everything, at random, back and forward
        r8=await pg.evaluate("""async([N,seed])=>{ const R=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff, pick=a=>a[Math.floor(R()*a.length)];
          await addFiles([await pic('c.png',420,300,'#3a6'),await pic('d.png',300,420,'#a3a')]); await wait(500); histReset(); const st=[], log=[]; const save=async()=>{ await ensureSource(cur); await stockReady(); do await wait(60); while (histT); st.push([full(),cur,hash()]); };
          await save();
          for (let s=0;s<N;s++){ const r=R(), n=histPast.length; let what;
            if (r<.35){ const k=pick(Object.keys(ctlEls)), P0=ctlEls[k].p; ctlEls[k].inp.value=P0[2]+(P0[3]-P0[2])*R(); if (ctlEls[k].inp.disabled) continue; ctlEls[k].inp.dispatchEvent(new Event('input',{bubbles:true})); what=k; }
            else if (r<.5){ const o=pick([...$('preset').options]); $('preset').value=o.value; $('preset').dispatchEvent(new Event('change',{bubbles:true})); what='preset'; }
            else if (r<.62){ const d=pick(DEV_PARAMS); setDev(d[0],d[2]+(d[3]-d[2])*R()); what=d[0]; }
            else if (r<.67){ $('devFmt').value=pick(FORMATS)[0]; $('devFmt').dispatchEvent(new Event('change',{bubbles:true})); what='fmt'; }
            else if (r<.73){ bypassEls[pick(Object.keys(bypassEls))].b.click(); what='switch'; }
            else if (r<.77){ $('mix').value=R(); $('mix').dispatchEvent(new Event('input',{bubbles:true})); what='mix'; }
            else if (r<.81){ setCurve([[-6,-6-R()],[0,R()-.5],[4,3+R()]]); what='curve'; }
            else if (r<.85){ const g=pick([...$('grainStock').options]); $('grainStock').value=g.value; $('grainStock').dispatchEvent(new Event('change',{bubbles:true})); what='grain stock'; }
            else if (r<.88){ const n0=9; let t='LUT_3D_SIZE 3\\n'; for (let i=0;i<27;i++) t+=[i%3,Math.floor(i/3)%3,Math.floor(i/9)].map(v=>(v/2)**(.8+R()*.01)).join(' ')+'\\n'; const dt=new DataTransfer(); dt.items.add(new File([t],'x'+s+'.cube')); $('lutIn').files=dt.files; $('lutIn').dispatchEvent(new Event('change',{bubbles:true})); await wait(60); what='lut'; }
            else if (r<.92){ $(pick(['btnReset','btnDevReset','btnDevAll'])).click(); what='reset / all'; }
            else { await select(Math.floor(R()*items.length)); what='image'; }
            await save(); if (histPast.length===n){ st.pop(); st[st.length-1]=[full(),cur,hash()]; } else log.push(what+' → '+names().pop()); }
          const bad=[], steps=histPast.length; const check=async(i,dir)=>{ await wait(60); await stockReady(); if (JSON.parse(full()).length!==7||full()!==st[i][0]) bad.push(dir+i+' settings '+log[i]); else { await select(st[i][1]); if (hash()!==st[i][2]) bad.push(dir+i+' picture '+log[i]); } };
          for (let i=steps-1;i>=0;i--){ undo(); await check(i,'undo '); } const top=histPast.length===0; for (let i=1;i<=steps;i++){ redo(); await check(i,'redo '); }
          return {steps, bad, top, labels:log.slice(0,40)}; }""",[N,SEED])
        show(f"{r8['steps']} random steps undone and redone, settings and pictures exact", not r8["bad"] and r8["top"] and r8["steps"]>N/2, r8)
        if "-v" in sys.argv: print(r8["labels"])
        await pg.screenshot(path="/tmp/undo_desktop.png")
        show("Clear session empties the history", await pg.evaluate("async()=>{ await clearSession(); await wait(300); return !histPast.length&&!histNext.length&&$('btnUndo').disabled; }"))
        ph=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers="block"); q=await ph.new_page(); q.on("pageerror",lambda e:errs.append(str(e))); await q.goto(U); await q.wait_for_timeout(2500)
        h0=await q.evaluate("getComputedStyle($('undoPill')).display"); await q.evaluate("()=>{ applyPreset('Warm Muted',false); $('preset').value='p:Warm Muted'; }"); await q.wait_for_timeout(8000); await q.screenshot(path="/tmp/undo_phone.png"); h1=await q.evaluate("getComputedStyle($('undoPill')).display")
        await q.tap("#mUndo"); await q.wait_for_timeout(300); show("phone: the buttons appear with the first edit and work", h0=="none" and h1=="flex" and await q.evaluate("presetName===DEFAULT_LOOK && !showOrig"),[h0,h1])
        show("no page errors", not errs, errs[:4]); await b.close()
    print("all passed" if not bad else f"{bad} failed"); sys.exit(1 if bad else 0)
asyncio.run(main())
