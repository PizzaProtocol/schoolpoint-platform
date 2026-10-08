import { isThirdPartyExtensionError } from './thirdPartyExtensionErrors';

/**
 * Page-level handlers for failures that never reach a React boundary:
 * uncaught errors and unhandled promise rejections.
 *
 * Only failures carrying a third-party extension signature are touched — they
 * are logged as a warning and their default report is suppressed, so a broken
 * extension cannot flood the console with errors that are not ours. Anything
 * else keeps the browser's default behaviour untouched: a real bug of ours
 * still surfaces exactly as before.
 *
 * Note the honest limit: an extension's isolated-world exceptions never reach
 * these listeners (see `thirdPartyExtensionErrors.ts`), so this only covers
 * failures that surface in OUR page context.
 */

let activeInstalls = 0;

// Module-scope stable references: addEventListener/removeEventListener must
// always pair on the SAME function objects, regardless of the order in which
// holders release (per-call closures leaked the real listeners on any
// out-of-order unmount, e.g. HMR remounts).
const onError = (event: ErrorEvent): void => {
  if (!isThirdPartyExtensionError(event.error ?? event.message)) return;
  // Suppresses the default console report for this error only.
  event.preventDefault();
  console.warn('[GLOBAL] error caused by a browser extension', {
    message: event.message,
    filename: event.filename,
    line: event.lineno,
    column: event.colno,
  });
};

const onRejection = (event: PromiseRejectionEvent): void => {
  if (!isThirdPartyExtensionError(event.reason)) return;
  // Removes the "Uncaught (in promise)" console entry for this rejection.
  event.preventDefault();
  console.warn('[GLOBAL] unhandled rejection caused by a browser extension', event.reason);
};

export function installGlobalErrorHandlers(): () => void {
  activeInstalls += 1;
  if (activeInstalls === 1) {
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    // Reference counted: the boundary is mounted twice (app root + workspace
    // slot), and the listeners must survive until the LAST holder unmounts.
    activeInstalls -= 1;
    if (activeInstalls > 0) return;
    activeInstalls = 0;
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}
