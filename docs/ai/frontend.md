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

### Design System

- CSS custom properties for accent color
- Light/dark themes with full MUI customization
- Role-specific colors (student, teacher, parent, administrator)
- Design tokens: spacing, radii, fonts, elevations, motion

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
