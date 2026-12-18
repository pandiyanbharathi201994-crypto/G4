'use strict';

const PREFIX = 'tnpsc-g4-';
const CACHE = `${PREFIX}shell-v18`;

const APP_FILES = [
  './',
  './index.html',
  './styles.css?v=18',
  './manifest.json?v=18',
  './offline.html',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './app.js?v=18',
  './storage.js',
  './data.js',
  './quiz.js',
  './syllabus.json',
  './lessons-tamil.json',
  './lessons-gs.json',
  './lessons-aptitude.json',
  './questions-tamil.json',
  './questions-gs.json',
  './questions-aptitude.json',
  './syllabus-english.json',
  './lessons-english.json',
  './questions-english.json',
  './translations-en.json'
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






