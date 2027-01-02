const C='buddy-v7',IMG='buddy-img-v1';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(['/','/manifest.webmanifest','/icon-192-v4.png','/logo-v4.jpg'])));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==IMG).map(x=>caches.delete(x)))));self.clients.claim()});
const ASSET=/^\/(bg|snd)\/|\.(webp|png|jpe?g|svg|mp3|m4a|ogg|woff2?)$/i;
function fresh(req){return fetch(req).then(r=>{if(r&&r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(req,cp))}return r})}
self.addEventListener('fetch',e=>{const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/_vercel/')||req.headers.has('range')||u.searchParams.has('u'))return;
  if(ASSET.test(u.pathname)){
    // images & sons : depuis le téléphone, réseau seulement la première fois
    e.respondWith(caches.open(IMG).then(c=>c.match(req).then(hit=>hit||fetch(req).then(r=>{if(r&&r.ok)c.put(req,r.clone());return r}))));return}
  if(req.mode==='navigate'||u.pathname==='/'){
    // page : affichée tout de suite depuis le cache, mise à jour en fond
    e.respondWith(caches.match('/').then(hit=>{const net=fresh(new Request('/',{cache:'no-store'})).catch(()=>hit);if(hit){e.waitUntil(net.catch(()=>{}));return hit}return net}));return}
  e.respondWith(fresh(req).catch(()=>caches.match(req).then(r=>r||caches.match('/'))))});
self.addEventListener('message',e=>{const d=e.data||{};
  if(d.t==='warm'&&Array.isArray(d.urls))e.waitUntil(caches.open(IMG).then(async c=>{for(const x of d.urls){try{if(!(await c.match(x))){const r=await fetch(x);if(r.ok)await c.put(x,r)}}catch(_){}}}));
  if(d.t==='page'&&d.html)e.waitUntil(caches.open(C).then(c=>c.put('/',new Response(d.html,{headers:{'content-type':'text/html; charset=utf-8'}}))))});
