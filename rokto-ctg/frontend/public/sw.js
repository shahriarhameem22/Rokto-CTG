self.addEventListener("push", (event) => {
  const n = event.data ? event.data.json() : { title: "Rokto CTG", body: "", link: "/notifications" };
  event.waitUntil(self.registration.showNotification(n.title, { body: n.body, icon: "/icon.svg", tag: n.tag, data: n.link }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL(event.notification.data || "/", self.location.origin).href));
});
