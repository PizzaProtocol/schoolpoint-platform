import type { User } from '../../types';
import { STORAGE_KEYS } from '../../utils/storageKeys';
import { cleanupRegistry } from '../../core/cleanupRegistry';

export interface AuthStorage {
  getAccessToken(): string | null;
  saveAccessToken(token: string): void;
  clearToken(): void;
  getUser(): string | null;
  saveUser(user: User): void;
  clearUser(): void;
  clear(): void;
}

function logDebug(...args: unknown[]) {
  if (import.meta.env.DEV) {
    console.debug('[AUTH_DEBUG]', ...args);
  }
}

class LocalStorageAuthStorage implements AuthStorage {
  private readonly ACCESS_TOKEN_KEY = STORAGE_KEYS.ACCESS_TOKEN;
  private readonly USER_KEY = STORAGE_KEYS.USER;

  getAccessToken(): string | null {
    if (typeof window === 'undefined') {
      return null;
    }
    const token = localStorage.getItem(this.ACCESS_TOKEN_KEY);
    logDebug('getAccessToken', { exists: !!token, length: token?.length, key: this.ACCESS_TOKEN_KEY });
    return token;
  }

  saveAccessToken(token: string): void {
    if (typeof window === 'undefined') {
      return;
    }
    logDebug('saveAccessToken', { exists: !!token, length: token?.length, key: this.ACCESS_TOKEN_KEY });
    localStorage.setItem(this.ACCESS_TOKEN_KEY, token);
  }

  clearToken(): void {
    if (typeof window === 'undefined') {
      return;
    }
    localStorage.removeItem(this.ACCESS_TOKEN_KEY);
  }

  getUser(): string | null {
    if (typeof window === 'undefined') {
      return null;
    }
    return localStorage.getItem(this.USER_KEY);
  }

  saveUser(user: User): void {
    if (typeof window === 'undefined') {
      return;
    }
    const serialised = JSON.stringify(user);
    localStorage.setItem(this.USER_KEY, serialised);
  }

  clearUser(): void {
    if (typeof window === 'undefined') {
      return;
    }
    localStorage.removeItem(this.USER_KEY);
  }

  clear(): void {
    logDebug('AUTH STORAGE CLEAR CALLED');
    this.clearToken();
    this.clearUser();
  }
}

export const authStorageService: AuthStorage = new LocalStorageAuthStorage();

cleanupRegistry.register(() => {
  authStorageService.clear();
});
