import type { PdfExerciseField } from '../model/types';

interface DetectedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DetectedFieldResponse {
  page: number;
  rect: DetectedRect;
  confidence: number;
}

interface DetectionApiResponse {
  fields: DetectedFieldResponse[];
  diagnostics: {
    total_candidates: number;
    processing_time_ms: number;
  };
}

const DETECTOR_API_URL =
  import.meta.env.VITE_PDF_DETECTOR_URL ||
  'http://localhost:8000/api/pdf/detect-fields';

export function mapDetectedFieldsToExerciseFields(
  rawFields: DetectedFieldResponse[]
): PdfExerciseField[] {
  return rawFields.map((f, index) => ({
    id: crypto.randomUUID(),
    name: `field_${index + 1}`,
    type: 'TEXT' as const,
    pageIndex: f.page,
    rect: {
      x: Number(f.rect.x.toFixed(1)),
      y: Number(f.rect.y.toFixed(1)),
      width: Number(f.rect.width.toFixed(1)),
      height: Number(f.rect.height.toFixed(1)),
    },
    readOnly: false,
    required: false,
    value: '',
  }));
}

export async function detectFieldsFromPdfBytes(
  pdfBytes: Uint8Array
): Promise<PdfExerciseField[]> {
  const formData = new FormData();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  formData.append('file', blob, 'document.pdf');

  const response = await fetch(DETECTOR_API_URL, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Detector error (${response.status}): ${errorText}`);
  }

  const data: DetectionApiResponse = await response.json();
  return mapDetectedFieldsToExerciseFields(data.fields);
}
