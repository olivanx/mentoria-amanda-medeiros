const HOME_URL = new URL('/', self.location.origin).href;
const OFFLINE_PAGE = `<!doctype html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#F3EFE8">
<title>Sem conexão · Mentoria</title>
<style>
  body { margin: 0; padding: 2rem; min-height: 100vh; box-sizing: border-box; display: grid; place-items: center; background: #F3EFE8; color: #292524; font: 1rem/1.5 system-ui, sans-serif; }
  main { max-width: 24rem; padding: 2rem; border-radius: 1.5rem; background: #FDFCF8; }
  h1 { margin: 0; font-size: 1.75rem; }
  a { color: inherit; font-weight: 600; }
</style>
<main>
  <h1>Você está sem conexão</h1>
  <p>Conecte-se à internet para entrar na Mentoria e acessar seu cronograma.</p>
  <a href="/">Tentar novamente</a>
</main>
</html>`;

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const {request} = event;
  if (request.method !== 'GET' || request.mode !== 'navigate' ||
      request.destination !== 'document' || request.url !== HOME_URL) {
    return;
  }

  event.respondWith(fetch(request).catch(() => new Response(OFFLINE_PAGE, {
    headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'},
  })));
});
