import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PDFDocumentProxy } from 'pdfjs-dist';

const pdfStub = {
  numPages: 2,
  getData: async () => new Uint8Array([1, 2, 3, 4]),
} as unknown as PDFDocumentProxy;

const pdfDocument = {
  id: 'doc-1',
  version: 1,
  fields: [],
  annotations: [],
  sourcePageIndices: [0, 1],
  pageGeometry: null,
} as any;

vi.mock('./PdfViewer', () => ({
  PdfViewer: () => <div data-testid="pdf-viewer-mock" />,
}));

vi.mock('./PdfToolbar', () => ({
  PdfToolbar: () => <div data-testid="pdf-toolbar-mock" />,
}));

vi.mock('./PdfPreviewDialog', () => ({
  PdfPreviewDialog: () => null,
}));

vi.mock('./PdfFieldProperties', () => ({
  PdfFieldProperties: () => null,
}));

vi.mock('./AddPagesDialog', () => ({
  AddPagesDialog: () => null,
}));

vi.mock('./PdfSuggestionOverlay', () => ({
  PdfSuggestionActionsBar: () => null,
}));

vi.mock('../hooks/usePdfHistory', () => ({
  usePdfHistory: () => {},
}));

vi.mock('../hooks/usePdfFormFill', () => ({
  usePdfFormFill: () => ({
    values: {},
    activeFieldId: null,
    setFieldValue: vi.fn(),
    setActiveFieldId: vi.fn(),
    focusField: vi.fn(),
    handleTabKey: vi.fn(),
    setFieldRef: vi.fn(),
    reconcileFieldIds: vi.fn(),
  }),
}));

vi.mock('../hooks/usePdfDetectionSuggestions', () => ({
  usePdfDetectionSuggestions: () => ({
    isDetecting: false,
    suggestedFields: [],
    suggestedLines: [],
    detectMessage: null,
    applyNotice: null,
    hasSuggestions: false,
    detect: vi.fn(),
    acceptField: vi.fn(),
    rejectField: vi.fn(),
    acceptAll: vi.fn(),
    acceptPage: vi.fn(),
    acceptLine: vi.fn(),
    clearSuggestions: vi.fn(),
    replaceNonAcroForm: vi.fn(),
    dismissApplyNotice: vi.fn(),
    clearDetectMessage: vi.fn(),
  }),
}));

vi.mock('../hooks/usePdfTheme', () => ({
  usePdfTheme: () => ({ preference: 'system', effective: 'light', setPreference: vi.fn() }),
}));

vi.mock('../hooks/usePdfNightMode', () => ({
  usePdfNightMode: () => ({ enabled: false, setEnabled: vi.fn() }),
}));

vi.mock('../../../shared/audio/StickyAudioHeader', () => ({
  StickyAudioHeader: (props: any) => {
    const hasAudio = typeof props.assetUuid === 'string' && props.assetUuid.trim().length > 0;
    if (!hasAudio && props.readOnly) return null;
    return (
      <div data-testid="sticky-audio-header-mock" data-has-audio={hasAudio ? 'true' : 'false'} data-readonly={props.readOnly}>
        {hasAudio && <span data-testid="sticky-audio-player-mock">{props.title}</span>}
        {!props.readOnly && hasAudio && (
          <>
            <button data-testid="sticky-audio-pick-mock" onClick={props.onPick}>Выбрать существующее аудио</button>
            <button data-testid="sticky-audio-upload-mock" onClick={props.onUpload}>Загрузить с компьютера</button>
            <button data-testid="sticky-audio-remove-mock" onClick={props.onRemove}>Удалить аудио</button>
          </>
        )}
      </div>
    );
  },
}));

vi.mock('../../lesson-editor/blocks/audio/LessonAudioPicker', () => ({
  LessonAudioPicker: ({ onAttach }: { onAttach?: (r: { assetStorageKey: string; title: string | null; assetUuid: string }) => void }) => (
    <div data-testid="audio-picker-mock">
      <button
        data-testid="audio-picker-attach-mock"
        onClick={() =>
          onAttach?.({
            assetStorageKey: 'source-key',
            title: 'sen_001.mp3',
            assetUuid: '22222222-2222-2222-2222-222222222222',
          })
        }
      >
        attach
      </button>
    </div>
  ),
}));

vi.mock('../../content-studio/exercises/api/pdfExerciseDocument.api', () => ({
  pdfExerciseDocumentApi: {
    downloadFile: vi.fn(),
    updatePageGeometry: vi.fn(),
    updateSourcePageIndices: vi.fn(),
    replaceFields: vi.fn(),
    replaceAnnotations: vi.fn(),
    updateDocumentFile: vi.fn(),
  },
  pdfDocumentKeys: { list: vi.fn(), detail: vi.fn() },
}));

import { InteractivePdfFullscreenEditor } from './InteractivePdfFullscreenEditor';

function renderEditor(overrides: Partial<{
  audioAssetId: string | null;
  audioTitle: string | null;
  readOnly: boolean;
  lessonId: number | null;
  onAttachAudio: (r: { audioAssetId?: string; audioTitle?: string }) => void;
}> = {}) {
  const props = {
    pdf: pdfStub,
    pdfDocument,
    exerciseId: 1,
    onClose: vi.fn(),
    audioAssetId: null,
    audioTitle: null,
    readOnly: false,
    lessonId: null,
    onAttachAudio: vi.fn(),
    ...overrides,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return {
    ...render(
      <QueryClientProvider client={client}>
        <InteractivePdfFullscreenEditor {...props} />
      </QueryClientProvider>,
    ),
    props,
    client,
  };
}

describe('InteractivePdfFullscreenEditor audio header', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders sticky audio header with player in read-only mode when audio attached', () => {
    const { props } = renderEditor({
      audioAssetId: '11111111-1111-1111-1111-111111111111',
      audioTitle: 'sen_001.mp3',
      readOnly: true,
    });
    const header = screen.getByTestId('sticky-audio-header-mock');
    expect(header).toHaveAttribute('data-readonly', 'true');
    expect(screen.getByTestId('sticky-audio-player-mock')).toHaveTextContent('sen_001.mp3');
    expect(screen.queryByTestId('sticky-audio-pick-mock')).toBeNull();
    expect(screen.queryByTestId('sticky-audio-upload-mock')).toBeNull();
    expect(screen.queryByTestId('sticky-audio-remove-mock')).toBeNull();
    expect(props.onAttachAudio).not.toHaveBeenCalled();
  });

  it('renders nothing when read-only and no audio', () => {
    renderEditor({ audioAssetId: null, readOnly: true });
    expect(screen.queryByTestId('sticky-audio-header-mock')).toBeNull();
  });

  it('renders edit controls when audio attached and not read-only', () => {
    const { props } = renderEditor({
      audioAssetId: '11111111-1111-1111-1111-111111111111',
      audioTitle: 'sen_001.mp3',
      readOnly: false,
      lessonId: 5,
    });
    expect(screen.getByTestId('sticky-audio-player-mock')).toHaveTextContent('sen_001.mp3');
    expect(screen.getByTestId('sticky-audio-pick-mock')).toBeInTheDocument();
    expect(screen.getByTestId('sticky-audio-upload-mock')).toBeInTheDocument();
    expect(screen.getByTestId('sticky-audio-remove-mock')).toBeInTheDocument();
  });

  it('opens audio picker on pick and reports attached asset via onAttachAudio', async () => {
    const onAttachAudio = vi.fn();
    const { props } = renderEditor({
      audioAssetId: '11111111-1111-1111-1111-111111111111',
      readOnly: false,
      lessonId: 5,
      onAttachAudio,
    });
    fireEvent.click(screen.getByTestId('sticky-audio-pick-mock'));
    expect(await screen.findByTestId('audio-picker-mock')).toBeInTheDocument();
    expect(props.lessonId).toBe(5);
    fireEvent.click(screen.getByTestId('audio-picker-attach-mock'));
    expect(onAttachAudio).toHaveBeenCalledWith({
      audioAssetId: '22222222-2222-2222-2222-222222222222',
      audioTitle: 'sen_001.mp3',
    });
  });

  it('shows player after attaching audio without reopening (live prop update)', () => {
    const { rerender, props, client } = renderEditor({ audioAssetId: null, readOnly: false, lessonId: 5 });
    expect(screen.queryByTestId('sticky-audio-player-mock')).toBeNull();
    rerender(
      <QueryClientProvider client={client}>
        <InteractivePdfFullscreenEditor
          {...props}
          audioAssetId="22222222-2222-2222-2222-222222222222"
          audioTitle="sen_001.mp3"
        />
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('sticky-audio-player-mock')).toHaveTextContent('sen_001.mp3');
  });

  it('calls onAttachAudio with empty result on remove', () => {
    const onAttachAudio = vi.fn();
    renderEditor({ readOnly: false, lessonId: 5, onAttachAudio, audioAssetId: '11111111-1111-1111-1111-111111111111' });
    fireEvent.click(screen.getByTestId('sticky-audio-remove-mock'));
    expect(onAttachAudio).toHaveBeenCalledWith({});
  });
});
