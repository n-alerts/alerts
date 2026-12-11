// Shows each pushed alert and keeps the last 100 on this phone (IndexedDB) so
// the page can list them. The payload is decrypted by the browser before it
// reaches this script; only the alert server can create it.
const KEEP = 100;
function db() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("alerts", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("history", { keyPath: "id", autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function remember(item) {
  const d = await db();
  await new Promise((resolve) => {
    const tx = d.transaction("history", "readwrite");
    const store = tx.objectStore("history");
    store.add(item);
    const keys = store.getAllKeys();
    keys.onsuccess = () => { for (const k of keys.result.slice(0, Math.max(0, keys.result.length - KEEP))) store.delete(k); };
    tx.oncomplete = resolve; tx.onerror = resolve; tx.onabort = resolve;
  });
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = { body: event.data && event.data.text() }; }
  const title = data.title || "Alert";
  const body = data.body || "";
  const at = Date.now();
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, { body, icon: "icon-192.png", badge: "icon-192.png", timestamp: at }),
    remember({ title, body, at }).catch(() => {}),
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((list) => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
