// Loaded into the service worker built by vite-plugin-pwa (workbox.importScripts in
// src/pwa/options.ts). Tapping the "rest is over" notification brings the app back:
// the open window if there is one, otherwise a new one at the start page.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => {
        const open = windows.find((client) => 'focus' in client)
        return open ? open.focus() : self.clients.openWindow('/')
      }),
  )
})
