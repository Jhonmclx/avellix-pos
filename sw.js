/* AVELLIX: la página abre al instante aunque el internet esté lento.
   Archivos con versión (app.js?v=…, app.css?v=…) y librerías: se guardan y se sirven de inmediato.
   Páginas: se piden a internet; si tarda más de 3 s o no hay red, se muestra la copia guardada (la caja abre sin internet). Los datos (Supabase) nunca se guardan aquí. */
const C='avx-v1';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.all(['pos.html','index.html','admin.html'].map(u=>fetch(u,{cache:'no-store'}).then(r=>r.ok&&c.put(u,r)).catch(()=>{})))))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  const propio=u.origin===location.origin;
  const fijo=(propio&&/\.(js|css)$/.test(u.pathname)&&u.search)||u.hostname==='cdn.jsdelivr.net'||u.hostname==='fonts.gstatic.com'||u.hostname==='fonts.googleapis.com';
  const pagina=propio&&(r.mode==='navigate'||/\.html$|\/$/.test(u.pathname));
  if(fijo)e.respondWith(caches.open(C).then(async c=>{const h=await c.match(r);if(h)return h;const n=await fetch(r);if(n.ok||n.type==='opaque')c.put(r,n.clone());return n}));
  else if(pagina)e.respondWith(caches.open(C).then(async c=>{const red=fetch(r).then(n=>{if(n.ok)c.put(r,n.clone());return n});
    try{return await Promise.race([red,new Promise((_,ko)=>setTimeout(ko,3000))])}catch{return (await c.match(r,{ignoreSearch:true}))||red}}));
  else if(propio&&u.pathname.indexOf('/rest/')<0)e.respondWith(caches.open(C).then(c=>fetch(r).then(n=>{if(n.ok)c.put(r,n.clone());return n}).catch(async()=>(await c.match(r))||Response.error())));
});
