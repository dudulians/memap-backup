// Renders the finished examples from looks.js into show.js (small JPEGs for the gallery): node build-show.cjs, needs Playwright with Chromium
const {chromium}=require('playwright'),fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const ORDER=['shell','lights','sweets','shell-sunset','hearts','milky','golden','turtle','shell-night','spiral','pansies','hills','flow','candy','planets','dunes'];
(async()=>{ const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']}), part=async list=>{ const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2}), out={}; p.on('pageerror',e=>{ throw e; });
    await p.addInitScript(()=>{ window.FIXED=1; window.HOLD=1; }); await p.route(/^https?:/,r=>r.abort()); await p.goto(pathToFileURL(path.join(__dirname,'index.html')).href);
    for(const k of list){ await p.evaluate(k=>LC.open(LC.PICS.findIndex(q=>!q.old&&(q.art||q.id)===k.split('-')[0]),k),k); out[k]=await p.evaluate(()=>{ for(let i=0;i<3;i++) LC.ff(.6); return LC.thumb(); }); } await p.close(); return out; };
  const half=Math.ceil(ORDER.length/2), all=Object.assign({},...await Promise.all([part(ORDER.slice(0,half)),part(ORDER.slice(half))])); await b.close();
  fs.writeFileSync(path.join(__dirname,'show.js'),"'use strict';\n/* Pictures of the finished examples, made by build-show.cjs */\nconst DONE_PICS="+JSON.stringify(Object.fromEntries(ORDER.map(k=>[k,all[k]])))+';\n'); console.log('show.js',fs.statSync(path.join(__dirname,'show.js')).size>>10,'KB'); })();
