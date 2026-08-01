type RefreshCallback = () => Promise<string | null>;

class RefreshManager {
  private refreshPromise: Promise<string | null> | null = null;
  private refreshCallback: RefreshCallback | null = null;
  private subscribers: Array<(token: string | null) => void> = [];

  setRefreshCallback(callback: RefreshCallback): void {
    this.refreshCallback = callback;
  }

  async refreshToken(): Promise<string | null> {
    if (this.refreshPromise) {
      return new Promise<string | null>((resolve) => {
        this.subscribers.push(resolve);
      });
    }

    this.refreshPromise = this.executeRefresh();

    try {
      const token = await this.refreshPromise;
      this.subscribers.forEach((resolve) => resolve(token));
      return token;
    } finally {
      this.refreshPromise = null;
      this.subscribers = [];
    }
  }

  private async executeRefresh(): Promise<string | null> {
    if (!this.refreshCallback) return null;
    try {
      return await this.refreshCallback();
    } catch {
      return null;
    }
  }
}

export const refreshManager = new RefreshManager();
