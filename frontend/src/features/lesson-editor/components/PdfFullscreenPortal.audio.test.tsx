import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { PdfFullscreenPortal } from './PdfFullscreenPortal';
import { usePdfFullscreenStore } from '../model/pdfFullscreenStore';

vi.mock('../../pdf-form/components/PdfShellThemeProvider', () => ({
  PdfShellThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

vi.mock('../../pdf-form/components/InteractivePdfFullscreenEditor', () => ({
  InteractivePdfFullscreenEditor: ({
    audioAssetId,
    audioTitle,
    readOnly,
  }: {
    audioAssetId?: string | null;
    audioTitle?: string | null;
    readOnly?: boolean;
  }) => (
    <div
      data-testid="fullscreen-editor-mock"
      data-audio-asset-id={audioAssetId ?? ''}
      data-audio-title={audioTitle ?? ''}
      data-readonly={readOnly ? 'true' : 'false'}
    />
  ),
}));

const pdfStub = { numPages: 1 } as unknown as PDFDocumentProxy;
const pdfDocument = { id: 'doc-1', version: 1, fields: [], annotations: [] } as any;

describe('PdfFullscreenPortal live audio selectors', () => {
  beforeEach(() => {
    usePdfFullscreenStore.setState({
      isOpen: false,
      pdf: null,
      pdfDocument: null,
      exerciseId: null,
      audioAssetId: null,
      audioTitle: null,
      readOnly: false,
      lessonId: null,
      onAttachAudio: null,
    });
  });

  it('passes audio from open() to the fullscreen editor', () => {
    usePdfFullscreenStore.getState().open({
      pdf: pdfStub,
      pdfDocument,
      exerciseId: 1,
      audioAssetId: '11111111-1111-1111-1111-111111111111',
      audioTitle: 'sen_001.mp3',
      readOnly: true,
    });

    render(<PdfFullscreenPortal />);

    const editor = screen.getByTestId('fullscreen-editor-mock');
    expect(editor).toHaveAttribute('data-audio-asset-id', '11111111-1111-1111-1111-111111111111');
    expect(editor).toHaveAttribute('data-audio-title', 'sen_001.mp3');
    expect(editor).toHaveAttribute('data-readonly', 'true');
  });

  it('updates the editor on attach and remove without reopening', () => {
    usePdfFullscreenStore.getState().open({
      pdf: pdfStub,
      pdfDocument,
      exerciseId: 1,
      audioAssetId: null,
      audioTitle: null,
      readOnly: false,
    });
    render(<PdfFullscreenPortal />);
    const editor = screen.getByTestId('fullscreen-editor-mock');
    expect(editor).toHaveAttribute('data-audio-asset-id', '');

    act(() => {
      usePdfFullscreenStore.getState().updateAudio({
        audioAssetId: '22222222-2222-2222-2222-222222222222',
        audioTitle: 'sen_001.mp3',
      });
    });
    expect(screen.getByTestId('fullscreen-editor-mock')).toHaveAttribute(
      'data-audio-asset-id',
      '22222222-2222-2222-2222-222222222222',
    );
    expect(screen.getByTestId('fullscreen-editor-mock')).toHaveAttribute('data-audio-title', 'sen_001.mp3');

    act(() => {
      usePdfFullscreenStore.getState().updateAudio({ audioAssetId: null, audioTitle: null });
    });
    expect(screen.getByTestId('fullscreen-editor-mock')).toHaveAttribute('data-audio-asset-id', '');
    expect(screen.getByTestId('fullscreen-editor-mock')).toHaveAttribute('data-audio-title', '');
  });
});
