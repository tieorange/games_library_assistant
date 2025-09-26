# PSN Library Assistant (MVP) — Chrome Extension

Offline-first Chrome extension to index your PSN Library from pages you visit (no backend, no external enrichment). Exports your games to JSON.

## Load the extension

1) Open Chrome → go to chrome://extensions  
2) Enable Developer mode (top right)  
3) Click “Load unpacked” and select the `extension/` folder

Files of interest:
- Manifest: [manifest.json](manifest.json)
- Background worker: [background.js](background.js)
- Shared helpers:
  - [common/messages.js](common/messages.js)
  - [common/storage.js](common/storage.js)
  - [common/schema.js](common/schema.js)
- Content scripts:
  - Library pages: [content/libraryContent.js](content/libraryContent.js)
  - Store detail placeholder: [content/detailContent.js](content/detailContent.js)
- UI:
  - Popup: [ui/popup.html](ui/popup.html), [ui/popup.js](ui/popup.js), [ui/popup.css](ui/popup.css)
  - Options: [ui/options.html](ui/options.html), [ui/options.js](ui/options.js), [ui/options.css](ui/options.css)
- Icons: [assets/icon16.png](assets/icon16.png), [assets/icon48.png](assets/icon48.png), [assets/icon128.png](assets/icon128.png)

Permissions and matches:
- Permissions: storage, downloads, tabs, scripting, activeTab
- Host permissions: https://*.playstation.com/*
- Content scripts:
  - Library pages: https://library.playstation.com/*
  - Store product placeholder: https://store.playstation.com/*/product/*

## Basic usage

1) Log in to your PlayStation account in Chrome.  
2) Open a library page, e.g. https://library.playstation.com/recently-purchased/1  
3) Click the extension icon → Popup opens.  
4) Click Start. The background worker drives a hidden tab across pages and collections, parsing inline Next.js JSON or the DOM to extract titles.  
5) When done (or at any time), click Export to download `psn_games.json`.

Options:
- Open the extension’s Options page (via the “Details” of the extension or right-click the icon → Options).
- Configure:
  - Collections: recently-purchased (default), recently-played, downloads, ps-plus
  - Throttle ms (default 400)
  - Deep scan and Max concurrency are reserved for future use and disabled in the MVP.

## What data is collected

Only data visible on the PSN pages you open:
- From inline JSON payloads (e.g., Next.js `__NEXT_DATA__`) and the DOM.
- No backend. No calls to PlayStation APIs by this extension.
- Extracted per game:
  - id, title, platform (PS4/PS5), mediaType, psPlus, imageUrl, storeUrl, librarySource, optional purchase/played dates (when present), and tags.
- Deduplication by id across pages and collections.

Schema and export:
- Schema version: 1.0.0
- Export filename: `psn_games.json`
- Export payload from [common/schema.js](common/schema.js) → [`SCHEMA.buildExportPayload()`](common/schema.js:108)

## How it works (MVP)

- Background orchestrator: [background.js](background.js)
  - Receives commands from popup/options:
    - [`startScan`](common/messages.js:18), [`stopScan`](common/messages.js:19), [`exportJson`](common/messages.js:20), [`getStatus`](common/messages.js:21), [`clearData`](common/messages.js:22)
  - Navigates a single tab through URLs like `https://library.playstation.com/{collection}/{pageIndex}`
  - Waits for content script messages with page results
  - Persists to `chrome.storage.local` via helpers in [`STORAGE`](common/storage.js:77)
  - Emits progress and completion events back to the UI:
    - [`progressUpdate`](common/messages.js:27), [`pageProcessed`](common/messages.js:28), [`scanComplete`](common/messages.js:29), [`error`](common/messages.js:30)

- Content script for library pages: [content/libraryContent.js](content/libraryContent.js)
  - Strategy:
    1) Parse inline Next.js JSON (`__NEXT_DATA__`) for items and pageInfo
    2) Fallback to DOM scraping when needed
  - Sends:
    - `{ type:'pageResults', collection, pageIndex, totalPages?, size?, totalCount?, games: [...] }`

- Popup UI: [ui/popup.html](ui/popup.html) + [`popup.js`](ui/popup.js:1)
  - Start/Stop/Export buttons
  - Live status: phase, collection, page X / Y, unique games

- Options UI: [ui/options.html](ui/options.html) + [`options.js`](ui/options.js:1)
  - Collections checkboxes
  - Throttle ms input
  - Reset defaults
  - Clear indexed data delegates to background [`clearData`](common/messages.js:22)

## Resumability

- Scan state is saved regularly under `scanState`:
  - Includes phase, current collection, page index, totals, and counters
- If the service worker reloads, a new Start will continue scanning with deduplication against already stored games.

## Privacy

- Offline-first: All processing is local.
- No external enrichment APIs.
- You can clear all stored extension data from Options → “Clear indexed data.”

## Troubleshooting

- If the popup shows no updates:
  - Ensure you’re on a matching library URL (e.g., `/recently-purchased/1`)
  - Verify you’re logged in to PSN
  - Check the extension has host permissions for `*.playstation.com`
  - Reopen the popup; progress continues in the background
- If Export fails:
  - Check that Chrome allows downloads by extensions
  - Try again after a few seconds

## Limitations (MVP)

- Deep scan of product pages is not implemented; [content/detailContent.js](content/detailContent.js) is a placeholder.
- Date fields (purchaseDate / lastPlayed) may not always be present from the page payloads.
- Site structure can change; DOM fallback is best-effort.

## Development notes

- Plain JavaScript, no build step.
- Manifest V3 service worker loads shared scripts via `importScripts`:
  - [`importScripts('common/messages.js', 'common/storage.js', 'common/schema.js')`](background.js:17)
- CSP for extension pages is set to: `script-src 'self'; object-src 'self'`.
