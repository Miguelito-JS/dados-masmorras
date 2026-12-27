/* Faz o site abrir como app e mais rápido.
   A página sempre busca a versão nova primeiro; bibliotecas, fontes e retratos ficam guardados no aparelho. */
const CAIXA = 'masmorras-1';
const FIXOS = /^https:\/\/(cdn\.jsdelivr\.net|fonts\.gstatic\.com|fonts\.googleapis\.com)\//;

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CAIXA).then(c => c.add('./')).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k !== CAIXA).map(k => caches.delete(k)))).then(() => self.clients.claim())));

const guardar = async (chave, r) => { if (r.ok || r.type === 'opaque') (await caches.open(CAIXA)).put(chave, r.clone()); return r; };

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') {
    /* rede primeiro; sem internet (ou demorando demais), abre a última versão guardada */
    const pag = u.pathname.endsWith('/mapa.html') ? 'mapa.html' : './';   // cada página guarda a sua cópia
    const rede = fetch(r.url, { cache: 'no-cache', credentials: 'same-origin' }).then(x => guardar(pag, x));   // sem isso o navegador segura a versão velha por até 10 minutos
    const espera = new Promise(ok => setTimeout(ok, 1500)).then(() => caches.match(pag)).then(x => x || rede);
    e.respondWith(Promise.race([rede, espera]).catch(() => caches.match(pag)));
  } else if (FIXOS.test(r.url)) {
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(y => guardar(r, y))));
  } else if (u.origin === location.origin && u.pathname.includes('/mapa/') && u.search.startsWith('?v=')) {
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(y => guardar(r, y))));   // cada versão tem o seu ?v=, então o guardado nunca fica velho
  } else if (u.origin === location.origin && u.pathname.endsWith('.bin') && u.pathname.includes('/mapa/')) {
    /* mapas 3D são pesados: baixa uma vez só; versão nova troca o ?v= */
    e.respondWith(caches.match(r).then(x => x || fetch(r).then(y => guardar(r, y))));
  } else if (u.origin === location.origin && u.pathname.includes('/p/')) {
    /* mostra o guardado na hora e atualiza por trás, para um desenho novo chegar na próxima vez */
    const novo = fetch(r).then(y => guardar(r, y));
    e.waitUntil(novo.catch(() => {}));
    e.respondWith(caches.match(r).then(x => x || novo));
  }
});
