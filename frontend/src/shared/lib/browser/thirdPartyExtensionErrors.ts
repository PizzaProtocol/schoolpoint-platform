/**
 * Classification of failures caused by THIRD-PARTY browser extensions.
 *
 * Hard boundary (verified, do not try to work around it): an extension's
 * content script runs in an ISOLATED world, so its OWN exceptions — e.g.
 * `Uncaught (in promise) TypeError: ... at content.js:18` — are reported to
 * the browser console / extension context and never reach the page's `error`
 * and `unhandledrejection` listeners, let alone the React tree. No code in
 * this app can intercept or silence that line.
 *
 * What IS observable are failures that surface INSIDE our code because a
 * broken extension patched something we share: `fetch`, `Promise`,
 * `setTimeout`, `queueMicrotask`, `addEventListener`, the React DevTools
 * global hook, or by shipping a second React copy. Those errors DO travel
 * through our render and promise paths, so they are the ones worth isolating
 * instead of letting them tear down an editor session.
 *
 * Matching is deliberately STRICT — only unmistakable extension markers
 * count, so a genuine bug of ours is never downgraded to a warning and never
 * silently retried. In particular `\buseCache\b` is a canary-React hook name
 * absent from this app (React 19.2.6 exposes only `unstable_useCacheRefresh`),
 * and `content.js` matches no file in this repository, so both are treated as
 * foreign even when they arrive without an extension URL.
 */

/** Schemes only browser extensions use. */
const EXTENSION_URL_RE = /(?:chrome|moz|safari-web)-extension:\/\//;

/**
 * Frames of an injected extension script. `\b` + the leading separator keep
 * this from matching unrelated words (`mycontent.js` in a message) while
 * matching the usual stack shapes: `at content.js:18:3`, `.../content.js`.
 */
const EXTENSION_SCRIPT_RE = /(?:^|[\s/@(])(?:content|background|popup|page)\.js\b/;

/**
 * React internals an extension may reach for. `useCache` is matched with a
 * word boundary on purpose: React's own `unstable_useCacheRefresh` must NOT
 * match it.
 */
const EXTENSION_HOOK_RE = /__REACT_DEVTOOLS_GLOBAL_HOOK__|\buseCache\b/;

/** Keys inspected on an arbitrary thrown value (ErrorEvent.reason, …). */
const SIGNATURE_KEYS = ['message', 'name', 'stack', 'filename', 'sourceURL'] as const;

/** Flatten any thrown value into the text a signature can be matched against. */
function collectSignatures(error: unknown): string {
  if (error == null) return '';
  if (typeof error === 'string') return error;
  if (typeof error !== 'object') return String(error);

  const parts: string[] = [];
  for (const key of SIGNATURE_KEYS) {
    const value = (error as Record<string, unknown>)[key];
    if (typeof value === 'string' && value.length > 0) parts.push(value);
  }
  // An ErrorEvent carries `message` and `filename` at the top level, but a
  // wrapper object may hold the real error one level down.
  const nested = (error as { error?: unknown }).error;
  if (nested != null && nested !== error) parts.push(collectSignatures(nested));

  return parts.join('\n');
}

/**
 * True when the failure carries a third-party extension signature.
 *
 * Used to decide "this is not our bug" — never to decide "ignore it": the
 * callers still have to report or recover, because an extension-caused failure
 * can leave our state inconsistent even though its origin is foreign.
 */
export function isThirdPartyExtensionError(error: unknown): boolean {
  const signatures = collectSignatures(error);
  if (signatures.length === 0) return false;
  return (
    EXTENSION_URL_RE.test(signatures) ||
    EXTENSION_SCRIPT_RE.test(signatures) ||
    EXTENSION_HOOK_RE.test(signatures)
  );
}

/**
 * Report a failure from a fire-and-forget promise: `console.warn` for a foreign
 * extension signature, `console.error` for everything else so our own bugs stay
 * visible. Shared by the global handlers and by the editor's floating promises
 * so both classify identically.
 */
export function reportAsyncFailure(context: string, error: unknown): void {
  if (isThirdPartyExtensionError(error)) {
    console.warn(`[${context}] ignored failure caused by a browser extension`, error);
    return;
  }
  console.error(`[${context}] failed`, error);
}
