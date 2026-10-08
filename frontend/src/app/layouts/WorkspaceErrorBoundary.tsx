import { AppErrorBoundary } from './AppErrorBoundary';

/**
 * Workspace slot of the root guard (`AppErrorBoundary` mounted in
 * `AppRouter`). Kept as its own component so the workspace subtree keeps its
 * own recovery scope — a crash there is remounted (extension signature) or
 * caught here instead of tearing down the providers above it, and the crash
 * screen still renders inside the theme.
 *
 * All behaviour lives in `AppErrorBoundary`; there is deliberately no second
 * implementation.
 */
export class WorkspaceErrorBoundary extends AppErrorBoundary {}
