/* sw.js — service worker. Shows notifications, including Web Push when the site is closed.
   It must live at the site root (/sw.js) so it can control the whole site. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let d = { title: "GATE Planner", body: "" };
  try { d = e.data.json(); } catch (err) { /* keep default */ }
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, tag: d.key || undefined }));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then(list => (list.length ? list[0].focus() : self.clients.openWindow("/"))));
});
