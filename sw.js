// Guarda o código do app para uso sem internet. Nenhum dado passa por aqui.
// Ao publicar uma versão nova, mude o número abaixo.
const CACHE = 'financas-0.13.0';
const ARQUIVOS = ['./', 'index.html', 'styles.css', 'app.js', 'core.js', 'painel.js', 'perguntas.js', 'icones.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes.filter(n => n.startsWith('financas-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then(c => c.match(e.request, { ignoreSearch: true }))
    .then(guardado => guardado || fetch(e.request)));
});
