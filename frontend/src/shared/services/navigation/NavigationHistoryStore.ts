type Listener = () => void;

const MAX_HISTORY = 20;

class NavigationHistoryStore {
  private history: string[] = [];
  private listeners: Set<Listener> = new Set();

  private currentIndex = -1;

  push(path: string): void {
    if (this.history[this.currentIndex] === path) return;
    this.history = this.history.slice(0, this.currentIndex + 1);
    this.history.push(path);
    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(-MAX_HISTORY);
    }
    this.currentIndex = this.history.length - 1;
    this.notify();
  }

  getRecent(count: number = 10): string[] {
    return this.history.slice(-count).reverse();
  }

  getPrevious(): string | null {
    if (this.currentIndex > 0) return this.history[this.currentIndex - 1];
    return null;
  }

  canGoBack(): boolean {
    return this.currentIndex > 0;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  }
}

export const navigationHistory = new NavigationHistoryStore();
