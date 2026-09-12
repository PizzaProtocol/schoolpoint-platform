/**
 * usePdfExport — hook for server-side PDF generation via renderer-service.
 *
 * Sends the ExportDocument HTML to the Playwright-based renderer-service
 * and receives a PDF blob in return.
 */

import { useState, useCallback } from 'react';
import type { ExportDocument } from '../types/ExportDocument';
import { renderToHtml } from '../renderer/htmlRenderer';

interface UsePdfExportResult {
  exportPdf: (doc: ExportDocument, filename?: string) => Promise<void>;
  isExporting: boolean;
  error: string | null;
  progress: number;
}

const RENDERER_SERVICE_URL =
  import.meta.env.VITE_RENDERER_SERVICE_URL ?? 'http://localhost:3001';

export function usePdfExport(): UsePdfExportResult {
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const exportPdf = useCallback(
    async (doc: ExportDocument, filename?: string) => {
      setIsExporting(true);
      setError(null);
      setProgress(0);

      try {
        const html = renderToHtml(doc);

        setProgress(30);

        const response = await fetch(`${RENDERER_SERVICE_URL}/render/pdf`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${localStorage.getItem('access_token') ?? ''}`,
          },
          body: JSON.stringify({ html, filename: filename ?? doc.title }),
        });

        setProgress(80);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.message ?? `PDF generation failed (${response.status})`);
        }

        const blob = await response.blob();
        setProgress(100);

        // Trigger download
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename ?? doc.title}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PDF export failed');
        throw err;
      } finally {
        setIsExporting(false);
      }
    },
    [],
  );

  return { exportPdf, isExporting, error, progress };
}
