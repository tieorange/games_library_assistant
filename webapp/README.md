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

## Troubleshooting
- If you see “OpenAI API key missing”, set it in Settings.
- If the import file is invalid, ensure it is either:
  - an array of Game objects, or
  - an object with shape { version, exportedAt?, games: Game[] }.
- If the model returns malformed JSON, an error toast appears and raw content is logged to the console.

## Project structure
- src/
  - domain/      (types, validation, text)
  - application/ (import, embeddings, query, settings)
  - infrastructure/
    - db/ (Dexie schema and instance)
    - repositories/ (games, embeddings, settings)
    - openai/ (fetch clients)
    - vector/ (similarity, text helpers)
    - config/ (model lists)
  - ui/
    - components/ (Nav, FileDrop, Spinner)
    - pages/ (Library, Query, Settings)
    - hooks/ (useLiveCounts)
    - state/ (toast)
