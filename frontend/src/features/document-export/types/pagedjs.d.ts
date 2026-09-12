declare module 'pagedjs' {
  export class Previewer {
    constructor(options?: Record<string, unknown>);
    preview(content?: Element, stylesheets?: string[], renderTo?: Element): Promise<unknown>;
    hooks: Record<string, unknown>;
    size: {
      width: { value: number; unit: string };
      height: { value: number; unit: string };
      format: string | undefined;
      orientation: string | undefined;
    };
  }

  export class Chunker {
    constructor(content?: string, renderTo?: Element, options?: Record<string, unknown>);
    flow(content: string, renderTo?: Element): Promise<unknown>;
    pages: unknown[];
    total: number;
  }

  export class Polisher {
    constructor(skipFonts?: boolean);
    setup(): void;
    add(...stylesheets: string[]): Promise<void>;
  }
}

declare global {
  interface Window {
    Paged?: typeof import('pagedjs');
    PagedConfig?: {
      auto?: boolean;
      before?: () => Promise<void>;
      after?: (done?: unknown) => Promise<void>;
      content?: Element;
      stylesheets?: string[];
      renderTo?: Element;
      settings?: Record<string, unknown>;
    };
  }
}
