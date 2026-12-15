const name='pinto-stats-211b',files=['/stats/','/stats/app.js','/stats/app.css','/stats/app.webmanifest','/stats/icon-192.png','/stats/icon-512.png','/estadisticas.js?v=211','/estadisticas.css?v=211','/club-auth.js?v=204'];
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.map(url=>new Request(url,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith('pinto-stats-')&&k!==name)await caches.delete(k);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 const path=u.pathname==='/stats/'?'/stats/':u.pathname+u.search;
 if(files.includes(path))e.respondWith(caches.open(name).then(async c=>await c.match(path)||fetch(e.request)))
});
