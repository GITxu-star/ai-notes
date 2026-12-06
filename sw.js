/* sw.js — 离线缓存：装到主屏后断网也能打开
 *
 * 更新策略（2026-12-06 修正）：
 *   ① 缓存名带版本号，发新版就换名 → activate 时旧缓存全删
 *   ② 首页一律「网络优先」，且不做预缓存（避免 install 时把旧页面存进去）
 *   ③ 其他资源缓存优先，但仅限同源
 *
 * 为什么改：
 *   之前 install 时用 addAll 把 index.html 预缓存了，结果新 SW 装上后，
 *   缓存里还是旧页面，手机一直显示老版本。
 *
 * 注意：不要把口令之类的东西写在这里——sw.js 谁都能下载。
 */
'use strict';

/* ★ 版本号：每次发新版改这里（和 index.html 的生成时间保持一致即可） */
const VERSION = '20261206-0113';
const CACHE = 'ai-notes-' + VERSION;

/* 只预缓存这几个不常变的；index.html 不预缓存 */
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
    // 页面：网络优先；断网才回落缓存。加 no-cache 让中间层也别给旧版
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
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
