/* Giro — service worker
   Objetivo: abrir rápido e funcionar offline, sem nunca prender versão velha.
   - Páginas (HTML): rede primeiro; o cache é só reserva para quando não há internet.
   - Arquivos estáticos (ícones, fotos, manifest): cache primeiro, atualizando por trás.
   - A área do app (/app/) fica fora: ela é a porta para o painel e deve vir sempre da rede.
   Ao mudar esta lista ou a estratégia, troque a versão abaixo. */
'use strict';

const VERSAO = 'giro-v1';
const CASCA = [
  './',
  './index.html',
  './privacidade.html',
  './404.html',
  './manifest.webmanifest',
  './favicon.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSAO)
      /* um arquivo que falte não pode impedir o resto de guardar */
      .then(cache => Promise.allSettled(CASCA.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(nomes => Promise.all(nomes.filter(n => n !== VERSAO).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      /* fontes, WhatsApp etc.: rede normal */
  if (url.pathname.includes('/app/')) return;             /* painel: sempre da rede */
  if (url.pathname.endsWith('/sw.js')) return;

  const ehPagina = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');

  if (ehPagina) {
    /* rede primeiro: página nova aparece na hora; sem internet, usa a cópia guardada */
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) {
            const copia = res.clone();
            caches.open(VERSAO).then(cache => cache.put(req, copia));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then(guardada => guardada || caches.match('./404.html')))
    );
    return;
  }

  /* estáticos: responde do cache e atualiza por trás para a próxima visita */
  event.respondWith(
    caches.match(req).then(guardada => {
      const rede = fetch(req)
        .then(res => {
          if (res.ok) {
            const copia = res.clone();
            caches.open(VERSAO).then(cache => cache.put(req, copia));
          }
          return res;
        })
        .catch(() => guardada);
      return guardada || rede;
    })
  );
});
