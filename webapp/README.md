# Games Library Assistant (Web)

Offline-first React app (Vite + TypeScript) to:
- Import your PSN library JSON exported by the Chrome extension (psn_games.json)
- Store data locally in IndexedDB via Dexie
- Compute embeddings in-browser with the OpenAI API
- Run KNN (cosine) search and call a reasoning model to produce strict JSON results

No backend. Your data and API key stay in your browser.

## Tech
- Vite + React + TypeScript
- TailwindCSS
- Dexie (IndexedDB)
- Zod
- Clean architecture: Domain, Application, Infrastructure, UI

## Install and run
1) Install deps (in webapp/):
   - npm install
2) Dev:
   - npm run dev
3) Build:
   - npm run build
4) Preview:
   - npm run preview

## Usage

1) Settings
   - Open Settings page.
   - Paste your OpenAI API key.
   - Optionally choose models:
     - Embeddings: text-embedding-3-small (default), text-embedding-3-large
     - Reasoning: gpt-4o-mini (default), gpt-4o
   - Save. The key is stored locally in IndexedDB.

2) Import Library
   - Open Library page.
   - Drag & drop psn_games.json exported by the extension, or click to select it.
   - The app validates and upserts games to IndexedDB.
   - New/changed games are embedded (batched) using your API key.

3) Query
   - Open Query page.
   - Enter your question (e.g., “co-op shooters”, “story-driven RPGs”).
   - Optionally set K (10..100, default 50).
   - Run. The app:
     - Embeds the query.
     - Finds top-K by cosine similarity.
     - Sends compact candidate facts to the reasoning model with response_format=json_object.
     - Parses strict JSON and displays results: title, score, reason, link, image.

## Privacy
- No server. All library data and your key persist only in your browser via IndexedDB.
- Calls to OpenAI happen only when computing embeddings or running a query.

## Stability and resilience

This refactor strengthens the app for stability, offline behavior, and clearer boundaries.

Key improvements:
- Global error boundary
  - A global ErrorBoundary (ui/app/ErrorBoundary.tsx) wraps the app shell to prevent unexpected UI crashes and allow quick recovery via a Reload action.
- OpenAI client robustness
  - Timeouts with AbortController (default 30s).
  - Retries with exponential backoff for 429/5xx (limited attempts).
  - Structured error codes: TIMEOUT, NETWORK, RATE_LIMIT, SERVER, UNAUTHORIZED, INVALID_KEY, BAD_REQUEST.
  - All OpenAI calls return Result-like objects instead of throwing for expected runtime conditions.
- Cancellation + cooperative yielding
  - Long-running tasks (embeddings, queries) can be canceled via Cancel buttons.
  - Cooperative yielding between embedding batches to keep UI responsive.
- Offline-aware UX
  - Central online/offline listeners; debounced toasts when going offline and back online.
  - Query/Embedding actions are gated while offline, with clear messages.
- Persistence safety (Dexie)
  - Versioned schema with a no-op .upgrade() hook to prevent accidental data loss on future changes.
  - Transaction helper withTx() to avoid partial writes for bulk operations.
- Result normalization
  - Domain-level Result<T> type added and used by application layer to avoid throwing into UI paths.
- Safe images
  - SafeImage component renders a local gradient/initials placeholder on error, with no-referrer and lazy-loading.
- Accessibility/UX
  - Reduced-motion and color-scheme hints in CSS for smoother transitions respecting user preferences.
- Configuration + logging
  - Central constants (timeouts, batch sizes, clamps).
  - Lightweight logger gated by localStorage debug flag or ?debug URL param.

## Offline behavior

- Fully offline:
  - Browsing your imported library and previously computed embeddings.
- Requires network:
  - Building new embeddings.
  - Running queries (embedding the question and contacting the reasoning model).
- When offline:
  - UI disables actions that require network and shows informative toasts.
  - When the connection returns, a toast indicates you are back online.

## Debug logs

- Enable logs:
  - Append ?debug=1 to the URL or set localStorage.setItem('debug', '1').
- Disable logs:
  - Append ?debug=0 to the URL or set localStorage.setItem('debug', '0').
- Logs are emitted via a lightweight logger and are no-op unless enabled.

## Known limitations

- Images:
  - Some images may fail due to source CORS. This does not affect functionality; SafeImage shows a local placeholder with initials.
- Rate limits:
  - Requests may hit OpenAI rate limits. The client retries with backoff (limited attempts) and surfaces a stable error message.

## Configuration constants

See src/infrastructure/config/constants.ts:
- OPENAI_TIMEOUT_MS = 30000
- OPENAI_MAX_RETRIES = 2
- OPENAI_RETRY_BASE_MS = 600
- EMBED_BATCH_SIZE = 32
- QUERY_MAX_FACTS_PER_GAME = 200
- QUERY_REASON_MAX_CHARS = 240
- IDLE_YIELD_MS = 0

## Project structure
- src/
  - domain/      (types, validation, text)
  - application/ (import, embeddings, query, settings, cancellation)
  - infrastructure/
    - db/ (Dexie schema and instance)
    - repositories/ (games, embeddings, settings)
    - openai/ (client with timeout/retry/abort)
    - vector/ (similarity, text helpers)
    - config/ (models, constants)
    - net/ (online/offline helpers)
    - logging/ (lightweight logger)
  - ui/
    - components/ (Nav, FileDrop, Spinner, SafeImage, etc.)
    - pages/ (Library, Query, Settings)
    - hooks/ (useLiveCounts)
    - state/ (toast with offline/online toasts)
    - app/ (ErrorBoundary)


## Architecture (OOP + MobX)

- Layers
  - Infrastructure (IndexedDB, OpenAI, Repos)
    - Repositories (class-based): [GamesRepository](webapp/src/infrastructure/repositories/gamesRepo.ts:1), [EmbeddingsRepository](webapp/src/infrastructure/repositories/embeddingsRepo.ts:1), [SettingsRepository](webapp/src/infrastructure/repositories/settingsRepo.ts:1)
    - OpenAI client (class-based): [OpenAIClient](webapp/src/infrastructure/openai/OpenAIClient.ts:1)
  - Application (Use-case Services, no UI state)
    - [SettingsService](webapp/src/application/services/SettingsService.ts:1), [ImportService](webapp/src/application/services/ImportService.ts:1), [EmbeddingService](webapp/src/application/services/EmbeddingService.ts:1), [QueryService.runQuery()](webapp/src/application/services/QueryService.ts:1)
  - UI (React + MobX)
    - Root/Stores wiring: [RootStore](webapp/src/ui/state/stores/RootStore.ts:1), [StoreProvider](webapp/src/ui/state/StoreProvider.tsx:1)
    - Stores (observable UI state): [SettingsStore](webapp/src/ui/state/stores/SettingsStore.ts:1), [LibraryStore](webapp/src/ui/state/stores/LibraryStore.ts:1), [QueryStore](webapp/src/ui/state/stores/QueryStore.ts:1)
    - Pages (observer) use Stores: Settings, Library, Query

- Dependency flow
  - UI Pages -> MobX Stores -> Services -> Repositories/OpenAI -> IndexedDB/Network

- Notes
  - Keep offline-first, ErrorBoundary, cancelation, timeouts/retries, Result pattern.
  - “Use all embeddings” is driven by [QueryStore](webapp/src/ui/state/stores/QueryStore.ts:1) and processed by [QueryService.runQuery()](webapp/src/application/services/QueryService.ts:1).
  - All dependencies are configured centrally in [RootStore](webapp/src/ui/state/stores/RootStore.ts:1) and provided via [StoreProvider](webapp/src/ui/state/StoreProvider.tsx:1).
