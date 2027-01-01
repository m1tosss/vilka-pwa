
const ROOT=self.registration.scope;
const PREFIX="vilka:"+ROOT+":";
const CACHE=PREFIX+"e2ebe64abaa2085263e2";
const files=new Set(["","apple-touch-icon.png","assets/index-CmUjZvom.js","assets/index-Dk3kVsY6.css","assets/inter-cyrillic-ext-wght-normal-BG0jYTdU.woff2","assets/inter-cyrillic-wght-normal-D0yUc97B.woff2","assets/inter-extra-wght-normal-dNoCuWtW.woff2","assets/inter-greek-ext-wght-normal-C3crNfvN.woff2","assets/inter-greek-wght-normal-BtSaepdR.woff2","assets/inter-latin-ext-wght-normal-CF-CbOKD.woff2","assets/inter-latin-wght-normal-CKz6SPC4.woff2","assets/inter-vietnamese-wght-normal-BnELliOh.woff2","assets/manrope-cyrillic-ext-wght-normal-5wSNVURq.woff2","assets/manrope-cyrillic-wght-normal-CxyjsQmI.woff2","assets/manrope-extra-wght-normal-3zZWPSWo.woff2","assets/manrope-greek-wght-normal-v5EedjdI.woff2","assets/manrope-latin-ext-wght-normal-pZew50i2.woff2","assets/manrope-latin-wght-normal-DJf-PKTH.woff2","assets/manrope-vietnamese-wght-normal-DbIfQeFN.woff2","bag.svg","catalog.json","food/avo.webp","food/berry.webp","food/bowl.webp","food/chic.webp","food/chicken.webp","food/dessert.webp","food/eggs.webp","food/filet.webp","food/oats.webp","food/pasta.webp","food/paste.webp","food/pesto.webp","food/rice.webp","food/salad2.webp","food/soup.webp","food/toast.webp","food/tomato.webp","food/yog.webp","fork.svg","icon-192.png","icon-512.png","launcher.svg","manifest.webmanifest","maskable-512.png"].map(name=>new URL(name,ROOT).href));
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
