/* 我的学业日历 PWA Service Worker
   策略：
   - 应用外壳（html/css/js/图标/manifest）：缓存优先（cache-first），离线可用。
   - 数据文件 data.json：网络优先（network-first），联网时取最新并更新缓存，离线回退缓存。
   换版本号即可让所有端下次联网时更新外壳。 */
var CACHE = 'xueye-cal-v5';
var SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './data.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-180.png',
  './icons/favicon-64.png'
];

self.addEventListener('install', function(e){
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function(c){
    // 逐个加入，个别失败不阻断安装
    return Promise.allSettled(SHELL.map(function(u){return c.add(u);}));
  }));
});

self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(keys){
    return Promise.all(keys.map(function(k){ if(k!==CACHE) return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
  var req = e.request;
  if(req.method !== 'GET') return;
  var url = new URL(req.url);
  var isData = url.pathname.indexOf('data.json') >= 0;

  if(isData){
    // network-first
    e.respondWith(
      fetch(req).then(function(res){
        var copy = res.clone();
        caches.open(CACHE).then(function(c){ c.put(req, copy); });
        return res;
      }).catch(function(){ return caches.match(req); })
    );
    return;
  }
  // cache-first for shell & same-origin
  e.respondWith(
    caches.match(req).then(function(hit){
      return hit || fetch(req).then(function(res){
        if(url.origin === location.origin){
          var copy = res.clone();
          caches.open(CACHE).then(function(c){ c.put(req, copy); });
        }
        return res;
      }).catch(function(){ return caches.match('./index.html'); });
    })
  );
});
