/* sw.js — 离线缓存 + 版本绕行
 *
 * 为什么这么写（2026-12-06，踩过坑）：
 *   鸿蒙/华为浏览器的 Service Worker 缓存不认 skipWaiting / caches.delete，
 *   换了几版都还在返回旧页面（社区确认是鸿蒙特有问题，iOS/安卓正常）。
 *   对应办法：版本号放进网址（?v=YYYYMMDD-HHMM），换版=换网址=拿不到旧缓存。
 *   所以这里缓存时要把「带 ?v= 的网址」也存下来，断网才能打开。
 *
 * 注意：不要把口令之类的东西写在这里——sw.js 谁都能下载。
 */
'use strict';

const VERSION = '20261207-1323';
const CACHE = 'ai-notes-' + VERSION;

/* 只预缓存不常变的；index.html 不预缓存（避免 install 时存进旧页面） */
const CORE = ['./manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(CORE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 页面点「更新」时发来的指令：立刻跳过等待，接管页面 */
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // 外部请求（如 AI 接口）不走缓存

  const isDoc = req.mode === 'navigate'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('index.html');

  if (isDoc) {
    /* 页面：网络优先。
     * 缓存键用「去掉 ?v= 的原始网址」，这样不同版本共用一份离线副本，
     * 断网时也能打开（内容可能不是最新，但总比打不开强）。 */
    /* 缓存键：只用 URL 字符串构造，不能传 mode:'navigate'
       （浏览器禁止程序构造 navigate 模式的 Request，会抛 TypeError） */
    const key = new Request(url.origin + url.pathname);
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(key).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // 静态资源：缓存优先
  e.respondWith(
    caches.match(req).then(r => r || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }))
  );
});
