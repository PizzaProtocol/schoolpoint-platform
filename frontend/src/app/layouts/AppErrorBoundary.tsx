import React from 'react';
import { installGlobalErrorHandlers } from '../../shared/lib/browser/globalErrorHandlers';
import { isThirdPartyExtensionError } from '../../shared/lib/browser/thirdPartyExtensionErrors';
import { AppCrashScreen } from './AppCrashScreen';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
  /** Bumped to force a full remount of the children after a silent recovery. */
  remountKey: number;
  /** Extension-caused recoveries already spent for this mounted boundary. */
  extensionRecoveries: number;
}

/**
 * How many times an extension-caused render error may be retried silently.
 * Bounded on purpose: a genuinely broken environment must reach the crash
 * screen instead of looping forever.
 */
const MAX_EXTENSION_RECOVERIES = 2;

/**
 * Root guard for render failures.
 *
 * Two failure classes, deliberately treated differently:
 * - OUR bug → log `console.error` with the component stack and show the crash
 *   screen. Same visibility as before, but the fallback is now an honest
 *   "something broke, reload" instead of a misleading "workspace not found".
 * - BROKEN EXTENSION signature (a foreign `content.js` frame, a canary-only
 *   `useCache` call, a `chrome-extension://` URL) → log `console.warn` and
 *   remount the subtree once or twice. Extensions that patch shared globals
 *   (Promise/fetch/timers/DevTools hook) can leave React's internals in a state
 *   where the current render pass throws; a fresh subtree frequently renders
 *   fine, so the user's editing session survives.
 *
 * The page-level `error` / `unhandledrejection` handlers are installed here so
 * promise failures that never reach React are filtered by the same rules.
 *
 * Errors thrown by an extension's OWN isolated world are not observable from
 * the page at all and are intentionally not handled — see
 * `shared/lib/browser/thirdPartyExtensionErrors.ts`.
 */
export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = {
    error: null,
    remountKey: 0,
    extensionRecoveries: 0,
  };

  private releaseGlobalHandlers: (() => void) | null = null;

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return { error };
  }

  componentDidMount(): void {
    this.releaseGlobalHandlers = installGlobalErrorHandlers();
  }

  componentWillUnmount(): void {
    this.releaseGlobalHandlers?.();
    this.releaseGlobalHandlers = null;
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    if (!isThirdPartyExtensionError(error)) {
      console.error('[AppErrorBoundary] Rendering error caught:', {
        message: error.message,
        name: error.name,
        stack: error.stack,
        componentStack: info.componentStack,
        timestamp: new Date().toISOString(),
        pathname: window.location.pathname,
      });
      if (import.meta.env.DEV) {
        console.error('[AppErrorBoundary] Full error object:', error);
      }
      return;
    }

    this.setState((prev) => {
      if (prev.extensionRecoveries >= MAX_EXTENSION_RECOVERIES) {
        // Out of retries: surface it instead of hiding a persistent problem.
        console.warn('[AppErrorBoundary] Browser-extension render error repeated, showing recovery screen', {
          attempts: prev.extensionRecoveries,
          message: error.message,
        });
        return null;
      }
      console.warn('[AppErrorBoundary] Browser-extension render error, remounting the tree', {
        attempt: prev.extensionRecoveries + 1,
        message: error.message,
        componentStack: info.componentStack,
      });
      return {
        error: null,
        extensionRecoveries: prev.extensionRecoveries + 1,
        remountKey: prev.remountKey + 1,
      };
    });
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return <AppCrashScreen error={this.state.error} />;
    }
    return <React.Fragment key={this.state.remountKey}>{this.props.children}</React.Fragment>;
  }
}
