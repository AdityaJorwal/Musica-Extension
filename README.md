# Musica Extension Repository

Musica is offline-first. Installing this repository adds optional network-backed
search, streaming, self-hosted server, and lyrics providers without bundling
those providers into the Flutter app.

## Install

Add either the repository root URL:

```text
https://raw.githubusercontent.com/AdityaJorwal/Musica-Extension/main
```

or a local checkout folder. Musica also accepts a direct URL or path to
`private-extensions.json`.

## Provider Protocol (v4)

Each JavaScript file exposes `globalThis.<id>`.

- **Search providers**: `getSearchRequests(query)` / `getSearchUrls(query)` / `getSearchUrl(query)`, plus `processSearchResponse(body)`.
- **Stream resolvers**: `getResolveRequests(title, artist, duration)` / `getResolveUrls(...)` / `getResolveUrl(...)` or `getTrackResolveRequests(resourceId)` / `getTrackResolveUrls(resourceId)`, plus `processResolveResponse(body)` returning a URL string, `{ url, headers, streamType, mimeType, quality }`, or `{ nextRequest }`.
- **URL resolvers**: `canHandleUrl(url)`, `getUrlResolveUrl(url)` / `getUrlResolveRequests(url)`, plus `processUrlResponse(body)`.
- **Configurable extensions**: `setConfig(configJson)` paired with `configSchema` in `private-extensions.json`.
- **Lyrics providers**: `getSearchUrl(title, artist, durationMs)` / `getSearchUrls(...)`, plus `processLyricsResponse(body)`.

The Dart app owns HTTP requests. JavaScript files only build request descriptors
and parse responses, keeping the sandbox synchronous and small.
