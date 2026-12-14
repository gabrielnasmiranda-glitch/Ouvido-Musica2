const CACHE_NAME = "ouvido-musical-v8";
const APP_FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./tone.js",
  "./audio.js",
  "./exercicios.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icone_ouvido_musical-32.png",
  "./icone_ouvido_musical-192.png",
  "./icone_ouvido_musical-512.png",
  "./logo_ouvido_musical.png",
  "./audio/salamander/C2.mp3",
  "./audio/salamander/Ds2.mp3",
  "./audio/salamander/Fs2.mp3",
  "./audio/salamander/A2.mp3",
  "./audio/salamander/C3.mp3",
  "./audio/salamander/Ds3.mp3",
  "./audio/salamander/Fs3.mp3",
  "./audio/salamander/A3.mp3",
  "./audio/salamander/C4.mp3",
  "./audio/salamander/Ds4.mp3",
  "./audio/salamander/Fs4.mp3",
  "./audio/salamander/A4.mp3",
  "./audio/salamander/C5.mp3",
  "./audio/salamander/Ds5.mp3",
  "./audio/salamander/Fs5.mp3",
  "./audio/salamander/A5.mp3",
  "./audio/salamander/C6.mp3",
  "./audio/berklee/guitar_LowEstring1.mp3",
  "./audio/berklee/guitar_Astring.mp3",
  "./audio/berklee/guitar_Dstring.mp3",
  "./audio/berklee/guitar_Gstring.mp3",
  "./audio/berklee/guitar_Bstring.mp3",
  "./audio/berklee/guitar_highEstring.mp3",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_FILES))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith("ouvido-musical-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (new URL(request.url).pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || caches.match("./index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
