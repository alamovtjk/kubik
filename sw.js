// Офлайн-режим: всё приложение кэшируется после первого открытия.
// При каждом обновлении сайта меняйте VERSION, чтобы телефоны подтянули новую версию.
const VERSION = 'kubik-v3';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/style.css',
  './js/app.js', './js/ui.js', './js/i18n.js', './js/store.js', './js/session.js',
  './js/cube-model.js', './js/cube3d.js', './js/hints.js', './js/scanner.js', './js/solver.js', './js/solver-worker.js',
  './js/lessons.js', './js/views/home.js', './js/views/scan.js', './js/views/solve.js',
  './js/views/learn.js', './js/views/play.js',
  './vendor/three.min.js', './vendor/cube.js', './vendor/solve.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Сначала сеть (чтобы обновления приходили сразу), без сети — из кэша.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async cache => {
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return (await cache.match(req, { ignoreSearch: true })) || Response.error();
    }
  }));
});
