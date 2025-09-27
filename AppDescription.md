# Games Library Assistant

Games Library Assistant is an offline-first React web app for curating, enriching, and querying a personal console game collection. Import your PSN library export, and the app stores everything locally in IndexedDB via Dexie—no backend required.

Key capabilities:
- Library import & persistence: Drag-and-drop JSON exports from the companion browser extension, dedupe entries, and keep them saved in the browser.
- Automatic enrichment: Calls the Gamebrain API to pull in missing details like descriptions, genres, features, and artwork, caching results in localStorage for fast reuse.
- Semantic search: Computes OpenAI embeddings in-browser, maintains a local vector index, and runs reasoning-model prompts to answer natural-language questions about your games.
- Resilient UX: Supports offline browsing, tracks indexing progress, allows cancelation, and surfaces network status in toasts.

Because everything runs client-side, your library data, API keys, and enriched metadata stay on your machine.
