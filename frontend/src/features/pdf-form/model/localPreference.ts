/**
 * Generic display-preference storage (Phase 3).
 *
 * Several PDF viewer settings (shell theme, page night mode) share identical
 * semantics: a `localStorage`-backed value, never document/backend state,
 * synced across mounted instances via the `storage` event (cross-tab) and a
 * same-tab `CustomEvent` (several runtimes on one page, e.g. two PDF blocks).
 * This factory holds that mechanism once so each preference only declares
 * its key, fallback, (de)serialization and event name.
 */
export interface LocalPreference<T> {
  readonly key: string;
  readonly eventName: string;
  read(): T;
  write(value: T): void;
}

export function createLocalPreference<T>(config: {
  key: string;
  fallback: T;
  parse: (raw: string | null) => T;
  serialize: (value: T) => string;
  eventName: string;
}): LocalPreference<T> {
  return {
    key: config.key,
    eventName: config.eventName,
    read(): T {
      if (typeof window === 'undefined') return config.fallback;
      try {
        return config.parse(window.localStorage.getItem(config.key));
      } catch {
        return config.fallback;
      }
    },
    write(value: T): void {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(config.key, config.serialize(value));
        window.dispatchEvent(new CustomEvent<T>(config.eventName, { detail: value }));
      } catch {
        /* localStorage unavailable — value stays in memory only */
      }
    },
  };
}
