type ForbiddenErrorListener = (info: ForbiddenErrorInfo) => void;

export interface ForbiddenErrorInfo {
  message: string;
  requiredPermission?: string;
  requestMethod?: string;
  requestPath?: string;
  requestId?: string;
}

class ForbiddenErrorBus {
  private listeners: Set<ForbiddenErrorListener> = new Set();

  subscribe(listener: ForbiddenErrorListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(info: ForbiddenErrorInfo): void {
    this.listeners.forEach((listener) => {
      try {
        listener(info);
      } catch (error) {
        console.error('Error in forbidden error listener:', error);
      }
    });
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const forbiddenErrorBus = new ForbiddenErrorBus();
