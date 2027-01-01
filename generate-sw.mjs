import { readdirSync, writeFileSync } from "node:fs";
const files = [
  "/",
  ...readdirSync("dist", { recursive: true })
    .filter(
      (x) =>
        /\.(css|js|webp|svg|woff2|webmanifest|png)$/.test(x) && x !== "sw.js",
    )
    .map((s) => "/" + s),
];
writeFileSync(
  "dist/sw.js",
  `
const CACHE='vilka-${Date.now()}'
const files=${JSON.stringify(files)}
self.addEventListener('install', e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate', e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('vilka-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch', e=>{
 const u=new URL(e.request.url)
 if(u.origin!==location.origin||e.request.method!=='GET'||u.pathname.startsWith('/api/'))return
 if(e.request.mode==='navigate') e.respondWith(fetch(e.request).catch(()=>caches.match('/')))
 else if(files.includes(u.pathname))e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)))
})
`,
);
