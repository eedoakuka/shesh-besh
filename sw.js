// works offline: open from the saved copy, refresh it in the background
const V='shesh-1',F=['./','index.html','engine.js','weights.js','coach.js','lessons.js','app.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','assistant-400.woff2','assistant-600.woff2','assistant-700.woff2','secular-400.woff2'];
addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>skipWaiting()))});
addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(e.request,{ignoreSearch:true});const net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit||Response.error());if(hit){e.waitUntil(net);return hit}return net}))});
