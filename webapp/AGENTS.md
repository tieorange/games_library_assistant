# Repository Guidelines

## Architecture Overview
- Layered clean architecture: UI pages trigger application services, which marshal domain helpers and infrastructure adapters (Dexie, OpenAI). Keep data moving top → down to preserve testability.
- Offline-first: repositories under `src/infrastructure/db` cache PSN metadata and embeddings; network-dependent work consults connectivity utilities in `src/infrastructure/net` before calling external APIs.
- Error strategy: application services return typed `Result` objects consumed by UI toasts; `src/ui/app/ErrorBoundary.tsx` isolates rendering failures so navigation stays intact.

## Project Structure & Module Organization
- `src/domain`: TypeScript models, zod schemas, text utilities. Add new business rules here; no React or browser imports.
- `src/application`: orchestration modules (`import.ts`, `query.ts`, `embeddingIndex.ts`, `settings.ts`, `cancellation.ts`) that accept repositories/clients as arguments. Keep them deterministic for unit tests.
- `src/infrastructure`: integration layer for OpenAI clients, Dexie schema + repositories, logging, config constants, and vector math. Wrap new external services here before exposing them upward.
- `src/ui`: React components, pages, hooks, and MobX state. UI-only types stay in `src/ui/types.ts`. `src/router.tsx` defines routes; `App.tsx` composes layout, nav, error boundary, and toast host.
- Root files: `index.html`, `vite.config.ts`, Tailwind/PostCSS configs, and TypeScript project refs (`tsconfig*.json`).

## Environment & Configuration
- OpenAI keys never leave the browser. Users paste them in Settings; `settingsRepo` persists the value in IndexedDB. Provide clear reset paths instead of manual localStorage edits.
- Enable structured logs with `localStorage.setItem('debug', '1')` or `?debug=1`. Logging utilities live in `src/infrastructure/logging` and stay silent unless toggled.
- Runtime constants (timeouts, retry caps, embedding batch size) live in `src/infrastructure/config/constants.ts`. Update accompanying UI strings when tweaking these values.

## Build, Test, and Development Commands
- `npm install`: aligns dependencies with `package-lock.json`; rerun after merging branches that touch `package.json`.
- `npm run dev`: launches Vite on `http://localhost:5173` with HMR. Use DevTools offline simulator and different viewport sizes from this server.
- `npm run build`: runs `tsc -b` (strict type check) then bundles to `dist/`. Treat build success as the current regression gate.
- `npm run preview`: serves the bundle via Vite preview; validate routing, offline UX, and Mobile Safari quirks here.
- When tests are introduced, expose them via `npm run test` so contributors have a consistent entry point.

## Coding Style & Naming Conventions
- Strict TypeScript: no `any`, prefer discriminated unions, and export domain DTOs for reuse by UI.
- Naming: React components + MobX stores use `PascalCase` filenames (`ToastHost.tsx`); utilities use `camelCase` (`network.ts`). Align filename with the default export.
- Formatting: two-space indentation, single quotes, trailing commas (Prettier defaults). Tailwind drives styling—group class strings by role (layout, spacing, color, state) for readability.
- MobX stores live in `src/ui/state`. Expose derived values via getters, mutate via class methods, and surface them through hooks in `src/ui/hooks` to keep components declarative.
- Preserve boundaries: UI never imports Dexie or OpenAI clients directly; application layer should not reference DOM APIs.

## Testing Guidelines
- Formal testing stack is pending. Plan on Vitest + React Testing Library and register `npm run test` once added.
- Co-locate specs beside source (`*.spec.ts[x]`) or mirror the folder in `__tests__/`. Domain tests should cover validation/text helpers purely; application tests rely on stubbed repositories to verify batching, retries, and cancellation; UI tests focus on Settings, Import, and Query flows with mocked stores.
- Name tests as behavior statements (`'cancels embeddings when offline'`). Target complete coverage for new domain/application modules and smoke coverage for UI flows. Document temporary gaps in PR notes.
- Until CI exists, record manual verification (build, preview, offline/online toggles, screenshots) in every PR.

## Commit & Pull Request Guidelines
- Commit subjects: imperative, ≤72 chars (`Add offline toast messaging`). Use bodies for rationale, references, or follow-up tasks.
- Keep commits focused by layer; avoid mixing large refactors with feature work unless justified in the message body.
- PR checklist: describe problem + solution, list verification commands, include screenshots/clips for UI changes, and link issues or tickets. Flag any data migrations or IndexedDB resets prominently.
- Request review before merging. Address feedback with follow-up commits or threaded replies; avoid force-pushing during review unless coordinated.

## Security & Operational Notes
- Never log or share OpenAI API keys or user library data. Scrub debug output before posting snippets.
- Respect throttle settings in `src/infrastructure/config/constants.ts`; raising `EMBED_BATCH_SIZE` or retry counts impacts rate limits and UX.
- Offline behavior depends on browser events and cancellable tasks (`src/application/cancellation.ts`). Re-test cancel flows whenever long-running processes change.
- When extending persistence, bump Dexie versions in `src/infrastructure/db/schema.ts` and use the `withTx` helper for multi-entity writes to avoid inconsistent IndexedDB state.
