export type CrudEventType =
  | 'entity.loaded'
  | 'entity.created'
  | 'entity.updated'
  | 'entity.deleted'
  | 'selection.changed'
  | 'filter.changed'
  | 'sort.changed'
  | 'page.changed'
  | 'dialog.opened'
  | 'dialog.closed'
  | 'search.changed'
  | 'before.create'
  | 'before.update'
  | 'before.delete'
  | 'after.create'
  | 'after.update'
  | 'after.delete'
  | 'error';

export interface CrudEvent {
  type: CrudEventType;
  entityName: string;
  timestamp: number;
  payload?: unknown;
}

type EventHandler = (event: CrudEvent) => void;

class CrudEventBusImpl {
  private handlers = new Map<string, Set<EventHandler>>();

  on(type: CrudEventType | CrudEventType[], handler: EventHandler): () => void {
    const types = Array.isArray(type) ? type : [type];
    types.forEach((t) => {
      if (!this.handlers.has(t)) {
        this.handlers.set(t, new Set());
      }
      this.handlers.get(t)!.add(handler);
    });
    return () => {
      types.forEach((t) => {
        this.handlers.get(t)?.delete(handler);
      });
    };
  }

  emit(type: CrudEventType, entityName: string, payload?: unknown): void {
    const event: CrudEvent = { type, entityName, timestamp: Date.now(), payload };
    this.handlers.get(type)?.forEach((handler) => {
      try {
        handler(event);
      } catch {
        console.error(`[CrudEventBus] Error in handler for ${type}:`);
      }
    });
    this.handlers.get('*' as never)?.forEach((handler) => {
      try {
        handler(event);
      } catch {
        console.error(`[CrudEventBus] Error in wildcard handler for ${type}:`);
      }
    });
  }

  off(type: CrudEventType, handler: EventHandler): void {
    this.handlers.get(type)?.delete(handler);
  }

  clear(entityName?: string): void {
    if (entityName) {
      this.handlers.forEach((handlers, type) => {
        handlers.forEach((h) => {
          this.handlers.get(type)?.delete(h);
        });
      });
    } else {
      this.handlers.clear();
    }
  }
}

export const crudEventBus = new CrudEventBusImpl();
