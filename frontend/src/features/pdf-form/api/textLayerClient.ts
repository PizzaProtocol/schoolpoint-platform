import type { PdfRect } from '../model/types';

export interface TextWord {
  id: string;
  text: string;
  bbox: PdfRect;
  confidence: number | null;
  language?: string | null;
}

export interface TextLine {
  id: string;
  text: string;
  bbox: PdfRect;
  words: TextWord[];
}

export interface TextPage {
  pageIndex: number;
  width: number;
  height: number;
  coordinateSpace: string;
  source: string;
  lines: TextLine[];
  wordCount: number;
  lineCount: number;
}

export interface TextLayerResponse {
  document: { pageCount: number; source: string; language: string | null };
  pages: TextPage[];
  diagnostics: Record<string, unknown>;
}

const TEXT_API_URL = import.meta.env.VITE_PDF_DETECTOR_URL?.replace('/detect-fields', '/detect-text') || 'http://localhost:8000/api/detect-text';

export async function fetchTextLayer(bytes: Uint8Array, filename: string): Promise<TextLayerResponse> {
  const formData = new FormData();
  const mime = filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png';
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  formData.append('file', blob, filename);
  const resp = await fetch(TEXT_API_URL, { method: 'POST', body: formData });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`TextLayer error (${resp.status}): ${txt}`);
  }
  return (await resp.json()) as TextLayerResponse;
}
