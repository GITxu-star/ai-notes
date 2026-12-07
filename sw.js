/* ============================================================
 *  sw.js — 2026-12-07 自毁版：让所有旧 Service Worker 立即下线
 *
 *  为什么这样做：
 *    旧 SW 在浏览器里拦截请求并报错（Failed to convert value to 'Response'），
 *    导致页面加载失败。而旧 SW 自己不会主动更新。
 *
 *  办法：
 *    新版 SW 一被安装，立刻 unregister 自己、删掉所有缓存，
 *    然后刷新所有受控页面。执行完后浏览器就没有 SW 了，页面直接走网络。
 *
 *  以后要恢复离线能力，把 unregister 换成正常缓存逻辑。
 * ============================================================ */

const VERSION = '20261207-1415';   /* 构建时会自动替换成当前时间 */

self.addEventListener('install', function (e) {
  /* 立刻跳过等待，马上成为 active */
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    try {
      /* ① 删掉所有缓存 */
      const keys = await caches.keys();
      await Promise.all(keys.map(function (k) { return caches.delete(k); }));

      /* ② 注销自己 */
      await self.registration.unregister();

      /* ③ 刷新所有受控页面，让它们重新走网络 */
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(function (c) {
        try { c.navigate(c.url); } catch (err) {}
      });
    } catch (err) {
      /* 任何一步失败都不影响页面 */
    }
  })());
});

/* fetch 事件：不做任何拦截，直接放行
   （不写 respondWith 就不会接管请求） */
self.addEventListener('fetch', function (e) {
  /* 什么都不做 = 浏览器按默认方式请求 */
});
