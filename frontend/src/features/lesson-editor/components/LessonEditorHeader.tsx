import { useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import {

  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Button,
  Tooltip,
  Box,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  CircularProgress,
  Menu,
  MenuItem,
  ListItemIcon,
} from '@mui/material';
import {
  ArrowBack as BackIcon,
  Preview as PreviewIcon,
  Publish as PublishIcon,
  Undo as UnpublishIcon,
  Undo as UndoIcon,
  Redo as RedoIcon,
  Archive as ArchiveIcon,
  Unarchive as RestoreIcon,
  ErrorOutline as ErrorOutlineIcon,
  MoreVert as MoreVertIcon,
  RestartAlt as ResetViewIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { contentTopicLessonsRoute } from '../../../app/router/routes';
import { useAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { useNotifier } from '@/app/providers/NotifierProvider';
import { ApiError } from '@/shared/api/errors/ApiError';
import { useLessonEditorContext } from './LessonEditorContext';
import { SaveStatus } from './SaveStatus';
import { useEditorReadOnly, useCanUndo, useCanRedo, useEditorStore } from '../model/editorStore';
import { requestCanvasViewportReset } from '../model/canvasTool';
import type { SaveState } from '../hooks/useLessonAutosave';
import type { LessonStatus } from '../../content-studio/lessons/types/Lesson';
import { DocumentPreview } from '../../document-export/components/DocumentPreview';
import { ExportPdfButton } from '../../document-export/components/ExportPdfButton';
import { useDocumentExport } from '../../document-export/hooks/useDocumentExport';
import { usePdfExport } from '../../document-export/hooks/usePdfExport';
import type { ExportAudience } from '../../document-export/types/ExportDocument';

export type LifecycleAction = 'publish' | 'unpublish' | 'archive' | 'restore';

interface LessonEditorHeaderProps {
  /** Значение названия с сервера (null для Draft без названия). */
  lessonTitle: string | null;
  topicTitle?: string | null;
  /**
   * Lifecycle-статус урока (серверный `lesson.status` — источник истины).
   * `null` — статус ещё не загружен: урок не считается черновиком, поэтому
   * статус не показывается, а lifecycle-действия не предлагаются.
   */
  status: LessonStatus | null;
  canPublish: boolean;
  lifecycleBusy: boolean;
  saveState: SaveState;
  saveError: string | null;
  /** When the latest successful document save happened (for the status label). */
  lastSavedAt?: Date | null;
  onRetrySave: () => void;
  onFlush: () => Promise<boolean>;
  /** Есть несохранённые локальные изменения в документе. */
  isDirty: boolean;
  /** Текущая версия черновика документа (null, если черновика ещё нет). */
  draftDocumentVersion: number | null;
  /** Версия опубликованного документа (null, если ничего не опубликовано). */
  publishedVersion: number | null;
  onRunAction: (action: LifecycleAction) => Promise<void>;
  /** Inline-редактирование названия (debounced PATCH {title}). */
  titleValue: string;
  onTitleChange: (value: string) => void;
  onTitleCommit: () => void;
  onTitleDiscard: () => void;
  onTitleRetry: () => void;
  titleSaving: boolean;
  titleSaveError: string | null;
  /** Returns the canvas to pan (0, 0) and zoom 1. */
  onResetView?: () => void;
}

/**
 * Compact editor toolbar: one row with back navigation, inline title,
 * secondary topic context, draft status, autosave, preview, publish and an
 * overflow menu for the remaining lifecycle actions.
 */
export function LessonEditorHeader({
  lessonTitle,
  topicTitle,
  status,
  canPublish,
  lifecycleBusy,
  saveState,
  saveError,
  lastSavedAt,
  onRetrySave,
  onFlush,
  onRunAction,
  isDirty,
  draftDocumentVersion,
  publishedVersion,
  titleValue,
  onTitleChange,
  onTitleCommit,
  onTitleDiscard,
  onTitleRetry,
  titleSaving,
  titleSaveError,
  onResetView,
}: LessonEditorHeaderProps): ReactNode {
  const navigate = useNavigate();
  const { topicId, lessonId, readOnly: contextReadOnly } = useLessonEditorContext();
  const storeReadOnly = useEditorReadOnly();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const academic = useAcademicContext();
  const { notify, notifyError } = useNotifier();

  // Контекст — приоритетный источник read-only (он вычисляется синхронно из
  // `lesson.status`); флаг стора подтверждает его следующим рендером.
  const readOnly = contextReadOnly || storeReadOnly;
  const archived = status === 'ARCHIVED';
  const published = status === 'PUBLISHED';
  /** Опубликован и черновик совпадает с опубликованной версией — публиковать нечего. */
  const noChangesToPublish =
    published &&
    !isDirty &&
    publishedVersion != null &&
    draftDocumentVersion === publishedVersion;
  // Архивный урок не редактируется в любом случае — даже если read-only ещё
  // не доехал до поддерева (read-only включается одним рендером позже).
  const contentReadOnly = readOnly || archived;
  // Пока статус неизвестен, lifecycle-действия не предлагаются: урок не
  // подтверждён как черновик.
  const statusKnown = status != null;
  // Меню остаётся доступным для архивного урока — иначе «Восстановить» было
  // бы недостижимо (read-only скрывал бы и его).
  const showLifecycleMenu = statusKnown && (!readOnly || archived);

  const [confirmAction, setConfirmAction] = useState<'publish' | 'unpublish' | 'archive' | 'restore' | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewAudience, setPreviewAudience] = useState<ExportAudience>('TEACHER');
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const documentExport = useDocumentExport({ kind: 'lesson', audience: previewAudience });
  const pdfExport = usePdfExport();

  const contextTrail = [
    academic.gradeName,
    academic.subjectName,
    topicTitle,
  ].filter((name): name is string => Boolean(name)).join(' · ');

  const goBack = (): void => {
    void onFlush();
    navigate(contentTopicLessonsRoute(topicId));
  };

  const runAction = async (action: LifecycleAction): Promise<void> => {
    setMenuAnchor(null);
    setConfirmAction(action);
  };

  const runConfirm = async (): Promise<void> => {
    if (confirmAction === null) return;
    const action = confirmAction;
    setConfirmAction(null);
    try {
      if (action === 'publish') {
        const saved = await onFlush();
        if (!saved) {
          notifyError('Не удалось сохранить изменения перед публикацией');
          return;
        }
      }
      await onRunAction(action);
    } catch (error) {
      const apiError = ApiError.fromUnknown(error);
      if (
        action === 'publish' &&
        apiError.status === 400 &&
        /No changes to publish/i.test(apiError.message)
      ) {
        notify('Нет изменений для публикации', 'info');
      } else {
        notifyError(apiError.message || 'Не удалось выполнить действие');
      }
    }
  };

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- scope parameter added for ExportPdfButton API compatibility
  const handleExportPdf = useCallback(async (audience: ExportAudience, _scope?: string) => {
    const doc = await documentExport.fetchLessonForExport(lessonId, audience, topicId);
    if (doc) {
      await pdfExport.exportPdf(doc, titleValue || 'Без названия');
    }
  }, [documentExport, pdfExport, lessonId, topicId, titleValue]);

  const handleResetView = useCallback((): void => {
    if (onResetView) onResetView();
    else requestCanvasViewportReset();
  }, [onResetView]);

  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 0.5, minHeight: 56, px: { xs: 1, md: 1.5 } }}>
        <IconButton aria-label="Назад к уроку" onClick={goBack} edge="start" size="small">
          <BackIcon fontSize="small" />
        </IconButton>

        <Box sx={{ minWidth: 0, flex: '1 1 auto', pr: 1 }}>
          <EditableTitle
            value={titleValue}
            serverTitle={lessonTitle}
            readOnly={contentReadOnly}
            onChange={onTitleChange}
            onCommit={onTitleCommit}
            onDiscard={onTitleDiscard}
            onRetry={onTitleRetry}
            saving={titleSaving}
            error={titleSaveError}
          />
          {contextTrail.length > 0 && (
            <Tooltip title={contextTrail} disableInteractive>
              <Typography
                variant="caption"
                color="text.secondary"
                noWrap
                sx={{ display: 'block', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {contextTrail}
              </Typography>
            </Tooltip>
          )}
        </Box>

        <StatusChip status={status} />

        <SaveStatus state={saveState} lastError={saveError} lastSavedAt={lastSavedAt} onRetry={onRetrySave} />

        <Tooltip title="Предпросмотр (Ctrl+P)">
          <Button
            startIcon={<PreviewIcon />}
            onClick={() => {
void documentExport.fetchLessonFromApi(lessonId, undefined, topicId);
              setPreviewOpen(true);
            }}
            size="small"
            sx={{ flexShrink: 0 }}
          >
            Предпросмотр
          </Button>
        </Tooltip>

        <ExportPdfButton
          onExport={handleExportPdf}
          isExporting={pdfExport.isExporting}
        />

        <Tooltip title="Сбросить вид">
          <Button
            startIcon={<ResetViewIcon />}
            onClick={handleResetView}
            size="small"
            sx={{ flexShrink: 0 }}
            data-testid="lesson-reset-view"
          >
            Сбросить вид
          </Button>
        </Tooltip>

        {!contentReadOnly && (
          <>
            <Tooltip title={getHistoryShortcutLabel('undo')}>
              <span>
                <IconButton
                  size="small"
                  aria-label="Отменить"
                  onClick={() => useEditorStore.getState().undo()}
                  disabled={!canUndo}
                >
                  <UndoIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={getHistoryShortcutLabel('redo')}>
              <span>
                <IconButton
                  size="small"
                  aria-label="Повторить"
                  onClick={() => useEditorStore.getState().redo()}
                  disabled={!canRedo}
                >
                  <RedoIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}

        {/* Публикация недоступна для архивного урока и для урока с ещё не
            подтверждённым серверным статусом. */}
        {statusKnown && !archived && (
          <Tooltip title={noChangesToPublish ? 'Нет изменений для публикации' : 'Опубликовать урок'}>
            <span>
              <Button
                variant="contained"
                size="small"
                startIcon={<PublishIcon />}
                onClick={() => setConfirmAction('publish')}
                disabled={lifecycleBusy || !canPublish || saveState === 'conflict' || noChangesToPublish}
                sx={{ flexShrink: 0 }}
              >
                Опубликовать
              </Button>
            </span>
          </Tooltip>
        )}

        {showLifecycleMenu && (
          <IconButton
            size="small"
            aria-label="Дополнительные действия"
            onClick={(e) => setMenuAnchor(e.currentTarget)}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
        )}

        <Menu anchorEl={menuAnchor} open={menuAnchor != null} onClose={() => setMenuAnchor(null)}>
          {published && (
            <MenuItem onClick={() => void runAction('unpublish')} disabled={lifecycleBusy}>
              <ListItemIcon><UnpublishIcon fontSize="small" /></ListItemIcon>
              Снять с публикации
            </MenuItem>
          )}
          {!archived ? (
            statusKnown && (
              <MenuItem onClick={() => void runAction('archive')} disabled={lifecycleBusy}>
                <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
                В архив
              </MenuItem>
            )
          ) : (
            <MenuItem onClick={() => void runAction('restore')} disabled={lifecycleBusy}>
              <ListItemIcon><RestoreIcon fontSize="small" /></ListItemIcon>
              Восстановить
            </MenuItem>
          )}
        </Menu>
      </Toolbar>

      <ConfirmDialog action={confirmAction} onClose={() => setConfirmAction(null)} onConfirm={() => void runConfirm()} busy={lifecycleBusy} />

      <DocumentPreview
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        document={documentExport.document}
        audience={previewAudience}
        onAudienceChange={(a) => {
          setPreviewAudience(a);
          void documentExport.fetchLessonFromApi(lessonId, a, topicId);
        }}
        onExportPdf={
          documentExport.document
            ? () => pdfExport.exportPdf(documentExport.document!, titleValue || 'Без названия')
            : undefined
        }
        isExporting={pdfExport.isExporting}
      />
    </AppBar>
  );
}

/**
 * Бейдж lifecycle-статуса урока.
 * <p>
 * Источник — серверный `lesson.status`. Пока статус не загружен (`null`),
 * бейдж не показывается: отсутствие данных не подтверждает состояние
 * «Черновик».
 */
function StatusChip({ status }: { status: LessonStatus | null }): ReactNode {
  if (status == null) return null;
  const { label, color } =
    status === 'ARCHIVED'
      ? { label: 'В архиве', color: 'default' as const }
      : status === 'PUBLISHED'
        ? { label: 'Опубликован', color: 'success' as const }
        : { label: 'Черновик', color: 'default' as const };
  return <Chip size="small" label={label} color={color} variant={status === 'PUBLISHED' ? 'filled' : 'outlined'} sx={{ flexShrink: 0 }} />;
}

interface EditableTitleProps {
  value: string;
  serverTitle: string | null;
  readOnly: boolean;
  onChange: (value: string) => void;
  onCommit: () => void;
  onDiscard: () => void;
  onRetry: () => void;
  saving: boolean;
  error: string | null;
}

export const UNTITLED_TITLE_PLACEHOLDER = 'Без названия';

/**
 * Inline-редактируемое название урока в шапке редактора: клик по заголовку
 * открывает поле, Enter/blur сохраняют (debounced PATCH {title}), Esc отменяет.
 * Название Draft'а может отсутствовать — показывается placeholder.
 */
function EditableTitle({
  value,
  serverTitle,
  readOnly,
  onChange,
  onCommit,
  onDiscard,
  onRetry,
  saving,
  error,
}: EditableTitleProps): ReactNode {
  const [editing, setEditing] = useState(false);
  const display = value.trim() || serverTitle?.trim() || UNTITLED_TITLE_PLACEHOLDER;

  if (readOnly) {
    return (
      <Typography noWrap sx={{ fontWeight: 600, fontSize: '1.125rem', lineHeight: 1.3, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {display}
      </Typography>
    );
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, width: '100%', minWidth: 0 }}>
      {editing ? (
        <TextField
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommit();
            if (e.key === 'Escape') onDiscard();
          }}
          autoFocus
          size="small"
          sx={{ flex: 1, minWidth: 0 }}
          InputProps={{ disableUnderline: true }}
          placeholder={UNTITLED_TITLE_PLACEHOLDER}
          aria-label="Название урока"
        />
      ) : (
        <Typography
          noWrap
          sx={{
            fontWeight: 600,
            fontSize: '1.125rem',
            lineHeight: 1.3,
            cursor: 'text',
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            userSelect: 'none',
          }}
          onClick={() => setEditing(true)}
          aria-label="Название урока (клик для редактирования)"
        >
          {display}
        </Typography>
      )}
      {saving && <CircularProgress size={16} color="primary" />}
      {error && <IconButton size="small" onClick={onRetry} aria-label="Повторить сохранение"><ErrorOutlineIcon fontSize="small" /></IconButton>}
    </Box>
  );
}

function getHistoryShortcutLabel(action: 'undo' | 'redo'): string {
  const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().includes('MAC');
  const modifier = isMac ? '⌘' : 'Ctrl';
  return `${modifier}+${action === 'undo' ? 'Z' : isMac ? 'Shift+Z' : 'Y'}`;
}

interface ConfirmDialogProps {
  action: 'publish' | 'unpublish' | 'archive' | 'restore' | null;
  onClose: () => void;
  onConfirm: () => void;
  busy: boolean;
}

function ConfirmDialog({ action, onClose, onConfirm, busy }: ConfirmDialogProps): ReactNode {
  if (action === null) return null;
  const labels: Record<Exclude<ConfirmDialogProps['action'], null>, { title: string; text: string }> = {
    publish: { title: 'Опубликовать урок?', text: 'Урок станет доступен ученикам. Продолжить?' },
    unpublish: { title: 'Снять с публикации?', text: 'Урок станет недоступен ученикам. Продолжить?' },
    archive: { title: 'Переместить в архив?', text: 'Урок будет скрыт из основного списка. Продолжить?' },
    restore: { title: 'Восстановить из архива?', text: 'Урок вернётся в черновики. Продолжить?' },
  };
  const { title, text } = labels[action];
  return (
    <Dialog open onClose={onClose} maxWidth="xs" aria-labelledby="confirm-dialog-title">
      <DialogTitle id="confirm-dialog-title">{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text}</DialogContentText>
      </DialogContent>
      <DialogActions sx={{ px: 2, pb: 1 }}>
        <Button onClick={onClose} disabled={busy}>Отмена</Button>
        <Button variant="contained" color="primary" onClick={onConfirm} disabled={busy} autoFocus>
          {action === 'publish' ? 'Опубликовать' : action === 'unpublish' ? 'Снять' : action === 'archive' ? 'В архив' : 'Восстановить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
