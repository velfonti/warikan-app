// v1 の service worker を片付けるためのファイル。
// v1 をホーム画面に入れた端末は、このファイルを更新として受け取り、
// 古いキャッシュを消して自分自身を登録解除し、v2 を読み込み直す。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('warikan-cache-')).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) client.navigate(client.url);
  })());
});
