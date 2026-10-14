# Frontend Architecture

## Current Implementation

### Stack

- React 19.2.6
- TypeScript ~6.0
- Vite 8.0.12
- MUI 6.4.8 (Material UI)
- Zustand 5.0.14 (client state)
- TanStack React Query 5.66.0 (server state)
- React Router 7.2.1
- React Hook Form 7.54.2 + Zod 3.24.1 (forms)
- Axios 1.7.9 (HTTP)
- Framer Motion 12.40.0 (animations)
- DnD Kit 6.3.1 (drag-and-drop)
- MathLive 0.110.0 + KaTeX 0.18.2 (math)
- Recharts 3.8.1 (charts)
- @xyflow/react 12.11.2 (node-based flow diagrams)

### Directory Structure

```
src/
├── main.tsx                    Entry point
├── app/
│   ├── layouts/                Layout components (MainLayout, AuthLayout, WorkspaceLayout)
│   ├── providers/              React Context providers (AuthProvider, ThemeProvider, etc.)
│   └── router/                 Route definitions (AppRouter, routes.ts)
├── features/                   30 feature modules
│   ├── auth/                   Login, forgot password
│   ├── content-studio/         Topics, lessons, activities, homework, exercises
│   ├── lesson-editor/          Block-based lesson editor
│   ├── task-editor/            Task/exercise visual editor (@xyflow)
│   ├── assessment/             Quizzes & questions (redirect to content paths)
│   ├── homework/               (integrated into content-studio)
│   ├── sidebar/                Server-driven navigation
│   ├── dashboard/              Dashboard widgets
│   ├── users/                  User CRUD
│   ├── roles/                  Role management
│   ├── audit/                  Audit trail viewer
│   ├── developer/              Developer mode
│   ├── system-admin/           System admin dashboard
│   ├── settings/               Platform settings
│   └── ...                     (20+ more features)
├── shared/                     Cross-cutting code
│   ├── api/                    API layer (ApiClient, endpoints, query keys, services)
│   ├── auth/                   SessionManager (FSM), validation
│   ├── components/             Shared presentational components
│   ├── context/                Execution context (school, edu system)
│   ├── crud/                   Generic CRUD framework (builder pattern)
│   ├── design-system/          Tokens, themes, reusable components
│   ├── hooks/                  Shared hooks
│   ├── i18n/                   Translation system
│   ├── navigation/             Navigation resolution, workspace mapping
│   ├── rbac/                   Permission viewer, guards
│   └── types/                  Domain types
├── assets/                     Static assets
└── test/                       Test infrastructure
```

### Routing

- `react-router-dom` v7 with `createBrowserRouter` (data router API)
- 6 workspaces: system, admin, content, teacher, student, parent
- Each workspace is lazy-loaded via `React.lazy`
- Route constants in `routes.ts` (422 lines)

### State Management

**Three-tier approach:**

1. **Zustand** — client state (context store, navigation, developer mode)
2. **React Context** — provider tree (auth, settings, theme, language)
3. **React Query** — server state (all API data)

### API Layer

- **ApiClient** (singleton Axios wrapper) with interceptors for auth, error handling, envelope unwrapping
- **Endpoint registry** (`endpoints.ts`) — single source of truth for all backend routes
- **Query key factory** (`queryKeys.ts`) — standardized cache keys
- **Error hierarchy** — typed error classes (Unauthorized, Forbidden, NotFound, Conflict, Validation, RateLimit, Server)

### Authentication Flow

- **SessionManager** — finite state machine (BOOTING → UNAUTHENTICATED | AUTHENTICATED)
- Token stored in localStorage (`sp.auth.access-token.v1`)
- User data stored in localStorage (`sp.auth.user.v1`)
- Cross-tab sync via `AuthEventBus`
- 401 handling with exclusion list for reference/password-change endpoints

### Feature Module Pattern

```
feature-name/
├── api/          API functions
├── components/   React components
├── hooks/        React hooks
├── pages/        Page components (route targets)
├── types/        TypeScript types
└── services/     Business logic
```

### Audio Player (`shared/audio/`)

`SchoolPointAudioPlayer` is a self-contained, reusable playback component. It
receives an asset reference and knows nothing about lessons, lesson ASTs,
exercises or any Zustand store — all state it produces is ephemeral UI state.

| File | Role |
|---|---|
| `types.ts` | `AudioPlaybackSnapshot`, `AudioPlaybackHandle`, failure reasons |
| `streamAuth.ts` | Stream URL + `Authorization`/`X-School-Id` headers, `ApiClient`-parity HTTP error mapping (401 logout, 403 bus) |
| `mediaStreamSource.ts` | `MediaSource` transport: authenticated `fetch` → `SourceBuffer.appendBuffer` → object URL on a private `<audio>` |
| `peaksProvider.ts` | `PeaksProvider` interface (future server-side peaks) |
| `clientSidePeaksProvider.ts` | Phase 3 provider: one deferred fetch, `OfflineAudioContext` decode at 8 kHz, downsample, 24 MB budget, LRU cache |
| `wavesurferAdapter.ts` | Owns the transport, lazily imports wavesurfer.js, renders peaks, exposes `AudioPlaybackHandle` (normal mode runs the renderer — `renderWaveform: true` through the SAME transport/handle, `setWaveformContainer` rebinds the canvas when the density toggle swaps the hosting branch; detached mode passes `renderWaveform: false`: no peaks/import/renderer, transport + seek + snapshot unchanged) |
| `SchoolPointAudioPlayer.tsx` | MUI surface: two presentations of one panel, selected strictly by the explicit `waveform` mode prop — normal panel (`waveform` omitted/false: pinned band, preview, Exercise; regular two-row density with the real wavesurfer.js waveform between the edge times, compact single-row density with the thin linear bar) and detached card (`waveform` true, movable canvas audio: 400px cap, thin linear progress bar, no waveform). Rate chip left, −10/−1/Play/+1/+10 transport centered, volume right; owner `actions` slot e.g. editor overflow menu. Same transport, snapshot and subcomponents in both; play/pause, time, status/error text, keyboard + ARIA |

**Why MSE instead of `<audio src>`:** backend auth is a stateless
`Authorization: Bearer` header, and media elements cannot attach headers — the
same limitation that forces image/PDF previews through a blob URL
(`useLessonAsset`). Downloading the whole asset first is not acceptable for long
recordings, so `fetch` owns the request and bytes are appended to a `SourceBuffer`
as they arrive. Playback starts after the first segment; no whole-asset blob is
created.

**Why wavesurfer.js is constructed without a URL:** `Player.setSrc` removes the
element's `src` whenever the incoming URL differs from the current one, which
would detach the MediaSource. The adapter therefore constructs wavesurfer with
`peaks` + `duration` + the transport's element as `media`; the deferred
constructor `load()` then short-circuits in `setSrc`. wavesurfer.js is used for
rendering and click/drag seeking only — play/pause go straight to the media
element, so a renderer failure cannot break playback. Note that
`load(url)` must never be used here: it calls `Fetcher.fetchBlob` and downloads
the entire file.

**Scope:** Phase 3 delivers the player only. Lesson/Exercise AUDIO integration and
server-side waveform generation are not part of it.

**Detached presentation (movable canvas audio):** `AudioNode` renders the
same `AudioBlockEditor` with the `waveform` presentation prop, so the player
runs the adapter with `renderWaveform: false` (no peaks, no wavesurfer.js
import) and draws its own thin linear progress bar (`LinearSeekBar`,
snapshot-driven position, same `seekToSeconds` transport API). The card is
visually capped at 400px (`DETACHED_CARD_MAX_WIDTH`, presentation-only —
node geometry/overlay untouched) and the `AudioNode` frame is transparent,
so the player card is the single visible surface (no second shell behind
it); drag, selection outline, resize handles and delete affordance are
unchanged. The pinned band (`PinnedAudioArea`), takeover bands, preview
renderer and registry surfaces render the normal waveform panel without the
prop (full-width, no cap) — no second engine, no store or layout changes.

### Design System

- CSS custom properties for accent color
- Light/dark themes with full MUI customization
- Role-specific colors (student, teacher, parent, administrator)
- Design tokens: spacing, radii, fonts, elevations, motion

### Render-Failure Guard (`AppErrorBoundary`)

`AppErrorBoundary` wraps the whole app in `AppRouter` (above `AppProviders`, so
a provider failure is caught too) and is mounted a second time in the workspace
slot (`WorkspaceErrorBoundary`, a thin subclass — one implementation only).
It also installs the page-level `error` / `unhandledrejection` listeners via
`shared/lib/browser/globalErrorHandlers.ts`.

Two failure classes are handled differently, classified by
`shared/lib/browser/thirdPartyExtensionErrors.ts` (`isThirdPartyExtensionError`):
- **Our own bug** → `console.error` with the component stack, fallback is
  `AppCrashScreen` («Что-то пошло не так» + «Перезагрузить»), localized via the
  `appError` dictionary and safe to render above the providers.
- **Third-party browser extension signature** (`chrome-extension://` /
  `moz-extension://`, a `content.js` / `background.js` / `popup.js` /
  `page.js` frame, a canary-only `useCache` call, the React DevTools global
  hook) → `console.warn` + a bounded silent remount of the subtree
  (`MAX_EXTENSION_RECOVERIES = 2`), because an extension that patches shared
  globals (`fetch`, `Promise`, timers, DevTools hook) can leave React's
  internals unable to finish the current render pass. Matching is strict so a
  real bug is never downgraded to a warning.

Not interceptable: an extension's **own** isolated-world exceptions (e.g.
`Uncaught (in promise) … at content.js:18`) never reach the page's listeners or
the React tree, so that console line stays. See `docs/ai/known-issues.md`.

### Testing

- **Vitest** (unit): 92 test files
- **Playwright** (E2E): 25 spec files (13 substantive, 12 debug)
- **Architecture tests**: deletion-verification only

## Historical Decisions

- Previous state management used Redux; now Zustand + React Query.
- Previous routing used React Router v6; now v7 with data router API.

## Known Issues

- No Vitest config file (embedded in vite.config.ts).
- E2E tests heavily focused on lesson editor (10+ of 13 substantive tests).
- 12 of 25 E2E files are debug/temporary (zz-* prefix).
- Playwright runs only Chromium (no Firefox/WebKit).
- Architecture tests verify deletion, not boundary enforcement.

## Needs Verification

- Whether all React Query hooks have proper `enabled` guards for authenticated queries.
- Whether all feature modules follow the standard pattern consistently.
