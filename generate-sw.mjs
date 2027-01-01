import { readdirSync, writeFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

const folder = process.argv[2] || "dist";
const pages = !!process.argv[2];
if (pages) {
  // Resolve the installed app, shortcuts and icons relative to the project path.
  const path = join(folder, "manifest.webmanifest");
  const manifest = JSON.parse(readFileSync(path, "utf8"));
  manifest.id = "./";
  manifest.start_url = "./";
  manifest.scope = "./";
  for (const image of manifest.icons) image.src = "." + image.src;
  for (const shortcut of manifest.shortcuts) shortcut.url = "." + shortcut.url;
  writeFileSync(path, JSON.stringify(manifest, null, 2));
  writeFileSync(join(folder, ".nojekyll"), "");
}
const assets = readdirSync(folder, { recursive: true })
  .filter(
    (name) =>
      (/\.(css|js|webp|svg|woff2|webmanifest|png)$/.test(name) &&
        name !== "sw.js") ||
      name === "catalog.json",
  )
  .map((name) => name.replaceAll("\\", "/"))
  .sort();
const hash = createHash("sha256");
for (const name of ["index.html", ...assets])
  hash.update(name).update(readFileSync(join(folder, name)));
const revision = hash.digest("hex").slice(0, 20);
writeFileSync(
  join(folder, "sw.js"),
  `
const ROOT=self.registration.scope;
const PREFIX="vilka:"+ROOT+":";
const CACHE=PREFIX+"${revision}";
const files=new Set(${JSON.stringify(["", ...assets])}.map(name=>new URL(name,ROOT).href));
self.addEventListener("install", event=>event.waitUntil(
  caches.open(CACHE).then(cache=>cache.addAll([...files].map(url=>new Request(url,{cache:"reload"})))).then(()=>self.skipWaiting())
));
self.addEventListener("activate", event=>event.waitUntil(
  caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener("fetch", event=>{
  const req=event.request;
  if(req.method!=="GET"||!req.url.startsWith(ROOT))return;
  if(req.mode==="navigate"){
    event.respondWith(fetch(req).catch(()=>caches.open(CACHE).then(cache=>cache.match(ROOT))));
  } else if(files.has(req.url)){
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(req)).then(hit=>hit||fetch(req)));
  }
});
`,
);
