import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import type { QuestionReferenceBlock } from '../../model/types';
import { useEditorStore } from '../../model/editorStore';
import { usePdfFullscreenStore } from '../../model/pdfFullscreenStore';
import { LessonEditorContext } from '../../components/LessonEditorContext';
import { useLessonAssetUpload } from '../../hooks/useLessonAsset';
import { LessonAudioPicker } from '../audio/LessonAudioPicker';
import {
  AUDIO_FILE_ACCEPT,
  audioValidationMessage,
  validateAudioFileMeta,
} from '../audio/audioValidation';
import {
  consumeAudioPick,
  consumeExistingAudioPick,
  consumePendingAudioFile,
  subscribeAudioSource,
} from '../../../../shared/editor/audioPickRequest';
import { StickyAudioHeader } from '../../../../shared/audio/StickyAudioHeader';

/**
 * Sticky audio header for interactive PDF / interactive image cards
 * (QUESTION_REFERENCE blocks with INTERACTIVE_PDF / INTERACTIVE_IMAGE).
 *
 * Persisted contract: the attached audio reference lives on the block itself
 * (`block.data.audioAssetId` + optional `block.data.audioTitle`), so it rides
 * the regular lesson document autosave and survives reload/preview. The
 * audio asset is a lesson-owned AUDIO asset imported through
 * `LessonAudioPicker` (server-side import) or uploaded via the existing
 * lesson asset upload.
 *
 * Editing is available only inside an editable lesson editor context. Outside
 * the editor (published/preview surfaces) or in a read-only lesson the header
 * is playback-only: no pick/upload/replace/remove affordances.
 *
 * Toolbar integration: listens to the shared audio pick request channel for
 * this block id (same channel as AUDIO blocks / EditorToolbar «Выбрать из
 * упражнения»). Existing selection opens the picker synchronously inside the
 * originating click (user activation preserved); upload either consumes a
 * pending toolbar file or clicks the block's own file input synchronously.
 * The block-level button does the same directly in its onClick handler.
 */
export function InteractiveCardAudioHeader({
  block,
  readOnly = false,
  testId,
}: {
  block: QuestionReferenceBlock;
  readOnly?: boolean;
  testId?: string;
}): ReactNode {
  const lessonCtx = useContext(LessonEditorContext);
  const lessonId = lessonCtx?.lessonId ?? null;
  // Without an editor context we are on a published/preview surface: audio is
  // playback-only. Context readOnly wins inside the editor.
  const canEdit = !readOnly && lessonCtx != null && !lessonCtx.readOnly;

  const [audioAssetId, setAudioAssetId] = useState<string | undefined>(block.data.audioAssetId);
  const [audioTitle, setAudioTitle] = useState<string | undefined>(block.data.audioTitle);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = useLessonAssetUpload(lessonId ?? 0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mountConsumedRef = useRef(false);

  // Adopt external data moves (hydration / server version load) without
  // clobbering a just-committed local value.
  useEffect(() => {
    setAudioAssetId(block.data.audioAssetId);
    setAudioTitle(block.data.audioTitle);
  }, [block.data.audioAssetId, block.data.audioTitle]);

  const commitAudio = useCallback(
    (next: { audioAssetId?: string; audioTitle?: string }): void => {
      setAudioAssetId(next.audioAssetId);
      setAudioTitle(next.audioTitle);
      useEditorStore.getState().updateBlock(block.id, (current) => {
        const data = current as QuestionReferenceBlock['data'];
        const merged = { ...data } as QuestionReferenceBlock['data'];
        if (next.audioAssetId != null) {
          merged.audioAssetId = next.audioAssetId;
        } else {
          delete merged.audioAssetId;
        }
        if (next.audioTitle != null && next.audioTitle.length > 0) {
          merged.audioTitle = next.audioTitle;
        } else {
          delete merged.audioTitle;
        }
        return merged;
      });
      // Keep the open fullscreen viewer in sync with the collapsed card.
      usePdfFullscreenStore.getState().updateAudio({
        audioAssetId: next.audioAssetId ?? null,
        audioTitle: next.audioTitle ?? null,
      });
    },
    [block.id],
  );

  const handlePickedFile = useCallback(
    (file: File | undefined): void => {
      if (!file || !canEdit) return;
      const metaError = validateAudioFileMeta(file);
      if (metaError) {
        setError(audioValidationMessage(metaError));
        return;
      }
      setError(null);
      void upload
        .mutateAsync(file)
        .then((asset) => {
          if (!asset?.assetUuid) {
            setError('Не удалось загрузить аудио: сервер не вернул идентификатор ресурса.');
            return;
          }
          commitAudio({
            audioAssetId: asset.assetUuid,
            audioTitle: file.name.slice(0, 255),
          });
        })
        .catch((err: unknown) => {
          const detail = err instanceof Error && err.message ? err.message : null;
          setError(
            detail != null
              ? `Не удалось загрузить аудио: ${detail}`
              : 'Не удалось загрузить аудио. Проверьте размер и формат или повторите попытку.',
          );
        });
    },
    [canEdit, commitAudio, upload],
  );

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>): void => {
      const file = event.target.files?.[0];
      event.target.value = '';
      handlePickedFile(file);
    },
    [handlePickedFile],
  );

  const handleAttachResult = useCallback(
    (result: { assetStorageKey: string; title: string | null; assetUuid: string }): void => {
      const assetUuid = result.assetUuid || result.assetStorageKey;
      if (!assetUuid) {
        setError('Не удалось привязать аудио: сервер не вернул идентификатор ресурса.');
        return;
      }
      commitAudio({
        audioAssetId: assetUuid,
        audioTitle: result.title ?? undefined,
      });
      setError(null);
      setPickerOpen(false);
    },
    [commitAudio],
  );

  // Toolbar channel: block-scoped existing/upload requests (same shared
  // module as AUDIO blocks). Handlers run synchronously inside the originating
  // click so native file pickers keep user activation.
  useEffect(() => {
    if (!canEdit) return;
    const unsubscribe = subscribeAudioSource((requestedId, source) => {
      if (requestedId !== block.id) return;
      if (source === 'upload') {
        const pendingFile = consumePendingAudioFile();
        if (pendingFile) {
          consumeAudioPick(requestedId);
          handlePickedFile(pendingFile);
        } else if (fileInputRef.current) {
          consumeAudioPick(requestedId);
          fileInputRef.current.click();
        }
      } else if (source === 'existing') {
        consumeExistingAudioPick(requestedId);
        setPickerOpen(true);
      }
    });
    return unsubscribe;
  }, [block.id, canEdit, handlePickedFile]);

  // Pending toolbar handoff requested just before this block mounted.
  useEffect(() => {
    if (!canEdit) return;
    if (mountConsumedRef.current) return;
    mountConsumedRef.current = true;
    if (consumeExistingAudioPick(block.id)) {
      setPickerOpen(true);
      return;
    }
    const pendingFile = consumePendingAudioFile();
    if (pendingFile) {
      consumeAudioPick(block.id);
      handlePickedFile(pendingFile);
    }
  }, [block.id, canEdit, handlePickedFile]);

  return (
    <>
      <StickyAudioHeader
        assetUuid={audioAssetId}
        title={audioTitle}
        readOnly={!canEdit}
        onPick={() => setPickerOpen(true)}
        onReplace={() => setPickerOpen(true)}
        onUpload={canEdit ? () => fileInputRef.current?.click() : undefined}
        onRemove={canEdit ? () => commitAudio({}) : undefined}
        uploading={upload.isPending}
        error={error}
        testId={testId}
      />
      {canEdit && (
        <input
          ref={fileInputRef}
          type="file"
          accept={AUDIO_FILE_ACCEPT}
          hidden
          aria-hidden="true"
          onChange={handleFileChange}
          tabIndex={-1}
        />
      )}
      {canEdit && pickerOpen && lessonId != null && (
        <LessonAudioPicker
          lessonId={lessonId}
          canEdit={canEdit}
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onAttach={handleAttachResult}
        />
      )}
    </>
  );
}
