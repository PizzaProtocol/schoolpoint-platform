import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Box, CircularProgress, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { usePdfDocument } from '../../../pdf-form/hooks/usePdfDocument';
import { PdfEditorCore } from '../../../pdf-form/components/PdfEditorCore';
import type { PdfEditorRuntimeSlice } from '../../../pdf-form/components/PdfEditorCore';
import type { PdfAnnotation } from '../../../pdf-form/model/annotationTypes';
import type { PdfExerciseField } from '../../../pdf-form/model/types';
import { fetchTextLayer } from '../../../pdf-form/api/textLayerClient';
import type { TextLayerResponse } from '../../../pdf-form/api/textLayerClient';
import { canFetchTextLayer } from '../../../pdf-form/api/textLayerPermissions';
import { useOptionalAuthState } from '../../../../app/providers/AuthProvider';
import { downloadAssetBufferShared, useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { useEditorStore } from '../../model/editorStore';
import { usePdfPanelStore } from '../../model/pdfPanelStore';
import { useLessonEditorContext } from '../../components/LessonEditorContext';
import { useStablePortalBox } from './pdfPortalTransplant';
import { commitPdfBlockMergedPages } from './pdfBlockCommands';
import type { PdfBlock } from '../../model/types';
import {
  arePersistedSlicesEqual,
  clonePdfAnnotations,
  exerciseFieldToLessonField,
  isPersistedSliceEqual,
  lessonFieldToExerciseField,
  type LessonPdfPersistedSlice,
} from './lessonPdfAdapter';

/**
 * Lesson PDF boundary — thin Lesson-specific shell over the shared PDF editor
 * runtime (`PdfEditorCore` → `PdfViewer` → `PdfPage` → shared layers).
 *
 * The boundary owns ONLY Lesson concerns:
 * - asset download through the existing lesson-asset endpoint;
 * - `PDFDocumentProxy` lifecycle through the existing `usePdfDocument`;
 * - seeding the shared runtime from `PdfBlockData` (Lesson → Exercise field
 *   mapping, single direction; grading/correctAnswers/detector metadata never
 *   cross into the lesson document);
 * - projecting the persisted slice (`fields`/`annotations`/`sourcePageIndices`)
 *   back through `updateBlockData` with pointwise equality (no revision bump
 *   on identical commits);
 * - the Lesson authoring surface (`enableLessonActions`: detect, add/delete
 *   pages, export/preview, field properties) — the SAME shared sections as
 *   Exercise, with TRUE_FALSE excluded by the lesson content model;
 * - the text layer for search/selection (fetched once per asset through the
 *   shared detector-service client, same pattern as the Interactive PDF card);
 * - the "Add pages" asset swap (merged bytes uploaded as a new lesson asset;
 *   `assetId`/`pageCount`/`sourcePageIndices` committed together).
 *
 * Everything PDF-specific (rendering, pages, navigation, zoom, coordinates,
 * annotations, fields, selection, drawing, TEXT_BOX logic, fill inputs,
 * history) is implemented by the reused `pdf-form` runtime. This file contains
 * no PDF engine, no coordinate math, and no drawing logic.
 *
 * Canvas concerns (position/size/drag/resize/selection, `nodrag` zones)
 * stay in `PdfNode`/`PdfBlockEditor`; the viewer container below carries
 * `nodrag nopan` so PDF gestures never start a node drag. The node itself is
 * still draggable from the surrounding chrome (padding, title, controls).
 * PDF zoom and Canvas zoom are independent; resize changes the container
 * (width-driven re-raster in `PdfPage`), never canonical coordinates.
 *
 * Lesson ↔ Exercise data mapping lives in `./lessonPdfAdapter` (pure).
 */

export function LessonPdfHost({ block, readOnly }: { block: PdfBlock; readOnly?: boolean }): ReactNode {
  // Replace isolation: a new asset always mounts a fresh runtime (fresh
  // download, fresh reducer seed), so PDF A can never render inside PDF B's
  // state. Navigation, zoom, tool switches and resizes keep the key stable →
  // no remount, no reload.
  const assetId = block.data.assetId;
  return <LessonPdfHostInner key={`${block.id}:${assetId}`} block={block} readOnly={readOnly} />;
}

function LessonPdfHostInner({ block, readOnly }: { block: PdfBlock; readOnly?: boolean }): ReactNode {
  const blockId = block.id;
  const assetId = block.data.assetId;
  const { lessonId } = useLessonEditorContext();
  const { pdf, isLoading, error: loadError, numPages, loadDocument, resetDocument } = usePdfDocument();
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const authState = useOptionalAuthState();

  // Text layer for search + text-selection actions (same react-query pattern
  // as the Interactive PDF card). Served from the shared content-addressed
  // asset cache, so the bytes are already in memory after the initial
  // download — one extra query, no second network fetch.
  // `/api/detect-text` requires EXERCISE_EDIT: skip the call entirely in
  // read-only sessions and for users without edit permission (avoids 403s);
  // the PDF still renders, fills and persists without the text layer.
  const canFetchTextLayerNow = canFetchTextLayer({
    readOnly: readOnly === true,
    auth: authState,
  });
  const { data: textLayer } = useQuery<TextLayerResponse | null>({
    queryKey: ['lesson-pdf-text-layer', assetId],
    queryFn: async ({ signal }) => {
      if (!canFetchTextLayerNow) return null;
      const buffer = await downloadAssetBufferShared(assetId);
      return fetchTextLayer(new Uint8Array(buffer), `${assetId}.pdf`, { signal });
    },
    enabled: canFetchTextLayerNow,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // Seed for the shared runtime (Lesson → Exercise mapping). The runtime
  // clones the seed at mount; `externalFields`/`externalAnnotations` below
  // adopt purely external store moves (e.g. conflict resolution) without
  // clobbering local edits (semantic equality, never reference churn).
  const seedFields = useMemo(
    () => block.data.fields.map(lessonFieldToExerciseField),
    // `block.data` identity changes on every store update; the field array is
    // the only seed input here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [block.data.fields],
  );
  const seedAnnotations = useMemo(
    () => clonePdfAnnotations(block.data.annotations),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [block.data.annotations],
  );

  // Persistence: project the runtime slice (fields/annotations/page structure)
  // through the single lesson path (`updateBlockData`). Runtime state (mode,
  // current page, zoom, tool, selection, undo/redo, fill values, dimensions)
  // never enters the document. Pointwise equality keeps identical commits
  // from bumping the revision. Fill values live exclusively in the shared
  // runtime's ephemeral fill mode and never reach the document.
  const lastCommittedRef = useRef<LessonPdfPersistedSlice | null>(null);
  const handleRuntimeSliceChange = useCallback((slice: PdfEditorRuntimeSlice) => {
    const storeBlock = useEditorStore.getState().document.blocks.find((b) => b.id === blockId);
    if (storeBlock?.type !== 'PDF') return;
    const storeData = storeBlock.data;
    const storeSlice: LessonPdfPersistedSlice = {
      fields: storeData.fields,
      annotations: storeData.annotations,
      sourcePageIndices: storeData.sourcePageIndices ?? null,
    };
    const nextSlice: LessonPdfPersistedSlice = {
      fields: slice.fields.map(exerciseFieldToLessonField),
      annotations: clonePdfAnnotations(slice.annotations),
      sourcePageIndices: slice.sourcePageIndices != null ? [...slice.sourcePageIndices] : null,
    };
    const last = lastCommittedRef.current;
    if (last == null) {
      lastCommittedRef.current = storeSlice;
      if (arePersistedSlicesEqual(nextSlice, storeSlice)) return;
    } else if (arePersistedSlicesEqual(nextSlice, last)) {
      // No local change — a purely external move is adopted into the shared
      // runtime through `externalFields`/`externalAnnotations`, so only the
      // commit marker advances here.
      if (!arePersistedSlicesEqual(storeSlice, last)) {
        lastCommittedRef.current = storeSlice;
      }
      return;
    }
    if (isPersistedSliceEqual(storeData, nextSlice)) {
      lastCommittedRef.current = nextSlice;
      return;
    }
    useEditorStore.getState().updateBlockData(blockId, {
      ...storeData,
      fields: nextSlice.fields,
      annotations: nextSlice.annotations,
      // The backend schema declares `sourcePageIndices` as array-only (never
      // null): omit the key when the lesson holds no subset, exactly like a
      // fresh block. (A null→array transition happens on the first page
      // delete; array→null is unreachable from the lesson UI — add-pages
      // keeps null as null — so omitting can never strand a stale subset.)
      ...(nextSlice.sourcePageIndices != null
        ? { sourcePageIndices: [...nextSlice.sourcePageIndices] }
        : {}),
    });
    lastCommittedRef.current = nextSlice;
  }, [blockId]);

  // Asset lifecycle: download once per asset through the shared
  // content-addressed cache, feed a private buffer copy to `usePdfDocument`,
  // destroy on unmount/replace. Depends only on `assetId`: navigation, zoom,
  // tool switches and resizes never re-run it (the inner component is keyed
  // by block+asset for the replace case, so the identity here is also the
  // mount identity).
  useEffect(() => {
    let cancelled = false;
    setDownloadError(null);
    downloadAssetBufferShared(assetId)
      .then((buffer) => {
        if (!cancelled) void loadDocument(buffer);
      })
      .catch(() => {
        if (!cancelled) setDownloadError('download failed');
      });
    return () => {
      cancelled = true;
      resetDocument();
    };
    // Re-run only when the referenced asset changes (replace flow).
    // `loadDocument`/`resetDocument` are stable callbacks by construction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetId]);

  // "Add pages" merge (shared core merges client-side, then calls back):
  // upload the merged bytes as a NEW lesson asset (same Replace mechanics as
  // the block header menu) and commit `assetId`/`pageCount`/
  // `sourcePageIndices` together — the validator cross-checks indices against
  // pageCount, so a split commit could 400 the autosave. The assetId commit
  // changes the outer key → this host remounts, re-downloads the new asset
  // and reseeds the runtime from the committed block data; the core's
  // follow-up ADD_PAGES dispatch lands on the unmounted pre-remount core and
  // is a harmless no-op. Errors propagate to the core, which surfaces them
  // in the toolbar alert.
  const upload = useLessonAssetUpload(lessonId);
  const handlePdfBytesChange = useCallback(
    async (buffer: ArrayBuffer, mergedPageCount: number) => {
      const file = new File([buffer], 'merged.pdf', { type: 'application/pdf' });
      const asset = await upload.mutateAsync(file);
      const store = useEditorStore.getState();
      const current = store.document.blocks.find((b) => b.id === blockId);
      if (current?.type !== 'PDF') return;
      const prevIndices = current.data.sourcePageIndices ?? null;
      // Pre-merge source page count: this callback runs BEFORE the core
      // dispatches ADD_PAGES and before the remount, so `pdf` is still the
      // pre-merge proxy.
      const previousSourcePageCount = pdf?.numPages ?? 0;
      const addedPageCount = Math.max(mergedPageCount - previousSourcePageCount, 0);
      const nextIndices =
        prevIndices != null
          ? [
              ...prevIndices,
              ...Array.from({ length: addedPageCount }, (_, i) => previousSourcePageCount + i),
            ]
          : null;
      commitPdfBlockMergedPages(blockId, asset.assetUuid, mergedPageCount, nextIndices);
    },
    [blockId, pdf, upload],
  );

  // External-move gate: `externalFields`/`externalAnnotations` exist so the
  // shared runtime adopts store moves that did NOT originate from its own
  // commits (explicit server-version load, hydration replace). Passing
  // the seed unconditionally races our own commit echo: right after a local
  // ADD the store still holds the pre-commit snapshot, the adoption effect
  // mistakes it for external truth and wipes the just-authored runtime
  // state — which re-commits, re-wipes, … (update-depth crash). The commit
  // handler keeps `lastCommittedRef` in sync with every write it makes, so a
  // store slice equal to it means "no external move". The override is
  // computed in an effect (never a render-phase ref read): set once per
  // external move with a stable identity, cleared once the commit handler
  // absorbs it — convergence in at most two passes, no churn.
  const [externalOverride, setExternalOverride] = useState<{
    fields: PdfExerciseField[];
    annotations: PdfAnnotation[];
  } | null>(null);
  useEffect(() => {
    const committed = lastCommittedRef.current;
    if (committed == null) return;
    const storeSlice: LessonPdfPersistedSlice = {
      fields: block.data.fields,
      annotations: block.data.annotations,
      sourcePageIndices: block.data.sourcePageIndices ?? null,
    };
    if (!arePersistedSlicesEqual(storeSlice, committed)) {
      if (externalOverride == null) {
        setExternalOverride({ fields: seedFields, annotations: seedAnnotations });
      }
    } else if (externalOverride != null) {
      setExternalOverride(null);
    }
  }, [block.data.fields, block.data.annotations, block.data.sourcePageIndices, externalOverride, seedFields, seedAnnotations]);

  // Expanded-panel presentation: this host stays mounted exactly once (inside
  // its canvas node — usePdfDocument, the runtime reducer, current page, zoom,
  // annotations and fields all live here). The viewer below is rendered
  // through a portal whose container is a STABLE div owned by
  // `useStablePortalBox` (see its contract): the reconciler therefore always
  // reuses the same HostPortal fiber, and dock switches only transplant that
  // div between two anchors —
  //   docked (expanded, not collapsed) → PdfPanelDock target, falling back
  //     to the inline anchor while the dock target is not yet bound;
  //   collapsed or closed → inline anchor (collapsed keeps the anchor
  //     hidden, so the runtime parks invisibly and the node stays compact).
  // A portal whose CONTAINER OBJECT changes (inline div ↔ panel div) does NOT
  // preserve children: ReactChildFiber.updatePortal takes the Insert branch
  // whenever containerInfo differs, replacing the whole subtree (full
  // PdfEditorCore remount). That is why the container here never changes and
  // only its DOM parent moves.
  const isDocked = usePdfPanelStore((state) => state.expandedBlockId === blockId && !state.isCollapsed);
  const panelTarget = usePdfPanelStore((state) => state.panelEl);
  // Toolbar visibility (dock-header toggle): view chrome only. The flag
  // reaches `PdfEditorCore` as a prop and hides just the toolbar subtree —
  // the portal, the runtime and this host are untouched, so page/zoom/tool
  // state survives hiding.
  const toolbarHidden = usePdfPanelStore((state) => state.isToolbarHidden);
  const [inlineEl, setInlineEl] = useState<HTMLDivElement | null>(null);
  const transplantTarget = isDocked ? (panelTarget ?? inlineEl) : inlineEl;
  const portalBox = useStablePortalBox(transplantTarget);

  if (downloadError != null || loadError != null) {
    return (
      <Typography variant="body2" color="error">
        Не удалось загрузить PDF
      </Typography>
    );
  }
  if (isLoading || pdf == null) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1 }}>
        <CircularProgress size={20} />
        <Typography variant="body2" color="text.secondary">
          Загрузка PDF…
        </Typography>
      </Box>
    );
  }

  // Presentation-only sizing (TOP-clip fix): in the docked panel this
  // wrapper is the direct flex item of `pdf-panel-target` (the transplant
  // box is `display: contents`, hence layout-transparent). Without its own
  // constraint it defaults to `flex: 0 1 auto` with an automatic minimum of
  // the content height — the viewer then grows to the full document height,
  // every `height: 100%` below resolves against an auto-height parent, the
  // internal scrollers never engage, and the target's `overflow: hidden`
  // clips the document at the panel boundary (most visible in TOP, where
  // the panel is only 40% tall). `flex: 1 + minHeight: 0` pins the wrapper
  // to exactly the target height, so the `height: 100%` chain below resolves
  // against a definite height and scrolling happens inside the viewer. In
  // the inline canvas node the wrapper sits in a block parent, where these
  // flex-item properties are inert and rendering stays content-driven.
  // Runtime lifecycle untouched: same portal, same container, same tree.
  const viewer = (
    <Box
      className="nodrag nopan"
      data-testid="lesson-pdf-viewer"
      sx={{
        cursor: 'auto',
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minWidth: 0,
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {/* Local Suspense: react-pdf <Page> suspends (suspense=true default) on
          a per-document WeakMap cache miss. Without this boundary the suspend
          reaches the workspace Suspense in WorkspaceLayout and unmounts the
          whole editor subtree; the remount then creates a new PDFDocumentProxy
          (cache miss again) — an infinite remount loop. Here only the editor
          surface swaps for the fallback while the proxy owner above stays
          mounted, so the cache populates and the loop cannot recur. */}
      <Suspense
        fallback={
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1 }}>
            <CircularProgress size={20} />
            <Typography variant="body2" color="text.secondary">
              Загрузка PDF…
            </Typography>
          </Box>
        }
      >
        <PdfEditorCore
        pdf={pdf}
        toolbarHidden={toolbarHidden}
        initialFields={seedFields}
        initialAnnotations={seedAnnotations}
        numPages={numPages}
        initialSourcePageIndices={block.data.sourcePageIndices ?? null}
        initialPageIndex={block.data.initialPageIndex}
        initialMode="DESIGN"
        readOnly={readOnly}
        fillPersistence="ephemeral"
        enableLessonActions={!readOnly}
        textLayer={canFetchTextLayerNow ? (textLayer ?? null) : null}
        onPdfBytesChange={handlePdfBytesChange}
        onRuntimeSliceChange={handleRuntimeSliceChange}
        externalFields={externalOverride?.fields}
        externalAnnotations={externalOverride?.annotations}
        />
      </Suspense>
    </Box>
  );
  // The portal container below is referentially stable for the whole life of
  // this host instance (see useStablePortalBox): the HostPortal fiber is
  // therefore reused on every update and PdfEditorCore mounts exactly once
  // (except the intentional fresh runtime on asset replace via the outer
  // key). While no anchor is bound yet the box stays detached — content
  // mounts into it invisibly and appears on the first transplant, pre-paint.
  //
  // The inline anchor is PERMANENTLY hidden: a closed block renders as a
  // compact strip (placeholder + controls) matching the layout math (48px
  // pre-measure fallback), so a never-expanded PDF can never overlap its
  // neighbours. The viewer parks invisibly here whenever it is not in the
  // dock — closed AND collapsed alike (the same proven parked mode) — and
  // keeps its full runtime (page/zoom/drafts/history) across close/open
  // cycles without remount or re-download.
  return (
    <>
      <Box
        ref={setInlineEl}
        data-testid="lesson-pdf-inline-target"
        sx={{ display: 'none' }}
      />
      {createPortal(viewer, portalBox)}
    </>
  );
}
