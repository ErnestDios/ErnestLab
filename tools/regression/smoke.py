"""Smoke test: the app is served as GitHub Pages does (plain files, no isolation headers) and driven in headless Chromium.
Usage: python tools/regression/smoke.py [repo folder]     (needs: pip install playwright; playwright install chromium)
Each check is a bug that reached a release (v1.7.3, v1.8.1). Prints one line per check; exits 1 if any fails."""
import asyncio, functools, http.server, pathlib, sys, threading
from playwright.async_api import async_playwright
ROOT = str(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]).resolve())
ARGS = ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "max-age=0, must-revalidate"); super().end_headers()
def serve():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=ROOT)); threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f"http://127.0.0.1:{s.server_address[1]}/"
HELP = """()=>{
  window.wait=ms=>new Promise(r=>setTimeout(r,ms));
  window.png=async(name,w,h,css)=>{ const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d'); x.fillStyle=css; x.fillRect(0,0,w,h); return new File([await new Promise(r=>c.toBlob(r,'image/png'))],name,{type:'image/png'}); };
  window.exr=async(name,v,w=2000,h=1400)=>{ const px=new Float32Array(w*h*4); for (let i=0;i<w*h;i++) px.set([...v,1],i*4); return new File([await encEXR({w,h,px},{})],name); };
  window.first=async data=>{ const b=await createImageBitmap(new Blob([data])), c=new OffscreenCanvas(1,1), x=c.getContext('2d'); x.drawImage(b,0,0,1,1,0,0,1,1); return [b.width,b.height,...x.getImageData(0,0,1,1).data.slice(0,3)].join(','); };
  window.saved=[]; offer=async(name,blob)=>{ saved.push({name,data:new Uint8Array(await blob.arrayBuffer())}); };
  window.ix=n=>items.findIndex(i=>i.name===n); }"""
# name, script (returns {ok, ...details})
CHECKS = [
 ("switching images while an EXR decodes keeps the picked one", """async()=>{
    await addFiles([await exr('red.exr',[0.7,0.02,0.02]),await exr('green.exr',[0.02,0.7,0.02]),await png('blue.png',800,600,'rgb(10,20,220)')]); await wait(1500);
    await select(ix('green')); await select(ix('blue')); const slow=select(ix('red')); await wait(5); await select(ix('blue')); await slow; await wait(300);
    const badge=document.getElementById('badge').className; $('fmt').value='png'; $('btnExport').click(); for (let i=0;i<50&&!saved.length;i++) await wait(100);
    const s=saved.pop(), px=await first(s.data); return {ok:items[cur].name==='blue'&&srcItem===items[cur]&&px==='800,600,10,20,220'&&/^blue/.test(s.name)&&!/busy/.test(badge), gpu:srcItem&&srcItem.name, file:s.name, px}; }"""),
 ("export pressed while an EXR decodes writes that EXR", """async()=>{ saved.length=0; await select(ix('green')); await select(ix('blue')); select(ix('red')); $('btnExport').click(); for (let i=0;i<80&&!saved.length;i++) await wait(100);
    const s=saved.pop(), px=await first(s.data); return {ok:/^red/.test(s.name)&&px.startsWith('2000,1400,'), file:s.name, px}; }"""),
 ("clicking the strip during Export all changes nothing", """async()=>{ const run=async click=>{ const got={}; const keep=pickSink; pickSink=async()=>({kind:'zip',async put(n,d){ if (!/json$/.test(n)) got[n]=await first(d); },async done(){}});
      const p=exportMany(items.slice(),'png',null,'x.zip'); const r=document.querySelector('.thumb').getBoundingClientRect(); let reach=false;
      const t=click&&setInterval(()=>{ const e=document.elementFromPoint(r.left+15,r.top+15); if (e&&e.closest('.thumb')){ reach=true; e.closest('.thumb').click(); } handleDropped([]); },20);
      await p; clearInterval(t); pickSink=keep; await wait(600); return {got,reach}; };
    const a=await run(false), b=await run(true); return {ok:JSON.stringify(a.got)===JSON.stringify(b.got)&&!b.reach&&!document.querySelector('[inert]'), quiet:a.got, clicked:b.got, stripReachable:b.reach}; }"""),
 (".cube waits for the measured stock", """async()=>{ const n=Object.keys(STOCK_PRESETS)[0]; saved.length=0; applyPreset(n,false); $('btnCube').click(); for (let i=0;i<100&&!saved.length;i++) await wait(100);
    const z=new TextDecoder().decode(saved.pop().data), ref=await buildCube(33,cubeInKey()); return {ok:z.includes(ref), preset:n}; }"""),
 (".cube and images refuse to export without their stock", """async()=>{ saved.length=0; const n=Object.keys(STOCK_PRESETS)[1], f=window.fetch; window.fetch=(u,...a)=>/stocks\\//.test(String(u))?Promise.reject(new Error('offline')):f(u,...a);
    applyPreset(n,false); await wait(200); $('btnCube').click(); await wait(500); const m1=$('toast').textContent; $('btnExport').click(); await wait(500); const m2=$('toast').textContent; window.fetch=f; const none=!saved.length; applyPreset(DEFAULT_LOOK,false);
    return {ok:none&&/nothing was exported/.test(m1)&&/nothing was exported/.test(m2), written:saved.length, m1}; }"""),
 ("high-bit files come from the worker, same bytes as the page's encoders", """async()=>{ if (typeof encodeAway==='undefined') return {ok:false,why:'no worker'}; await select(ix('blue')); const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]), o={}; const w=await encWorker();
    for (const f of ['png16','tif16','exr']) o[f]=eq((await encodeCurrent(f,{look:'x'})).data, await encodeF(f,renderFloat(),{look:'x'})); return {ok:!!w&&o.png16&&o.tif16&&o.exr, worker:!!w, ...o}; }"""),
 ("size estimate uses the real pixels", """async()=>{ const it=items[ix('blue')], e=estBytes([it],'tif16'); return {ok:e===800*600*6, bytes:e}; }"""),
 ("a file name can't inject markup", """async()=>{ window.hit=0; await addFiles([await png('a"><img src=x onerror=window.hit=1>.png',50,50,'#123')]); await wait(400); const i=items.length-1; const l=[...document.querySelectorAll('.thumb .x')].pop().getAttribute('aria-label'); return {ok:!hit&&l==='Remove '+items[i].name, ran:hit}; }"""),
 ("removing an image frees its bitmap", """async()=>{ const i=items.length-1, b=items[i].bmp; removeItem(i); buildStrip(); await select(cur); return {ok:b.width===0, width:b.width}; }"""),
 ("the picture comes back after a graphics reset", """async()=>{ const n=Object.keys(STOCK_PRESETS)[0]; await select(ix('green')); applyPreset(n,false); await stockReady(); const enc=async()=>first((await encodeCurrent('png',{})).data), a=await enc();
    const x=gl.getExtension('WEBGL_lose_context'); x.loseContext(); await wait(400); const said=$('toast').textContent; saved.length=0; $('btnExport').click(); await wait(200); const none=!saved.length; x.restoreContext(); await wait(2500);
    const b=await enc(); return {ok:a===b&&none&&/graphics driver/i.test(said)&&!gl.getError(), before:a, after:b}; }"""),
]
async def main():
    bad = 0
    def show(name, r):
        nonlocal bad; ok = bool(r.pop("ok", False)); bad += not ok; print("PASS" if ok else "FAIL", name, "" if ok else r, flush=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(args=ARGS); errs = []
        srv, url = serve(); cx = await b.new_context(viewport={"width": 1300, "height": 850}); pg = await cx.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
        # the way a returning visitor arrives: controlled by the service worker, cross-origin isolated
        await pg.goto(url); await pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); await pg.wait_for_timeout(1500); await pg.goto(url); await pg.wait_for_timeout(2500)
        show("the page is isolated through the service worker", {"ok": await pg.evaluate("crossOriginIsolated && !!navigator.serviceWorker.controller")})
        await pg.evaluate(HELP)
        for name, js in CHECKS:
            try: r = await asyncio.wait_for(pg.evaluate(js), 180)
            except Exception as e: r = {"error": str(e)[:300]}
            show(name, r)
        q = await cx.new_page(); await q.goto(url + "docs/examples/ex_ai_looks.jpg"); await q.wait_for_timeout(600); await q.goto(url + "manifest.webmanifest"); await q.wait_for_timeout(600)
        srv.shutdown(); srv.server_close()
        try: await q.goto(url); await q.wait_for_timeout(2000); r = {"ok": await q.evaluate("document.contentType==='text/html' && typeof items==='object' && items.length>0"), "type": await q.evaluate("document.contentType")}
        except Exception as e: r = {"error": str(e)[:200]}
        show("offline, the app opens (after visiting other files of the site)", r)
        show("no page errors", {"ok": not errs, "errors": errs[:5]}); await b.close()
    print("all passed" if not bad else f"{bad} failed"); sys.exit(1 if bad else 0)
asyncio.run(main())
