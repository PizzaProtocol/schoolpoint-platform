import { createRoot } from 'react-dom/client';
import { StrictMode, useEffect, useMemo, useReducer, useState } from 'react';
import { pdfjs } from 'react-pdf';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { PdfPage } from '../src/features/pdf-form/components/PdfPage';
import { editorReducer } from '../src/features/pdf-form/model/editorReducer';
import { INITIAL_STATE, type EditorMode, type PdfExerciseField } from '../src/features/pdf-form/model/types';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

/**
 * Dev-only forensics harness for Interactive-PDF DESIGN field selection
 * (NOT part of the app). Mounts the REAL PdfPage (canvas + native text
 * layer + annotation layers + PdfFieldOverlay) in a real browser.
 *
 * - The PDF is generated in-memory with pdf-lib and contains real
 *   extractable text, so pdf.js renders a REAL native text layer — the same
 *   layer PdfPage promotes to zIndex:1/pointerEvents:auto in production.
 * - Field state runs through the REAL editorReducer (SELECT/MOVE/RESIZE/
 *   DELETE guards included), mirroring PdfFormEditor/InteractivePdfFullscreenEditor.
 * - Fields are mirrored to localStorage on every change (standing in for the
 *   bulk-PUT autosave), so a reload restores the persisted document exactly
 *   like a server round-trip — deleted fields must not come back.
 * - `?mode=VIEW` renders VIEW mode for negative assertions; default DESIGN.
 */

const STORAGE_KEY = 'sp.pdf-field.forensics.v1';

const SEED_FIELDS: PdfExerciseField[] = [
  {
    id: 'field-a',
    name: 'field_a',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 60, y: 640, width: 220, height: 28 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
  },
  {
    id: 'field-b',
    name: 'field_b',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 60, y: 580, width: 220, height: 28 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
  },
  {
    id: 'field-imp',
    name: 'imported_acro',
    type: 'TEXT',
    pageIndex: 0,
    rect: { x: 60, y: 520, width: 220, height: 28 },
    value: '',
    required: false,
    readOnly: false,
    fontSize: 12,
    textColor: '#000000',
    importedFromAcroForm: true,
  },
];

async function buildPdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  page.drawText('Forensics form page 1', { x: 60, y: 740, size: 18, font });
  page.drawText('Last name:', { x: 60, y: 648, size: 14, font });
  page.drawText('First name:', { x: 60, y: 588, size: 14, font });
  page.drawText('Imported acrofield:', { x: 60, y: 528, size: 14, font });
  page.drawText('Some body text below the fields for selection.', { x: 60, y: 460, size: 12, font });
  return doc.save();
}

function loadSeed(): PdfExerciseField[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw != null) {
      const parsed = JSON.parse(raw) as PdfExerciseField[];
      if (Array.isArray(parsed) && parsed.every((f) => typeof f?.id === 'string' && f?.rect != null)) {
        return parsed;
      }
    }
  } catch {
    /* malformed storage → seed defaults */
  }
  return structuredClone(SEED_FIELDS);
}

import { PdfFormEditor } from '../src/features/pdf-form/components/PdfFormEditor';

function FullStackApp({ pdf }: { pdf: PDFDocumentProxy }): React.JSX.Element {
  // Production /edit wiring: PdfQuestionComposer hosts PdfFormEditor, which
  // owns PdfViewer (text-selection hook, search) + PdfToolbar + properties
  // sidebar + its own editorReducer. Fields mirror to localStorage (bulk-PUT
  // stand-in); selection is observed via the selected border in the DOM.
  const [fields, setFields] = useState<PdfExerciseField[]>(() => loadSeed());
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fields));
    } catch {
      /* storage unavailable */
    }
  }, [fields]);
  useEffect(() => {
    (window as unknown as { __pdfForensics?: object }).__pdfForensics = {
      get fields() {
        return fields;
      },
    };
  }, [fields]);
  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div
        data-forensics-ready="true"
        data-forensics-stack="full"
        data-forensics-field-count={fields.length}
        data-forensics-field-ids={fields.map((f) => f.id).join(',')}
      />
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <PdfFormEditor
          pdf={pdf}
          initialFields={fields}
          numPages={1}
          onChange={setFields}
        />
      </div>
    </div>
  );
}

function ForensicsApp(): React.JSX.Element {
  const stack = useMemo(() => new URLSearchParams(window.location.search).get('stack'), []);
  const mode = useMemo<EditorMode>(() => {
    const m = new URLSearchParams(window.location.search).get('mode');
    return m === 'VIEW' || m === 'FILL' ? m : 'DESIGN';
  }, []);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, dispatch] = useReducer(editorReducer, undefined, () => ({
    ...INITIAL_STATE,
    mode,
    fields: loadSeed(),
    totalPages: 1,
  }));

  useEffect(() => {
    let cancelled = false;
    buildPdfBytes()
      .then((bytes) => getDocument({ data: bytes.slice().buffer as ArrayBuffer }).promise)
      .then((proxy) => {
        if (!cancelled) setPdf(proxy);
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'PDF load failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // localStorage mirror stands in for the bulk-PUT autosave (same fields array
  // the composer persists); reload restores it like a server round-trip.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.fields));
    } catch {
      /* storage unavailable — forensics continues without persistence */
    }
  }, [state.fields]);

  useEffect(() => {
    (window as unknown as { __pdfForensics?: object }).__pdfForensics = {
      get fields() {
        return state.fields;
      },
      get selectedFieldId() {
        return state.selectedFieldId;
      },
    };
  }, [state.fields, state.selectedFieldId]);

  if (loadError) return <div data-forensics-error>{loadError}</div>;
  if (!pdf) return <div data-forensics-loading>loading pdf…</div>;

  if (stack === 'full') return <FullStackApp pdf={pdf} />;

  return (
    <div style={{ width: 800, margin: '0 auto', padding: 16 }}>
      <div
        data-forensics-ready="true"
        data-forensics-mode={state.mode}
        data-forensics-selected={state.selectedFieldId ?? ''}
        data-forensics-field-count={state.fields.length}
        data-forensics-field-ids={state.fields.map((f) => f.id).join(',')}
      />
      <PdfPage
        pdf={pdf}
        pageIndex={0}
        fields={state.fields}
        mode={state.mode}
        selectedFieldId={state.selectedFieldId}
        onFieldSelect={(fieldId) => dispatch({ type: 'SELECT_FIELD', fieldId })}
        onFieldValueChange={(fieldId, value) => dispatch({ type: 'UPDATE_FIELD_VALUE', fieldId, value })}
        onFieldAdd={(field) => dispatch({ type: 'ADD_FIELD', field })}
        onFieldDelete={(fieldId) => dispatch({ type: 'DELETE_FIELD', fieldId })}
        onFieldMove={(fieldId, rect) => dispatch({ type: 'MOVE_FIELD', fieldId, rect })}
        onFieldResize={(fieldId, rect) => dispatch({ type: 'RESIZE_FIELD', fieldId, rect })}
        onTabNavigation={() => {}}
        fillValues={{}}
        fillActiveFieldId={null}
        onFillFieldValueChange={() => {}}
        onFillFieldFocus={() => {}}
        onFillTabKey={() => {}}
        onFillSetFieldRef={() => {}}
        onFillClearActiveField={() => {}}
        annotationTool="SELECT"
      />
    </div>
  );
}

window.addEventListener('load', () => {
  const rootEl = document.getElementById('root');
  if (!rootEl) throw new Error('#root missing');
  createRoot(rootEl).render(
    <StrictMode>
      <ForensicsApp />
    </StrictMode>,
  );
});
