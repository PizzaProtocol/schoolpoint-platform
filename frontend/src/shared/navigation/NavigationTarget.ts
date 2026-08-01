import { NAVIGATION_CONFIG } from './config';

function createStringEnum<T extends Record<string, unknown>>(obj: T): { [K in keyof T]: K } {
  const keys = Object.keys(obj) as (keyof T)[];
  return Object.fromEntries(keys.map(k => [k, k])) as { [K in keyof T]: K };
}

export const NavigationTarget = createStringEnum(NAVIGATION_CONFIG);
export type NavigationTarget = keyof typeof NAVIGATION_CONFIG;
