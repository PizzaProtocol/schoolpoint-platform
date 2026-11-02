# Media Management Page — Approved Design Contract

Status: APPROVED ETALON (as of current review)
Path: `/system/media` → `frontend/src/features/media/pages/MediaManagementPage.tsx`

## 1. Source Components (studied, unchanged)
- Entry: `MediaManagementPage.tsx`
- Layout: MUI `Box`, `Stack`, `Grid` (via `gridTemplateColumns`), `Card`, `CardContent`, `Paper`, `List`, `ToggleButtonGroup`
- Icons: `Folder`, `Image`, `Audiotrack`, `Videocam`, `Description`, `Storage`, `GridView`, `ViewList`, `ChevronRight`
- Navigation: `useNavigate` to `/admin/media/{category}` (images/audio/video/documents/storage)
- State: `viewMode` (`grid`/`list`) persisted in `localStorage`
- Data: local `folders` array (5 items, hard-coded titles/paths/colors)

## 2. Visual Contract (approved; must not change without user agreement)
- Theme: dark color scheme (page inherited from global MUI theme)
- Title: `Typography variant="h4"` — "Управление медиа"; row layout `justifyContent="space-between"` with toggle buttons right-aligned
- Toggle: `ToggleButtonGroup` exclusive, small size; `GridViewIcon` / `ViewListIcon`
- Grid mode: `display: 'grid'`, `gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))'`, `gap: 3`
- Card: `borderRadius: 2`, `cursor: 'pointer'`, `height: '100%'`, transition `all 0.2s ease-in-out`; hover `transform: translateY(-2px)`, `boxShadow: 6`
- Card content: centered `CardContent`, `py: 4`; icon stack `direction="row"` with `FolderIcon` (64px) + category icon (40px); title `Typography variant="h6"` colored `f.color`
- List mode: `Paper variant="outlined"`, `borderRadius: 2`; `ListItemButton` with divider, `py: 2`, `px: 3`; hover `bgcolor: 'action.hover'`; `ListItemIcon` colored `f.color`; `ListItemText` subtitle = `f.path`; `ChevronRightIcon`
- Colors per category: Images `#4a90e2`, Audio `#e67e22`, Video `#27ae60`, Documents `#e74c3c`, Storage `#00bcd4`
- Typography: titles `h6` (grid) / `subtitle1` fontWeight 500 (list); secondary `f.path`
- Responsive: auto-fill grid within existing layout; no new breakpoints added

## 3. Functional Contract (approved)
Exactly five categories must remain with these targets:
1. Изображения → `/admin/media/images`
2. Аудио → `/admin/media/audio`
3. Видео → `/admin/media/video`
4. Документы → `/admin/media/documents`
5. Хранилище на диске → `/admin/media/storage`
Toggle grid/list must keep working via localStorage (`media_folders_view_mode`).
No new categories; no removal; no target change without user request.

## 4. Files Investigated (not edited)
- `frontend/src/features/media/pages/MediaManagementPage.tsx`
- Related routes: `frontend/src/features/workspaces/SystemAdminRoutes.tsx`, `frontend/src/app/router/routes.ts`
- No style/theme files edited.
- No backend/API files edited.

## 5. Visual Regression Infrastructure (existing; not expanded without authorization)
- Playwright E2E installed (`frontend/package.json`: `test:e2e`, `test:e2e:ui`)
- Existing E2E spec folder: `frontend/e2e/` (e.g., `spa-navigation.spec.ts`, `dialog-layout.spec.ts`, `layout-trace.spec.ts`)
- No dedicated `screenshots/` or `baseline/` subfolder under `frontend/e2e/` found for media page.
- No automatic baseline creation performed.

## 6. Baseline / Screenshot Status
- No new screenshot baseline created (per instruction: without separate user authorization, do not add/update baselines).
- Proposed minimal path if user approves later: `frontend/e2e/screenshots/media-management-page.spec.ts` or `frontend/e2e/media-management-baseline/` using Playwright `toHaveScreenshot()` with current page state.
- Existing page state (current accepted design) is fixed as reference; any future changes must be compared against this reference.

## 7. Constraints for Future Changes
- Page source `MediaManagementPage.tsx` must not be rewritten for design fixes.
- No global theme/token changes that alter dark scheme, card radius, hover behavior, or grid sizing without explicit approval.
- Any change to `folders` array (add/remove/reorder) requires user agreement.
- If a common component change causes visual regression on this page: identify source, fix unintentioned regression, request approval if change is intentional.
- Update of this contract document only after explicit user consent.

## 8. Verification Performed (static only)
- Source read; components/structure documented.
- No `npm`, `vitest`, `playwright`, or build commands executed.
- No page edits made.
- No screenshot captured automatically.
- Stash untouched; protected areas untouched.
