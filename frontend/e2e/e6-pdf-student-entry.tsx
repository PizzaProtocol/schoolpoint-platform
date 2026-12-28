import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExerciseSolverDialog } from '../src/features/content-studio/exercises/components/ExerciseSolverDialog';

/**
 * E6.2 dev-only student harness: mounts the REAL ExerciseSolverDialog
 * (student-safe documents fetch, PdfViewer FILL runtime, answer builder and
 * submit mutation). Document list/file/submit endpoints are intercepted by
 * Playwright routes in e6-pdf-student.spec.ts.
 */
localStorage.setItem('sp.auth.access-token.v1', 'e2e-student-token');

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ExerciseSolverDialog
        open
        exerciseId={7}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );
}
