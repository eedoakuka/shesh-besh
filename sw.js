// Online: always the newest version. Offline (or a very slow connection): the saved copy.
const V='shesh-3',F=['./','index.html','engine.js','weights.js','coach.js','lessons.js','net.js','app.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png','assistant-400.woff2','assistant-600.woff2','assistant-700.woff2','secular-400.woff2'];
addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting()))});
addEventListener('activate',e=>{e.waitUntil((async()=>{
  const k=await caches.keys(),old=k.includes('shesh-1');
  await Promise.all(k.filter(x=>x.startsWith('shesh-')&&x!==V).map(x=>caches.delete(x)));
  await clients.claim();
  // the first version could hold on to an old page: reload it once
  if(old)for(const c of await clients.matchAll({type:'window'}))c.navigate(c.url).catch(()=>{});
})())});
addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  const net=caches.open(V).then(c=>fetch(e.request.url,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(e.request.url,r.clone());return r}));
  e.waitUntil(net.catch(()=>{}));
  e.respondWith((async()=>{
    const hit=await (await caches.open(V)).match(e.request,{ignoreSearch:true});
    if(!hit)return net;
    return Promise.race([net.catch(()=>hit),new Promise(r=>setTimeout(()=>r(hit),3000))]);
  })());
});
