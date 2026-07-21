export class TranslationCache {
  private cache = new Map<string, string>();

  get(key: string): string | undefined {
    return this.cache.get(key);
  }

  setAll(entries: Record<string, string>): void {
    for (const [key, value] of Object.entries(entries)) {
      this.cache.set(key, value);
    }
  }

  clear(): void {
    this.cache.clear();
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }
}
