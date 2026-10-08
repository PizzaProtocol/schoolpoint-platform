export type DocumentSourceType = 'PDF' | 'IMAGE';

export interface DocumentSourceBase {
  sourceType: DocumentSourceType;
}

export interface PdfDocumentSource extends DocumentSourceBase {
  sourceType: 'PDF';
  pdf: import('pdfjs-dist').PDFDocumentProxy;
  numPages: number;
}

export interface ImageDocumentSource extends DocumentSourceBase {
  sourceType: 'IMAGE';
  imageUrl: string;
  width: number;
  height: number;
  bytes?: Uint8Array;
  fileName?: string;
  mimeType?: string;
}
