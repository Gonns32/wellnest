const CACHE = 'wellnest-shell-v6';
const shell = ['./','./index.html','./style.css','./utilities.css','./app.js','./data.js','./diabetes.js','./meal-photography.webp','./icons.js','./instrument-sans.woff2','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png'];
const assets = new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(shell)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('wellnest-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  if(request.mode==='navigate'&&new URL(request.url).origin===location.origin) {
    event.respondWith(caches.match('./index.html').then(response=>response||fetch(request)));
  } else if(assets.has(request.url)) {
    event.respondWith(caches.open(CACHE).then(cache=>cache.match(request)).then(response=>response||fetch(request)));
  }
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(clients=>{
    const window=clients.find(client=>client.url.startsWith(self.registration.scope));
    return window ? window.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
