"""The session (v1.11): kept in the browser through reloads, asked about on the next visit, saved to and opened from a file.
Pictures and settings must come back exactly. Usage: python tools/regression/session_check.py [folder with RAW files]"""
import asyncio, functools, glob, hashlib, http.server, json, os, pathlib, sys, tempfile, threading, zipfile
from playwright.async_api import async_playwright
ROOT=str(pathlib.Path(__file__).resolve().parents[2]); RAWS=sorted(glob.glob(sys.argv[1]+"/*")) if len(sys.argv)>1 else []
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(H,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f"http://127.0.0.1:{srv.server_address[1]}/index.html"
HELP="""()=>{ window.wait=ms=>new Promise(r=>setTimeout(r,ms));
 window.pic=async(name,w,h,css,type='image/png')=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'), g=x.createLinearGradient(0,0,w,h); g.addColorStop(0,'#fff'); g.addColorStop(.5,css); g.addColorStop(1,'#081018'); x.fillStyle=g; x.fillRect(0,0,w,h); return new File([await new Promise(r=>c.toBlob(r,type,.95))],name,{type}); };
 window.fpx=(w,h,v)=>{ const px=new Float32Array(w*h*4); for (let i=0;i<w*h;i++) px.set([v[0]*(i%w)/w,v[1],v[2]*(i%7)/7,1],i*4); return {w,h,px}; };
 window.hash=()=>{ const u=new Uint32Array(renderFloat().px.buffer); let h=2166136261; for (let i=0;i<u.length;i++){ h^=u[i]; h=Math.imul(h,16777619); } return h>>>0; };
 window.sha=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(v=>v.toString(16).padStart(2,'0')).join('');
 window.all=async()=>{ const o=[], keep=cur; await stockReady(); for (let i=0;i<items.length;i++){ await select(i); const it=items[i]; if (it.video&&!it.seq){ o.push([it.name,'video',it.w,it.h,Object.assign({},DEV0,it.dev)]); continue; } o.push([it.name,hash(),it.fps||0,Object.assign({},DEV0,it.dev)]); } await select(keep); return JSON.stringify([o,base,lookMix,presetName,Object.keys(bypass).filter(k=>bypass[k]).sort(),lut,lutSize,cur]); };
 window.settled=async()=>{ await wait(900); for (let i=0;i<300&&(sessBusy||sessT||histT);i++) await wait(50); };
 window.files=async()=>{ const o=await idbDo(['files'],'readonly',tx=>idbReq(tx.objectStore('files').getAllKeys())); return o.length; }; }"""
bad=0
def show(n,ok,info=""):
    global bad; bad+=not ok; print("PASS" if ok else "FAIL",n,"" if ok else str(info)[:900],flush=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]); errs=[]
        async def ctx(): c=await b.new_context(service_workers="block",viewport={"width":1300,"height":850},accept_downloads=True); await c.add_init_script("delete window.showSaveFilePicker"); return c
        async def page(c,url=U,ready=True):
            pg=await c.new_page(); pg.on("pageerror",lambda e:errs.append(str(e))); await pg.goto(url); await pg.evaluate(HELP)
            if ready: await pg.evaluate("sessReady")
            return pg
        c=await ctx(); pg=await page(c); show("first visit: nothing to ask, nothing kept", await pg.evaluate("async()=>{ await settled(); return !$('sessModal').classList.contains('open')&&sessOn&&await files()===0; }"))
        n=await pg.evaluate("""async()=>{ const seq=[]; for (let i=1;i<=4;i++) seq.push(new File([await encEXR(fpx(160,90,[i/3,.2,.6]),{})],'shot.100'+i+'.exr'));
          const cv=document.createElement('canvas'); cv.width=160; cv.height=90; const x=cv.getContext('2d'), mr=new MediaRecorder(cv.captureStream(24),{mimeType:'video/webm;codecs=vp8'}), ch=[]; mr.ondataavailable=e=>ch.push(e.data); mr.start(); for (let i=0;i<15;i++){ x.fillStyle='rgb('+i*16+',80,160)'; x.fillRect(0,0,160,90); await wait(40); } await new Promise(r=>{ mr.onstop=r; mr.stop(); });
          await addFiles([await pic('a & "b" ñ.jpg',600,400,'#c63','image/jpeg'),await pic('b.png',500,500,'#36c'),new File([await encEXR(fpx(300,200,[2,.4,.1]),{})],'c.exr'),new File([encDPX(fpx(200,120,[.8,.4,.2]),10,{})],'d.dpx'),...seq,new File(ch,'clip.webm',{type:'video/webm'})]); return items.length; }""")
        if RAWS: await pg.set_input_files("#fileIn",RAWS); await pg.evaluate("async n=>{ for (let i=0;i<900&&(adding||items.length<n);i++) await wait(100); }",n+len(RAWS))
        total=n+len(RAWS)
        await pg.evaluate("""async()=>{ applyPreset('Portra 400',false); $('preset').value='p:Portra 400'; await stockReady(); base.sat=0.7; base.plR=3; lookMix=0.8; syncUI(); setBypass('lens',true);
          let t='LUT_3D_SIZE 3\\n'; for (let i=0;i<27;i++) t+=[i%3,Math.floor(i/3)%3,Math.floor(i/9)].map(v=>(v/2)**.8).join(' ')+'\\n'; const dt=new DataTransfer(); dt.items.add(new File([t],'my.cube')); $('lutIn').files=dt.files; $('lutIn').dispatchEvent(new Event('change',{bubbles:true})); await wait(200);
          for (let i=0;i<items.length;i++){ await select(i); setDev('dMid',.1*i); setDev('push',10*i); } await select(1); setCurve([[-6,-6.5],[0,.2],[4,3.4]],'Mine'); setDev('fmt','4:3'); const q=items.findIndex(i=>i.seq); setSeqFps(items[q],30); schedule(); await settled(); }""")
        want=await pg.evaluate("all()"); orig=await pg.evaluate("async()=>{ const o={}; for (const it of items) for (const f of sessFiles(it)) o[f.name]=await sha(f); return o; }")
        show(f"{total} files are copied into the browser", await pg.evaluate("async()=>{ await settled(); return await files(); }")==total, await pg.evaluate("$('sessNote').textContent")); print("     ",await pg.evaluate("$('sessNote').textContent"))
        await pg.screenshot(path="/tmp/sess_panel.png")
        await pg.reload(); await pg.evaluate(HELP); await pg.evaluate("sessReady"); got=await pg.evaluate("all()"); show("reload: everything comes back exactly, without a question", got==want, [got[:400],want[:400]])
        show("reload: the originals are byte-identical", await pg.evaluate("async()=>{ const o={}; for (const it of items) for (const f of sessFiles(it)) o[f.name]=await sha(f); return o; }")==orig)
        show("undo starts fresh after a reload", await pg.evaluate("!histPast.length"))
        # a second tab
        p2=await page(c); show("a second tab leaves the session alone", await p2.evaluate("async()=>{ await addFiles([await pic('other.png',50,50,'#123')]); await wait(1200); await clearSession(); await wait(300); return !sessOn&&/another tab/.test($('sessNote').textContent); }") and await pg.evaluate("files()")==total); await p2.close()
        # save as a file
        async with pg.expect_download() as dl: await pg.evaluate("()=>{ saveSession(); }")
        d=await dl.value; path=os.path.join(tempfile.mkdtemp(),d.suggested_filename); await d.save_as(path); z=zipfile.ZipFile(path); names=z.namelist(); inside={}
        j=json.loads(z.read("session.json")); 
        for it in j["items"]:
            for f in it["files"]: inside[f["name"]]=hashlib.sha256(z.read(f["path"])).hexdigest()
        show("the file is a sound zip holding every original, byte for byte", z.testzip() is None and inside==orig and path.endswith(".ernestlab"), names); print("     ",names[:4],"…")
        # next visit
        await pg.close(); pg=await page(c,ready=False); await pg.wait_for_selector("#sessModal.open"); txt=await pg.inner_text("#sessText"); print("     ",txt); await pg.screenshot(path="/tmp/sess_ask.png")
        await pg.keyboard.press("Escape"); show("next visit asks, and Esc doesn't answer for you", await pg.evaluate("$('sessModal').classList.contains('open')&&items.length===1") and f"{total} files" in txt)
        await pg.click("#sessYes"); await pg.evaluate("sessReady"); got=await pg.evaluate("all()"); show("Go on: everything comes back exactly", got==want,[got[:300],want[:300]])
        await pg.evaluate("settled()"); await pg.close(); pg=await page(c,ready=False); await pg.wait_for_selector("#sessModal.open"); await pg.click("#sessNo"); await pg.evaluate("sessReady")
        show("Start clean: empty app, empty storage", await pg.evaluate("async()=>{ await settled(); return items.length===1&&items[0].sample&&presetName===DEFAULT_LOOK&&await files()===0; }"))
        await pg.close(); pg=await page(c); show("…and no question next time", await pg.evaluate("!$('sessModal').classList.contains('open')"))
        # open the file elsewhere: another browser profile
        c2=await ctx(); q=await page(c2); await q.set_input_files("#sessIn",path); await q.wait_for_function("n=>items.length===n&&!exporting",arg=total,timeout=120000); got=await q.evaluate("all()"); show("the file opened in another browser: everything exact", got==want,[got[:300],want[:300]])
        show("…and is kept there too", await q.evaluate("async()=>{ await settled(); return await files(); }")==total)
        await q.set_input_files("#sessIn",path); await q.wait_for_selector("#sessModal.open"); await q.click("#sessNo"); show("opening over a session asks first", await q.evaluate("items.length")==total)
        r=await q.evaluate("""async()=>{ const l=[]; offer=async(n,b)=>l.push(b); await saveSession(1000); const B=l[0], z=await unzip(B); let ok=true; for (const it of JSON.parse(await z.get('session.json').text()).items) for (const f of it.files){ const s=z.get(f.path); ok=ok&&s.size===f.size; } window.big=B; return ok; }"""); show("zip64 (sizes and places over 4 GB, forced) reads back", r)
        raw=await q.evaluate("async()=>{ const u=new Uint8Array(await big.arrayBuffer()); let s=''; for (let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); }") if not RAWS else None
        if raw:
            import base64; bp=path+".big"; open(bp,"wb").write(base64.b64decode(raw)); zz=zipfile.ZipFile(bp); show("zip64 is valid for other programs", zz.testzip() is None and len(zz.namelist())==len(names))
        r=await q.evaluate("""async()=>{ const b=await fetch('LICENSE').then(r=>r.blob()), msg=async f=>{ $('toast').textContent=''; await openSessionFile(f); return $('toast').textContent; }; const n=items.length;
          const a=await msg(new File([b],'x.ernestlab')), c=await msg(new File([big.slice(0,big.size-3000)],'cut.ernestlab')), d=await msg(new File([big.slice(5000)],'cut2.ernestlab')); return {a,c,d,same:items.length===n}; }"""); show("a wrong or incomplete file is refused, nothing lost", all("Could not open" in r[k] for k in "acd") and r["same"], r)
        r=await q.evaluate("""async()=>{ const st={type:'session',format:1,cur:0,look:{name:'<img src=x onerror=window.hit=1>',mix:99,vals:{},base:{sat:'x',con:.2,exp:1e999,stock:'../../x'},off:['nope','lens'],grain:'zz'},items:[{name:'"><img src=x onerror=window.hit=1>',dev:{dMid:'9',fmt:'zz',curve:'x',profile:'custom',inCS:'__proto__',push:20},files:[{name:'../../e.png',path:'files/e.png',size:1}]},{name:'gone',dev:{},files:[{name:'gone.png',path:'nope',size:5}]},null,7]};
          const im=await pic('e.png',60,40,'#a00'), f=[{name:'session.json',blob:new Blob([JSON.stringify(st)])},{name:'files/e.png',blob:im}]; for (const x of f) x.crc=await crcOf(x.blob); const sf=zipBlob(f); setTimeout(()=>$('sessYes').click(),200); await openSessionFile(new File([sf],'odd.ernestlab')); await wait(500);
          const d=items[0].dev; return {ok:!window.hit&&items.length===1&&d.push===20&&d.dMid===0&&d.fmt==='orig'&&d.curve===null&&d.inCS==='auto'&&base.con===.2&&base.sat===1&&base.stock===''&&lookMix===1&&bypass.lens===true, toast:$('toast').textContent, d}; }"""); show("a tampered file can only set known, sane values", r["ok"] and "gone" in r["toast"], r)
        # too big to keep; coming back
        c3=await ctx(); w=await page(c3); await w.evaluate("async()=>{ window.f1=await pic('one.png',300,200,'#c63'); window.f2=await pic('two.png',900,700,'#36c'); }")
        r=await w.evaluate("""async()=>{ await addFiles([f1,f2]); await select(1); setDev('dHigh',.7); await settled(); const st=await idbDo(['state'],'readonly',tx=>idbReq(tx.objectStore('state').get('current'))); st.items[1].stored=false; sessOn=false; await sessPutState(st); await idbDo(['files'],'readwrite',tx=>idbReq(tx.objectStore('files').delete(st.items[1].sid))); return st.items.length; }""")
        await w.reload(); await w.evaluate(HELP); await w.evaluate("sessReady"); a=await w.evaluate("[items.length,$('toast').textContent,$('sessNote').textContent]")
        r=await w.evaluate("async()=>{ await settled(); await addFiles([await pic('two.png',900,700,'#36c')]); await wait(300); const t=items[1].dev.dHigh; await settled(); return [t,sessWaiting.size,await files()]; }"); show("a file that wasn't kept gets its settings back when added again", a[0]==1 and "two" in a[1] and r==[0.7,0,2],[a,r])
        r=await w.evaluate("async()=>{ removeItem(1); await select(0); await settled(); const n=await files(); await clearSession(); await settled(); return [n,await files(),$('btnUndo').disabled]; }"); show("removing an image and Clear session empty the storage", r==[1,0,True], r)
        r=await w.evaluate("async()=>{ applyPreset('Velvia 50',false); $('preset').value='p:Velvia 50'; await settled(); return 1; }"); await w.reload(); await w.evaluate(HELP); await w.evaluate("sessReady"); show("a look alone also survives a reload", await w.evaluate("presetName==='Velvia 50'&&$('preset').value==='p:Velvia 50'&&items[0].sample"))
        ph=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,has_touch=True,is_mobile=True,service_workers="block"); m=await page(ph); await m.evaluate("async()=>{ await addFiles([await pic('a.png',600,400,'#c63')]); setTab('export'); await settled(); }"); await m.screenshot(path="/tmp/sess_phone.png"); await m.close(); m=await page(ph,ready=False); await m.wait_for_selector("#sessModal.open"); await m.screenshot(path="/tmp/sess_phone_ask.png")
        show("no page errors", not errs, errs[:4]); await b.close()
    print("all passed" if not bad else f"{bad} failed"); sys.exit(1 if bad else 0)
asyncio.run(main())
