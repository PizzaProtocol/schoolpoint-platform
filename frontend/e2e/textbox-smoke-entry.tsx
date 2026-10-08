import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TextBoxBrowserHarness } from '../src/features/pdf-form/sandbox/TextBoxBrowserHarness';

const queryClient = new QueryClient();

/**
 * Dev-only smoke harness for TEXT_BOX (NOT part of the app).
 * Mounts the REAL production cards (InteractivePdfCard, InteractiveImageCard)
 * in a real browser. All network is mocked at the HTTP layer by the
 * Playwright spec (document list, file bytes, OCR, annotation persist), so a
 * page reload restores annotations exactly like a server round-trip.
 */

window.addEventListener('load', () => {
  const rootEl = document.getElementById('root');
  if (rootEl == null) throw new Error('textbox smoke harness: #root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <TextBoxBrowserHarness />
      </QueryClientProvider>
    </StrictMode>,
  );
});
