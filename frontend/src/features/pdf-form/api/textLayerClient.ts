import type { PdfRect } from '../model/types';
import { resolveDetectorUrls } from './detectorClient';
import { detectorFetch, toDetectorRequestError, type DetectorRequestOptions } from './detectorHttp';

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

export async function fetchTextLayer(
  bytes: Uint8Array,
  filename: string,
  requestOptions?: DetectorRequestOptions,
): Promise<TextLayerResponse> {
  const formData = new FormData();
  const mime = filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png';
  const blob = new Blob([new Uint8Array(bytes)], { type: mime });
  formData.append('file', blob, filename);
  const resp = await detectorFetch(
    resolveDetectorUrls().detectTextUrl,
    { method: 'POST', body: formData },
    requestOptions,
  );
  if (!resp.ok) {
    throw await toDetectorRequestError(resp);
  }
  return (await resp.json()) as TextLayerResponse;
}
