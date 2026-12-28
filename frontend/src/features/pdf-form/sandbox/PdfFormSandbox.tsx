import React, { useRef, useCallback, useState } from 'react';
import { pdfjs } from 'react-pdf';
import { getDocument } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
import {
  PDFDocument,
  StandardFonts,
  PDFName,
  PDFArray,
  PDFDict,
  PDFNumber,
  PDFRef,
  degrees,
} from 'pdf-lib';
import { usePdfDocument } from '../hooks/usePdfDocument';
import { PdfFormEditor } from '../components/PdfFormEditor';
import { extractAcroFieldsRobust } from '../pdf/acroFormReader';
import { serializePdf } from '../pdf/pdfSerializer';
import { editorReducer } from '../model/editorReducer';
import { getNextTabTarget } from '../model/tabNavigation';
import type { EditorSnapshot, PdfExerciseField, EditorState } from '../model/types';
import { INITIAL_STATE } from '../model/types';

interface TestSuiteResult {
  name: string;
  passed: boolean;
  message: string;
}

// ---------------------------------------------------------------------------
// Утилита: сбор всех PDFRef, достижимых из AcroForm графа документа
// (Replicates the private collectEntireAcroFormGraph from pdfSerializer.ts)
// ---------------------------------------------------------------------------
function collectAcroFormRefs(pdfDoc: PDFDocument): Set<PDFRef> {
  const ctx = pdfDoc.context;
  const refs = new Set<PDFRef>();
  const visited = new Set<PDFRef>();

  const root = ctx.lookup(ctx.trailerInfo.Root);
  if (!(root instanceof PDFDict)) return refs;

  const acroFormRefOrDict = root.get(PDFName.of('AcroForm'));
  if (!acroFormRefOrDict) return refs;

  function traverse(entry: unknown): void {
    if (!entry) return;
    if (entry instanceof PDFRef) {
      if (visited.has(entry)) return;
      visited.add(entry);
      refs.add(entry);
      traverse(ctx.lookup(entry));
      return;
    }
    if (entry instanceof PDFDict) {
      for (const [key, val] of entry.entries()) {
        if (key instanceof PDFName && key.asString() === '/P') continue;
        traverse(val);
      }
      return;
    }
    if (entry instanceof PDFArray) {
      for (let i = 0; i < entry.size(); i++) {
        traverse(entry.get(i));
      }
    }
  }

  // Start traversal from the raw /AcroForm value.
  // If it's a PDFRef, the ref itself is added to the set before resolving.
  traverse(acroFormRefOrDict);
  return refs;
}

// ---------------------------------------------------------------------------
// Утилита: извлечение текста со страницы через pdfjs-dist
// ---------------------------------------------------------------------------
async function extractPageText(
  buffer: ArrayBuffer | Uint8Array,
  pageIndex: number
): Promise<string> {
  const loadingTask = getDocument({ data: new Uint8Array(buffer) });
  try {
    const pdfDoc = await loadingTask.promise;
    const page = await pdfDoc.getPage(pageIndex + 1); // pdfjs uses 1-based pages
    const textContent = await page.getTextContent();
    // TextMarkedContent items carry no `str` (present only with
    // includeMarkedContent); `in`-narrowing keeps TextItem without imports.
    return textContent.items
      .flatMap((item) => ('str' in item ? [item.str] : []))
      .join(' ');
  } finally {
    await loadingTask.destroy();
  }
}

export function PdfFormSandbox(): React.JSX.Element {
  const { pdf, fields, diagnostics, isLoading, error, loadDocument, numPages } = usePdfDocument();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [suiteResults, setSuiteResults] = useState<TestSuiteResult[] | null>(null);
  const [isRunningSuite, setIsRunningSuite] = useState(false);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        const buffer = reader.result as ArrayBuffer;
        loadDocument(buffer);
      };
      reader.readAsArrayBuffer(file);
    },
    [loadDocument]
  );

  // ---------------------------------------------------------------------------
  // ЭТАЛОННЫЙ 2-СТРАНИЧНЫЙ ФИКСТУР С КОРРЕКТНЫМ APPEARANCE
  // ---------------------------------------------------------------------------
  const handleLoadTestAcroForm = useCallback(async () => {
    setTestStatus('Creating test PDF with valid AcroForm fields...');
    try {
      const pdfDoc = await PDFDocument.create();
      const form = pdfDoc.getForm();
      const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

      // Page 1
      const page1 = pdfDoc.addPage([612, 792]);
      page1.drawText('Page 1 - Student Form', { x: 50, y: 750, font: helvetica, size: 16 });

      const nameField = form.createTextField('student_name');
      nameField.addToPage(page1, { x: 50, y: 700, width: 200, height: 24 });
      nameField.setFontSize(12);
      nameField.updateAppearances(helvetica);
      nameField.setText('Ivan Petrov');
      nameField.updateAppearances(helvetica);

      const ageField = form.createTextField('student_age');
      ageField.addToPage(page1, { x: 50, y: 660, width: 100, height: 24 });
      ageField.setFontSize(12);
      ageField.updateAppearances(helvetica);
      ageField.setText('15');
      ageField.updateAppearances(helvetica);

      const agreeCheck = form.createCheckBox('agree_terms');
      agreeCheck.addToPage(page1, { x: 50, y: 620, width: 16, height: 16 });
      agreeCheck.check();
      agreeCheck.updateAppearances();

      // Page 2
      const page2 = pdfDoc.addPage([612, 792]);
      page2.drawText('Page 2 - Additional Info', { x: 50, y: 750, font: helvetica, size: 16 });

      const notesField = form.createTextField('notes');
      notesField.addToPage(page2, { x: 50, y: 680, width: 400, height: 60 });
      notesField.setFontSize(12);
      notesField.updateAppearances(helvetica);
      notesField.setText('Sample notes content');
      notesField.updateAppearances(helvetica);

      const signatureCheck = form.createCheckBox('signature_confirmed');
      signatureCheck.addToPage(page2, { x: 50, y: 640, width: 16, height: 16 });
      signatureCheck.updateAppearances();

      const bytes = await pdfDoc.save();
      await loadDocument(bytes.buffer as ArrayBuffer);
      setTestStatus(`Test AcroForm loaded: 2 pages, 5 fields (Ivan Petrov, 15, agree_terms, notes, signature_confirmed)`);
    } catch (err) {
      setTestStatus(`Error creating test PDF: ${err instanceof Error ? err.message : 'Unknown'}`);
    }
  }, [loadDocument]);

  // ---------------------------------------------------------------------------
  // ПОЛНЫЙ АВТОМАТИЧЕСКИЙ РАННЕР DOD V9.2 (10 ТЕСТОВ)
  // ---------------------------------------------------------------------------
  const runAutomatedDoDSuite = useCallback(async () => {
    setIsRunningSuite(true);
    const results: TestSuiteResult[] = [];

    try {
      const helveticaFont = StandardFonts.Helvetica;

      // === TEST 1: Multi-Page & Metadata Integrity ===
      try {
        const doc = await PDFDocument.create();
        const form = doc.getForm();
        const font = await doc.embedFont(helveticaFont);
        const p1 = doc.addPage([600, 400]);
        const p2 = doc.addPage([600, 400]);

        const tf = form.createTextField('text_req');
        tf.addToPage(p1, { x: 10, y: 10, width: 100, height: 20 });
        tf.setFontSize(14);
        tf.enableRequired();
        tf.updateAppearances(font);
        tf.setText('Sample');
        tf.updateAppearances(font);

        const cb = form.createCheckBox('cb_ro');
        cb.addToPage(p2, { x: 10, y: 10, width: 20, height: 20 });
        cb.enableReadOnly();
        cb.check();
        cb.updateAppearances();

        const bytes = await doc.save();
        const extraction = await extractAcroFieldsRobust(bytes);

        const f1 = extraction.fields.find((f) => f.name === 'text_req');
        const f2 = extraction.fields.find((f) => f.name === 'cb_ro');

        const ok =
          extraction.fields.length === 2 &&
          f1?.pageIndex === 0 &&
          f1?.value === 'Sample' &&
          f1?.fontSize === 14 &&
          f1?.required === true &&
          f2?.pageIndex === 1 &&
          f2?.value === true &&
          f2?.readOnly === true;

        results.push({
          name: '1. Multi-Page & Metadata Integrity',
          passed: Boolean(ok),
          message: ok
            ? 'Pages 0 & 1 resolved, value, fontSize=14, required=true, readOnly=true intact.'
            : 'Failed to extract exact field metadata or page indices.',
        });
      } catch (err) {
        results.push({
          name: '1. Multi-Page & Metadata Integrity',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 2: Multi-Widget Rejection & Diagnostics ===
      try {
        const doc = await PDFDocument.create();
        const form = doc.getForm();
        const font = await doc.embedFont(helveticaFont);
        const p1 = doc.addPage([600, 400]);
        const p2 = doc.addPage([600, 400]);

        const multi = form.createTextField('shared_multi_widget');
        multi.addToPage(p1, { x: 10, y: 10, width: 100, height: 20 });
        multi.addToPage(p2, { x: 10, y: 10, width: 100, height: 20 });
        multi.updateAppearances(font);

        const bytes = await doc.save();
        const extraction = await extractAcroFieldsRobust(bytes);

        const presentInCanonical = extraction.fields.some((f) => f.name === 'shared_multi_widget');
        const presentInDiag = extraction.diagnostics.unsupportedFields.some(
          (u) => u.fieldName === 'shared_multi_widget' && u.type === 'UNSUPPORTED_MULTI_WIDGET'
        );

        const ok = !presentInCanonical && presentInDiag;
        results.push({
          name: '2. Multi-Widget Rejection & Diagnostics',
          passed: ok,
          message: ok
            ? 'Logical field with 2 widgets rejected entirely into diagnostics without partial leakage.'
            : 'Multi-widget field was not properly rejected from canonical model.',
        });
      } catch (err) {
        results.push({
          name: '2. Multi-Widget Rejection & Diagnostics',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 3: Non-Widget Preservation & TRUE Graph Isolation ===
      try {
        const doc = await PDFDocument.create();
        const ctx = doc.context;
        const p1 = doc.addPage([600, 400]);

        // 1. Создаем /Link аннотацию с точным Rect
        const linkDict = ctx.obj({
          Type: 'Annot',
          Subtype: 'Link',
          Rect: [50, 50, 150, 80],
        });
        const linkRef = ctx.register(linkDict);
        p1.node.set(PDFName.of('Annots'), ctx.obj([linkRef]));

        // 2. Создаем старое AcroForm поле (часть старого графа)
        const form = doc.getForm();
        const oldField = form.createTextField('old_leak_candidate');
        oldField.addToPage(p1, { x: 10, y: 10, width: 100, height: 20 });

        const originalBytes = await doc.save();

        // 3. Собираем СТАРЫЙ AcroForm граф ДО re-authoring
        const originalDoc = await PDFDocument.load(originalBytes);
        const oldRefs = collectAcroFormRefs(originalDoc);

        // 4. Выполняем Re-authoring с одним новым полем
        const canonicalField: PdfExerciseField = {
          id: '12345678-1234-1234-1234-123456789abc',
          name: 'Isolated Question',
          type: 'TEXT',
          pageIndex: 0,
          rect: { x: 200, y: 200, width: 100, height: 30 },
          value: 'Isolated Answer',
          required: false,
          readOnly: false,
        };

        const serialized = await serializePdf(originalBytes, { fields: [canonicalField], sourcePageIndices: null }, 'FILLABLE');

        // 5. Собираем НОВЫЙ AcroForm граф ПОСЛЕ re-authoring
        const reopenedDoc = await PDFDocument.load(serialized);
        const newRefs = collectAcroFormRefs(reopenedDoc);

        // 6. Инвариант: oldRefs ∩ newRefs === ∅ ( графы полностью изолированы )
        const intersection = [...oldRefs].filter((ref) => newRefs.has(ref));
        const graphIsolated = intersection.length === 0;

        // 7. Проверяем /Annots страницы:
        //    - /Link аннотация с точным Rect сохранена
        //    - Ровно 1 Widget (новый), старые Widget отсутствуют
        const page1Reopened = reopenedDoc.getPage(0);
        const annots = reopenedDoc.context.lookup(page1Reopened.node.get(PDFName.of('Annots')));

        let linkExactRect = false;
        let widgetCount = 0;
        if (annots instanceof PDFArray) {
          for (let i = 0; i < annots.size(); i++) {
            const item = reopenedDoc.context.lookup(annots.get(i));
            if (item instanceof PDFDict) {
              const subtype = item.get(PDFName.of('Subtype'))?.toString();
              if (subtype === '/Link') {
                const rectArr = reopenedDoc.context.lookup(item.get(PDFName.of('Rect')));
                if (rectArr instanceof PDFArray && rectArr.size() === 4) {
                  const r0 = rectArr.lookupMaybe(0, PDFNumber);
                  const r1 = rectArr.lookupMaybe(1, PDFNumber);
                  const r2 = rectArr.lookupMaybe(2, PDFNumber);
                  const r3 = rectArr.lookupMaybe(3, PDFNumber);
                  linkExactRect =
                    r0?.asNumber() === 50 &&
                    r1?.asNumber() === 50 &&
                    r2?.asNumber() === 150 &&
                    r3?.asNumber() === 80;
                }
              }
              if (subtype === '/Widget') widgetCount++;
            }
          }
        }

        // Инвариант: link preserved + exactly 1 new widget + 0 old widgets
        const noOldWidgets = widgetCount === 1;
        const ok = graphIsolated && linkExactRect && noOldWidgets;
        results.push({
          name: '3. Non-Widget Preservation & TRUE Graph Isolation',
          passed: ok,
          message: ok
            ? `Link Rect [50,50,150,80] intact, oldRefs∩newRefs = ∅, exactly 1 new Widget, 0 old Widgets.`
            : `Failed: graphIsolated=${graphIsolated}, linkExactRect=${linkExactRect}, widgets=${widgetCount}`,
        });
      } catch (err) {
        results.push({
          name: '3. Non-Widget Preservation & TRUE Graph Isolation',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 4: FLATTEN — "Student Answer Text" becomes static content ===
      try {
        const doc = await PDFDocument.create();
        const form = doc.getForm();
        const font = await doc.embedFont(helveticaFont);
        const p1 = doc.addPage([600, 400]);
        const tf = form.createTextField('temp_f');
        tf.addToPage(p1, { x: 10, y: 10, width: 100, height: 20 });
        tf.setFontSize(12);
        tf.updateAppearances(font);
        tf.setText('Student Answer Text');
        tf.updateAppearances(font);
        const bytes = await doc.save();

        const field: PdfExerciseField = {
          id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
          name: 'Final Answer',
          type: 'TEXT',
          pageIndex: 0,
          rect: { x: 50, y: 50, width: 150, height: 25 },
          value: 'Student Answer Text',
          required: false,
          readOnly: false,
        };

        const flattenedBytes = await serializePdf(bytes, { fields: [field], sourcePageIndices: null }, 'FLATTEN');
        const reopened = await PDFDocument.load(flattenedBytes);
        const formFields = reopened.getForm().getFields();

        // Проверяем, что текст стал статическим содержимым страницы через pdfjs-dist
        const pageText = await extractPageText(flattenedBytes, 0);
        const textPreserved = pageText.includes('Student Answer Text');

        const ok = formFields.length === 0 && textPreserved;
        results.push({
          name: '4. FLATTEN — Value Embedded as Static Content',
          passed: ok,
          message: ok
            ? '"Student Answer Text" survived flatten as static page content, 0 interactive fields remain.'
            : `Failed: fields=${formFields.length}, textFound=${textPreserved}, pageText="${pageText.slice(0, 80)}"`,
        });
      } catch (err) {
        results.push({
          name: '4. FLATTEN — Value Embedded as Static Content',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 5: Rotation (90° & 270°) + Non-Zero CropBox Integrity ===
      try {
        const testCases = [
          { angle: 90, label: '90°' },
          { angle: 270, label: '270°' },
        ];

        let allPassed = true;
        const details: string[] = [];

        for (const tc of testCases) {
          const doc = await PDFDocument.create();
          const p1 = doc.addPage([600, 800]);
          p1.setRotation(degrees(tc.angle));
          p1.setCropBox(50, 50, 500, 700);

          const form = doc.getForm();
          const tf = form.createTextField(`rotated_${tc.angle}`);
          tf.addToPage(p1, { x: 70, y: 80, width: 120, height: 30 });
          const bytes = await doc.save();

          const extracted = await extractAcroFieldsRobust(bytes);
          const f = extracted.fields.find((field) => field.name === `rotated_${tc.angle}`);

          const caseOk =
            extracted.fields.length === 1 &&
            f?.pageIndex === 0 &&
            f?.rect.x === 70 &&
            f?.rect.y === 80 &&
            f?.rect.width === 120 &&
            f?.rect.height === 30;

          if (!caseOk) allPassed = false;
          details.push(`${tc.label}: ${caseOk ? 'OK' : `FAIL(fields=${extracted.fields.length}, rect=${JSON.stringify(f?.rect)})`}`);
        }

        results.push({
          name: '5. Rotation (90° & 270°) + CropBox Integrity',
          passed: allPassed,
          message: allPassed
            ? 'Both 90° and 270° rotations with CropBox [50,50,500,700] extracted with intact geometry.'
            : details.join(' | '),
        });
      } catch (err) {
        results.push({
          name: '5. Rotation (90° & 270°) + CropBox Integrity',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 6: The Golden Roundtrip — FULL canonical comparison ===
      try {
        const doc = await PDFDocument.create();
        doc.addPage([600, 400]);
        const initialBytes = await doc.save();

        const fieldA: PdfExerciseField = {
          id: 'aaaaaaaa-1111-2222-3333-444444444444',
          name: 'Question 1',
          type: 'TEXT',
          pageIndex: 0,
          rect: { x: 40, y: 100, width: 150, height: 24 },
          value: 'First Value',
          required: true,
          readOnly: false,
          fontSize: 12,
        };

        const fieldB: PdfExerciseField = {
          id: 'bbbbbbbb-5555-6666-7777-888888888888',
          name: 'Confirm Check',
          type: 'CHECKBOX',
          pageIndex: 0,
          rect: { x: 40, y: 60, width: 20, height: 20 },
          value: true,
          required: false,
          readOnly: true,
        };

        // 1. Сериализуем
        const serializedBytes = await serializePdf(initialBytes, { fields: [fieldA, fieldB], sourcePageIndices: null }, 'FILLABLE');

        // 2. Повторно извлекаем
        const reExtracted = await extractAcroFieldsRobust(serializedBytes);

        const expectedNameA = `sp_${fieldA.id.replace(/-/g, '')}`;
        const expectedNameB = `sp_${fieldB.id.replace(/-/g, '')}`;

        const extA = reExtracted.fields.find((f) => f.name === expectedNameA);
        const extB = reExtracted.fields.find((f) => f.name === expectedNameB);

        // 3. Полное сравнение всех свойств
        const checks: string[] = [];

        if (reExtracted.fields.length !== 2) checks.push(`fieldCount=${reExtracted.fields.length}`);

        // Field A: TEXT
        if (!extA) checks.push('fieldA missing');
        else {
          if (extA.type !== 'TEXT') checks.push(`A.type=${extA.type}`);
          if (extA.pageIndex !== 0) checks.push(`A.pageIndex=${extA.pageIndex}`);
          if (extA.rect.x !== 40) checks.push(`A.rect.x=${extA.rect.x}`);
          if (extA.rect.y !== 100) checks.push(`A.rect.y=${extA.rect.y}`);
          if (extA.rect.width !== 150) checks.push(`A.rect.width=${extA.rect.width}`);
          if (extA.rect.height !== 24) checks.push(`A.rect.height=${extA.rect.height}`);
          if (extA.value !== 'First Value') checks.push(`A.value=${extA.value}`);
          if (extA.required !== true) checks.push(`A.required=${extA.required}`);
          if (extA.readOnly !== false) checks.push(`A.readOnly=${extA.readOnly}`);
          if (extA.fontSize !== 12) checks.push(`A.fontSize=${extA.fontSize}`);
        }

        // Field B: CHECKBOX
        if (!extB) checks.push('fieldB missing');
        else {
          if (extB.type !== 'CHECKBOX') checks.push(`B.type=${extB.type}`);
          if (extB.pageIndex !== 0) checks.push(`B.pageIndex=${extB.pageIndex}`);
          if (extB.rect.x !== 40) checks.push(`B.rect.x=${extB.rect.x}`);
          if (extB.rect.y !== 60) checks.push(`B.rect.y=${extB.rect.y}`);
          if (extB.rect.width !== 20) checks.push(`B.rect.width=${extB.rect.width}`);
          if (extB.rect.height !== 20) checks.push(`B.rect.height=${extB.rect.height}`);
          if (extB.value !== true) checks.push(`B.value=${extB.value}`);
          if (extB.required !== false) checks.push(`B.required=${extB.required}`);
          if (extB.readOnly !== true) checks.push(`B.readOnly=${extB.readOnly}`);
        }

        const ok = checks.length === 0;
        results.push({
          name: '6. Golden Roundtrip — Full Canonical Comparison',
          passed: ok,
          message: ok
            ? `Both fields (TEXT+CHECKBOX) survived: type, pageIndex, rect.{x,y,w,h}, value, required, readOnly, fontSize.`
            : `Roundtrip mismatch: ${checks.join(', ')}`,
        });
      } catch (err) {
        results.push({
          name: '6. Golden Roundtrip — Full Canonical Comparison',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 7: Reducer Geometry Invariants — Min Size + ALL Bounds ===
      try {
        let state: EditorState = {
          ...INITIAL_STATE,
          mode: 'DESIGN',
          pageDimensions: { 0: { width: 500, height: 400 } },
          fields: [
            {
              id: 'test_f',
              name: 'Test',
              type: 'TEXT',
              pageIndex: 0,
              rect: { x: 50, y: 50, width: 100, height: 30 },
              value: '',
              required: false,
              readOnly: false,
            },
          ],
        };

        // 7a. Min size: пытаемся уменьшить до 5x8 — должно стать 20x8 (MIN_FIELD_WIDTH x MIN_FIELD_HEIGHT)
        state = editorReducer(state, {
          type: 'RESIZE_FIELD',
          fieldId: 'test_f',
          rect: { x: -100, y: -50, width: 5, height: 8 },
        });
        const fMin = state.fields[0];
        const minOk = fMin.rect.x === 0 && fMin.rect.y === 0 && fMin.rect.width === 20 && fMin.rect.height === 8;

        // 7b. Right/bottom bounds: пытаемся выйти за правый/нижний край
        state = editorReducer(state, {
          type: 'RESIZE_FIELD',
          fieldId: 'test_f',
          rect: { x: 490, y: 390, width: 100, height: 50 },
        });
        const fBounds = state.fields[0];
        const rightBound = fBounds.rect.x + fBounds.rect.width; // must be <= 500
        const bottomBound = fBounds.rect.y + fBounds.rect.height; // must be <= 400
        const boundsOk = rightBound <= 500 && bottomBound <= 400;

        const ok = minOk && boundsOk;
        results.push({
          name: '7. Reducer Geometry — Min Size & Page Bounds',
          passed: ok,
          message: ok
            ? `Min clamp: (0,0,20x8) OK. Bounds: right=${rightBound}≤500, bottom=${bottomBound}≤400 OK.`
            : `Failed: minOk=${minOk}, boundsOk=${boundsOk}, rect=${JSON.stringify(fBounds.rect)}`,
        });
      } catch (err) {
        results.push({
          name: '7. Reducer Geometry — Min Size & Page Bounds',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 8: Reducer Mode Guards — Full VIEW/FILL/DESIGN Matrix ===
      try {
        const baseField: PdfExerciseField = {
          id: 'protected_f',
          name: 'Guard Test',
          type: 'TEXT',
          pageIndex: 0,
          rect: { x: 50, y: 50, width: 100, height: 30 },
          value: 'Initial',
          required: false,
          readOnly: false,
        };

        const failures: string[] = [];

        // Helper: create fresh state for a given mode
        function stateFor(mode: EditorState['mode']): EditorState {
          return {
            ...INITIAL_STATE,
            mode,
            pageDimensions: { 0: { width: 500, height: 500 } },
            fields: [{ ...baseField }],
          };
        }

        // Helper: create a second field for ADD_FIELD tests
        const secondField: PdfExerciseField = { ...baseField, id: 'second_f', name: 'Second' };

        // ---------------------------------------------------------------
        // VIEW mode: ALL operations blocked (including UPDATE_FIELD_VALUE)
        // ---------------------------------------------------------------
        {
          let s = stateFor('VIEW');

          s = editorReducer(s, { type: 'UPDATE_FIELD_VALUE', fieldId: 'protected_f', value: 'Hacked' });
          if (s.fields[0].value !== 'Initial') failures.push('VIEW: UPDATE_FIELD_VALUE not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'DELETE_FIELD', fieldId: 'protected_f' });
          if (s.fields.length !== 1) failures.push('VIEW: DELETE_FIELD not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'MOVE_FIELD', fieldId: 'protected_f', rect: { x: 0, y: 0, width: 50, height: 20 } });
          if (s.fields[0].rect.x !== 50) failures.push('VIEW: MOVE_FIELD not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'RESIZE_FIELD', fieldId: 'protected_f', rect: { x: 0, y: 0, width: 50, height: 20 } });
          if (s.fields[0].rect.width !== 100) failures.push('VIEW: RESIZE_FIELD not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'ADD_FIELD', field: secondField });
          if (s.fields.length !== 1) failures.push('VIEW: ADD_FIELD not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'RENAME_FIELD', fieldId: 'protected_f', name: 'Hacked Name' });
          if (s.fields[0].name !== 'Guard Test') failures.push('VIEW: RENAME_FIELD not blocked');

          s = editorReducer(stateFor('VIEW'), { type: 'SET_FONT_SIZE', fieldId: 'protected_f', fontSize: 99 });
          if (s.fields[0].fontSize !== undefined) failures.push('VIEW: SET_FONT_SIZE not blocked');
        }

        // ---------------------------------------------------------------
        // FILL mode: UPDATE allowed, all structural operations blocked
        // ---------------------------------------------------------------
        {
          let s = stateFor('FILL');

          s = editorReducer(s, { type: 'UPDATE_FIELD_VALUE', fieldId: 'protected_f', value: 'Modified in FILL' });
          if (s.fields[0].value !== 'Modified in FILL') failures.push('FILL: UPDATE_FIELD_VALUE blocked');

          s = editorReducer(stateFor('FILL'), { type: 'DELETE_FIELD', fieldId: 'protected_f' });
          if (s.fields.length !== 1) failures.push('FILL: DELETE_FIELD not blocked');

          s = editorReducer(stateFor('FILL'), { type: 'MOVE_FIELD', fieldId: 'protected_f', rect: { x: 0, y: 0, width: 50, height: 20 } });
          if (s.fields[0].rect.x !== 50) failures.push('FILL: MOVE_FIELD not blocked');

          s = editorReducer(stateFor('FILL'), { type: 'RESIZE_FIELD', fieldId: 'protected_f', rect: { x: 0, y: 0, width: 50, height: 20 } });
          if (s.fields[0].rect.width !== 100) failures.push('FILL: RESIZE_FIELD not blocked');

          s = editorReducer(stateFor('FILL'), { type: 'ADD_FIELD', field: secondField });
          if (s.fields.length !== 1) failures.push('FILL: ADD_FIELD not blocked');

          s = editorReducer(stateFor('FILL'), { type: 'RENAME_FIELD', fieldId: 'protected_f', name: 'Hacked Name' });
          if (s.fields[0].name !== 'Guard Test') failures.push('FILL: RENAME_FIELD not blocked');

          s = editorReducer(stateFor('FILL'), { type: 'SET_FONT_SIZE', fieldId: 'protected_f', fontSize: 99 });
          if (s.fields[0].fontSize !== undefined) failures.push('FILL: SET_FONT_SIZE not blocked');
        }

        // ---------------------------------------------------------------
        // DESIGN mode: ALL operations allowed
        // ---------------------------------------------------------------
        {
          let s = stateFor('DESIGN');

          s = editorReducer(s, { type: 'UPDATE_FIELD_VALUE', fieldId: 'protected_f', value: 'Modified in DESIGN' });
          if (s.fields[0].value !== 'Modified in DESIGN') failures.push('DESIGN: UPDATE_FIELD_VALUE blocked');

          s = editorReducer(stateFor('DESIGN'), { type: 'DELETE_FIELD', fieldId: 'protected_f' });
          if (s.fields.length !== 0) failures.push('DESIGN: DELETE_FIELD blocked');

          s = editorReducer(stateFor('DESIGN'), { type: 'ADD_FIELD', field: secondField });
          if (s.fields.length !== 2) failures.push('DESIGN: ADD_FIELD blocked');

          const renamed = editorReducer(stateFor('DESIGN'), { type: 'RENAME_FIELD', fieldId: 'protected_f', name: 'Renamed' });
          if (renamed.fields[0].name !== 'Renamed') failures.push('DESIGN: RENAME_FIELD blocked');

          const resized = editorReducer(stateFor('DESIGN'), { type: 'RESIZE_FIELD', fieldId: 'protected_f', rect: { x: 0, y: 0, width: 80, height: 25 } });
          if (resized.fields[0].rect.width !== 80) failures.push('DESIGN: RESIZE_FIELD blocked');

          const moved = editorReducer(stateFor('DESIGN'), { type: 'MOVE_FIELD', fieldId: 'protected_f', rect: { x: 10, y: 10, width: 100, height: 30 } });
          if (moved.fields[0].rect.x !== 10) failures.push('DESIGN: MOVE_FIELD blocked');

          const fontSized = editorReducer(stateFor('DESIGN'), { type: 'SET_FONT_SIZE', fieldId: 'protected_f', fontSize: 18 });
          if (fontSized.fields[0].fontSize !== 18) failures.push('DESIGN: SET_FONT_SIZE blocked');
        }

        const ok = failures.length === 0;
        results.push({
          name: '8. Reducer Mode Guards — Full Matrix',
          passed: ok,
          message: ok
            ? 'VIEW: 7/7 blocked. FILL: UPDATE allowed, 6/6 structural blocked. DESIGN: 7/7 allowed.'
            : `Guard failures: ${failures.join(', ')}`,
        });
      } catch (err) {
        results.push({
          name: '8. Reducer Mode Guards — Full Matrix',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 9: Tab Navigation Natural Order & Wrap-Around ===
      try {
        const testFields: PdfExerciseField[] = [
          { id: 'p2_top', name: '', type: 'TEXT', pageIndex: 1, rect: { x: 10, y: 700, width: 50, height: 20 }, value: '', required: false, readOnly: false },
          { id: 'p1_bottom', name: '', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 100, width: 50, height: 20 }, value: '', required: false, readOnly: false },
          { id: 'p1_top_left', name: '', type: 'TEXT', pageIndex: 0, rect: { x: 10, y: 700, width: 50, height: 20 }, value: '', required: false, readOnly: false },
          { id: 'p1_top_right', name: '', type: 'TEXT', pageIndex: 0, rect: { x: 100, y: 700, width: 50, height: 20 }, value: '', required: false, readOnly: false },
        ];

        const step1 = getNextTabTarget(testFields, 'p1_top_left', false);
        const step2 = getNextTabTarget(testFields, 'p1_top_right', false);
        const step3 = getNextTabTarget(testFields, 'p1_bottom', false);
        const wrapStep = getNextTabTarget(testFields, 'p2_top', false);

        const ok =
          step1 === 'p1_top_right' &&
          step2 === 'p1_bottom' &&
          step3 === 'p2_top' &&
          wrapStep === 'p1_top_left';

        results.push({
          name: '9. Tab Navigation Natural Reading Order & Wrap-Around',
          passed: ok,
          message: ok
            ? 'Order: P0(top-left → top-right → bottom) → P1(top) → wrap to P0 start.'
            : `Tab order mismatch: [${step1}, ${step2}, ${step3}, wrap:${wrapStep}]`,
        });
      } catch (err) {
        results.push({
          name: '9. Tab Navigation Natural Reading Order & Wrap-Around',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // === TEST 10: State Immutability on Export Error ===
      try {
        const doc = await PDFDocument.create();
        doc.addPage([600, 400]);
        const validBytes = await doc.save();

        const badSnapshot: EditorSnapshot = {
          fields: [
            {
              id: 'err_f',
              name: 'Err',
              type: 'TEXT',
              pageIndex: 999,
              rect: { x: 10, y: 10, width: 50, height: 20 },
              value: 'Text',
              required: false,
              readOnly: false,
            },
          ],
          annotations: [],
          sourcePageIndices: null,
        };

        const originalClone = structuredClone(badSnapshot);
        let errorCaught = false;

        try {
          await serializePdf(validBytes, badSnapshot, 'FILLABLE');
        } catch {
          errorCaught = true;
        }

        const unmutated = JSON.stringify(badSnapshot) === JSON.stringify(originalClone);

        const ok = errorCaught && unmutated;
        results.push({
          name: '10. Error Handling & Snapshot Immutability',
          passed: ok,
          message: ok
            ? 'Serialization failed with controlled error, input snapshot remained strictly unmutated.'
            : 'Snapshot was mutated during failed export or error was not caught.',
        });
      } catch (err) {
        results.push({
          name: '10. Error Handling & Snapshot Immutability',
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    } finally {
      setSuiteResults(results);
      setIsRunningSuite(false);
    }
  }, []);

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', fontFamily: 'sans-serif' }}>
      {/* HEADER TOOLBAR */}
      <div style={{
        padding: '12px 16px',
        background: '#1a1a2e',
        color: '#fff',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
      }}>
        <h1 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>PDF Form Engine — DoD v9.2 Verification Runner</h1>
        <div style={{ flex: 1 }} />
        <button
          type="button"
          onClick={runAutomatedDoDSuite}
          disabled={isRunningSuite}
          style={{
            padding: '6px 14px',
            border: '1px solid #2196f3',
            borderRadius: 4,
            background: '#2196f3',
            color: '#fff',
            cursor: isRunningSuite ? 'not-allowed' : 'pointer',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {isRunningSuite ? 'Running 10 DoD Tests...' : '▶ Run Automated DoD Suite (10 Tests)'}
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          style={{
            padding: '6px 12px',
            border: '1px solid #fff',
            borderRadius: 4,
            background: 'transparent',
            color: '#fff',
            cursor: 'pointer',
            fontSize: 12,
          }}
        >
          Load PDF
        </button>
        <button
          type="button"
          onClick={handleLoadTestAcroForm}
          style={{
            padding: '6px 12px',
            border: '1px solid #4caf50',
            borderRadius: 4,
            background: '#4caf50',
            color: '#fff',
            cursor: 'pointer',
            fontSize: 12,
          }}
        >
          Load Test AcroForm (2 pages)
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
      </div>

      {/* ИНТЕРАКТИВНАЯ ТАБЛИЦА РЕЗУЛЬТАТОВ ТЕСТОВ DOD */}
      {suiteResults && (
        <div style={{ padding: '12px 16px', background: '#0f172a', borderBottom: '2px solid #334155', color: '#fff', maxHeight: '40vh', overflowY: 'auto' }}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>DoD v9.2 Automated Verification Results:</span>
            {suiteResults.every((r) => r.passed) ? (
              <span style={{ color: '#4ade80', background: 'rgba(74, 222, 128, 0.15)', padding: '2px 8px', borderRadius: 4 }}>
                ALL PASS ({suiteResults.length}/{suiteResults.length})
              </span>
            ) : (
              <span style={{ color: '#f87171', background: 'rgba(248, 113, 113, 0.15)', padding: '2px 8px', borderRadius: 4 }}>
                FAILED ({suiteResults.filter((r) => r.passed).length}/{suiteResults.length})
              </span>
            )}
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            {suiteResults.map((res, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 12,
                  fontSize: 12,
                  padding: '5px 8px',
                  background: res.passed ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.15)',
                  borderLeft: `4px solid ${res.passed ? '#22c55e' : '#ef4444'}`,
                }}
              >
                <span style={{ fontWeight: 700, color: res.passed ? '#4ade80' : '#f87171', width: 60 }}>
                  {res.passed ? '[PASS]' : '[FAIL]'}
                </span>
                <span style={{ fontWeight: 600, width: 380 }}>{res.name}</span>
                <span style={{ color: '#cbd5e1', flex: 1 }}>{res.message}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {testStatus && (
        <div style={{ padding: '6px 16px', background: '#e8f5e9', fontSize: 12, color: '#2e7d32' }}>
          {testStatus}
        </div>
      )}

      {diagnostics && diagnostics.unsupportedFields.length > 0 && (
        <div style={{ padding: '6px 16px', background: '#fff3e0', fontSize: 12, color: '#e65100' }}>
          {diagnostics.unsupportedFields.length} unsupported field(s) detected:
          <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
            {diagnostics.unsupportedFields.map((u, i) => (
              <li key={i}>
                Page {u.pageIndex + 1}: {u.fieldName ?? 'unnamed'} ({u.type}) — {u.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {isLoading && (
        <div style={{ padding: 24, textAlign: 'center', color: '#666' }}>Loading PDF...</div>
      )}

      {error && (
        <div style={{ padding: 12, background: '#ffebee', color: '#c62828', fontSize: 13 }}>
          Error: {error}
        </div>
      )}

      {!pdf && !isLoading && !error && (
        <div style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#999',
          gap: 16,
        }}>
          <div style={{ fontSize: 48 }}>&#128196;</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#334155' }}>
            DoD v9.2 Automated Verification Runner
          </div>
          <div style={{ fontSize: 13, maxWidth: 520, textAlign: 'center', lineHeight: 1.5 }}>
            Click <strong>«Run Automated DoD Suite (10 Tests)»</strong> above to run comprehensive automated verification
            covering multi-page resolution, multi-widget rejection, annotation preservation, rotation,
            golden roundtrip, reducer invariants, and mode guards.
          </div>
        </div>
      )}

      {pdf && (
        <div style={{ flex: 1, overflow: 'hidden' }}>
          <PdfFormEditor
            key={pdf.fingerprints?.[0] || String(numPages)}
            pdf={pdf}
            initialFields={fields}
            numPages={numPages}
          />
        </div>
      )}
    </div>
  );
}
