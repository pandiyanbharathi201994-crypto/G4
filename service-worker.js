'use strict';

const PREFIX = 'tnpsc-g4-';
const CACHE = `${PREFIX}shell-v11`;

const APP_FILES = [
  './',
  './index.html',
  './styles.css?v=11',
  './manifest.json?v=11',
  './offline.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/app.js?v=11',
  './src/storage.js',
  './src/data.js',
  './src/quiz.js',
  './data/syllabus.json',
  './data/lessons-tamil.json',
  './data/lessons-gs.json',
  './data/lessons-aptitude.json',
  './data/questions-tamil.json',
  './data/questions-gs.json',
  './data/questions-aptitude.json',
  './data/syllabus-english.json',
  './data/lessons-english.json',
  './data/questions-english.json',
  './data/translations-en.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        const cachedPage = (await caches.match(request)) || (await caches.match('./index.html'));
        return cachedPage || (await caches.match('./offline.html'));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
