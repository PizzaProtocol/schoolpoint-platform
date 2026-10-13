import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  TextField,
  IconButton,
  Tooltip,
  Popover,
  Box,
  Breadcrumbs,
  Link,
  Chip,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Settings as SettingsIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  CallMerge as MergeIcon,
  Undo as UndoIcon,
  Redo as RedoIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import {
  useTaskEditorDocument,
  useTaskEditorSaveState,
  useTaskEditorStore,
  useTaskEditorCanUndo,
  useTaskEditorCanRedo,
} from '../model/editorStore';
import { extractPromptFromCanvas } from '../model/contentAdapter';
import { SaveStatus } from './SaveStatus';
import { useTaskEditorContext } from './TaskEditorContext';
import {
  ACTIVITY_TYPE_LABELS,
  DIFFICULTY_LABELS,
} from '../../content-studio/activities/constants/activityLabels';
import type { Activity } from '../../content-studio/activities/types/Activity';
import { useTopicDetail, useTopicContext } from '../../content-studio/topics/hooks/useTopics';
import { useLesson } from '../../content-studio/lessons/hooks/useLessons';
import { contentTopicRoute } from '../../../app/router/routes';
import { ExportPdfButton } from '../../document-export/components/ExportPdfButton';
import { useDocumentExport } from '../../document-export/hooks/useDocumentExport';
import { usePdfExport } from '../../document-export/hooks/usePdfExport';
import type { ExportAudience } from '../../document-export/types/ExportDocument';

interface TaskEditorHeaderProps {
  topicId: number;
  lessonId: number;
  activity: Activity;
}

type HistoryAction = 'undo' | 'redo';

function getHistoryShortcutLabel(action: HistoryAction): string {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
  if (action === 'undo') {
    return isMac ? 'Отменить (⌘Z)' : 'Отменить (Ctrl+Z)';
  }
  return isMac ? 'Повторить (⌘⇧Z)' : 'Повторить (Ctrl+Shift+Z)';
}

export function TaskEditorHeader({ topicId, lessonId, activity }: TaskEditorHeaderProps): ReactNode {
  const navigate = useNavigate();
  const doc = useTaskEditorDocument();
  const saveState = useTaskEditorSaveState();
  const lastError = useTaskEditorStore((s) => s.lastError);
  const canUndo = useTaskEditorCanUndo();
  const canRedo = useTaskEditorCanRedo();
  const { readOnly, previewMode, setPreviewMode } = useTaskEditorContext();
  const setTitle = useTaskEditorStore((s) => s.setTitle);
  const selectedNodeIds = useTaskEditorStore((s) => s.selectedNodeIds);
  const mergeSelectedTextNodes = useTaskEditorStore((s) => s.mergeSelectedTextNodes);

  const topicContext = useTopicContext();
  const { data: topic } = useTopicDetail(
    topicContext ?? { programId: 0, gradeId: 0, subjectId: 0 },
    topicId,
  );
  const { data: lesson } = useLesson(topicId, lessonId);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(doc.title);
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);

  const handleBack = useCallback(() => {
    navigate(`/content/topics/${topicId}/lessons/${lessonId}?tab=practice`);
  }, [navigate, topicId, lessonId]);

  const handleLessonClick = useCallback(() => {
    navigate(`/content/topics/${topicId}/lessons/${lessonId}?tab=practice`);
  }, [navigate, topicId, lessonId]);

  const handleTitleBlur = useCallback(() => {
    if (titleValue.trim()) {
      setTitle(titleValue.trim());
    }
    setEditingTitle(false);
  }, [titleValue, setTitle]);

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        handleTitleBlur();
      }
      if (e.key === 'Escape') {
        setTitleValue(doc.title);
        setEditingTitle(false);
      }
    },
    [handleTitleBlur, doc.title],
  );

  const handleSettingsSave = useCallback(() => {
    setSettingsAnchor(null);
  }, []);

  const documentExport = useDocumentExport({ kind: 'exercise', audience: 'STUDENT' });
  const pdfExport = usePdfExport();

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- scope parameter added for ExportPdfButton API compatibility
  const handleExportPdf = useCallback(async (audience: ExportAudience, _scope?: string) => {
    const exerciseId = activity?.exerciseId;
    if (!exerciseId) return;
    const doc = await documentExport.fetchExerciseForExport(exerciseId, audience);
    if (doc) {
      await pdfExport.exportPdf(doc, activity?.title || doc.title);
    }
  }, [activity, documentExport, pdfExport]);

  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 0.5, minHeight: 56, px: { xs: 1, md: 1.5 } }}>
        <IconButton aria-label="Назад к уроку" onClick={handleBack} edge="start" size="small">
          <ArrowBackIcon fontSize="small" />
        </IconButton>

        <Box sx={{ minWidth: 0, flex: '1 1 auto', pr: 1 }}>
          <Breadcrumbs separator=">" sx={{ mb: 0.25 }}>
            {topic && (
              <Link
                component="button"
                variant="caption"
                onClick={() => navigate(contentTopicRoute(topicId))}
                sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                {topic.title}
              </Link>
            )}
            <Link
              component="button"
              variant="caption"
              onClick={handleLessonClick}
              sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
            >
              Урок: {lesson?.title ?? '...'}
            </Link>
            <Typography variant="caption" color="text.secondary">
              Упражнение: {activity.title}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Вопросы
            </Typography>
          </Breadcrumbs>

          {editingTitle && !readOnly ? (
            <TextField
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={handleTitleKeyDown}
              size="small"
              autoFocus
              variant="standard"
              sx={{ flex: 1, minWidth: 200 }}
              inputProps={{ style: { fontWeight: 600, fontSize: '1rem' } }}
            />
          ) : (
            <Typography
              noWrap
              variant="subtitle1"
              sx={{
                fontWeight: 600,
                fontSize: '1rem',
                lineHeight: 1.3,
                cursor: readOnly ? 'default' : 'text',
                borderRadius: 1,
                px: 0.5,
                mx: -0.5,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                '&:hover': readOnly ? undefined : { bgcolor: 'action.hover' },
              }}
              onClick={() => {
                if (readOnly) return;
                setTitleValue(doc.title);
                setEditingTitle(true);
              }}
            >
              {doc.title || activity.title}
            </Typography>
          )}
          <Box sx={{ display: 'flex', gap: 0.5, mt: 0.25, alignItems: 'center' }}>
            <Chip
              label={ACTIVITY_TYPE_LABELS[activity.activityType] ?? activity.activityType}
              size="small"
              variant="outlined"
              sx={{ height: 20, fontSize: '0.7rem' }}
            />
            {activity.difficulty != null && (
              <Chip
                label={DIFFICULTY_LABELS[activity.difficulty]}
                size="small"
                variant="outlined"
                sx={{ height: 20, fontSize: '0.7rem' }}
              />
            )}
            {activity.basePoints != null && (
              <Typography variant="caption" color="text.secondary">
                {activity.basePoints} баллов
              </Typography>
            )}
          </Box>
        </Box>

        <SaveStatus state={saveState} lastError={lastError} />

        <Tooltip title={previewMode ? 'Режим редактирования' : 'Предпросмотр'}>
          <IconButton
            size="small"
            onClick={() => setPreviewMode(!previewMode)}
            color={previewMode ? 'primary' : 'default'}
          >
            {previewMode ? <EditIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
          </IconButton>
        </Tooltip>

        <ExportPdfButton
          onExport={handleExportPdf}
          isExporting={pdfExport.isExporting}
          disabled={!activity?.exerciseId}
        />

        {!readOnly && (
          <>
            <Tooltip title={getHistoryShortcutLabel('undo')}>
              <span>
                <IconButton
                  size="small"
                  aria-label="Отменить"
                  onClick={() => useTaskEditorStore.getState().undo()}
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
                  onClick={() => useTaskEditorStore.getState().redo()}
                  disabled={!canRedo}
                >
                  <RedoIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </>
        )}

        <Tooltip title={readOnly ? 'Настройки недоступны в режиме просмотра' : 'Настройки вопроса'}>
          <IconButton size="small" onClick={(e) => setSettingsAnchor(e.currentTarget)} disabled={readOnly}>
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        {selectedNodeIds.length > 1 && (
          <Tooltip title="Объединить выделенные текстовые блоки">
            <IconButton
              size="small"
              onClick={mergeSelectedTextNodes}
              disabled={readOnly}
              color="primary"
            >
              <MergeIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}

        <Popover
          open={Boolean(settingsAnchor)}
          anchorEl={settingsAnchor}
          onClose={handleSettingsSave}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        >
          <Box sx={{ p: 2, width: 320 }}>
            <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
              Настройки вопроса
            </Typography>
            <TextField
              label="Текст задания (редактируется на холсте)"
              value={extractPromptFromCanvas(doc.nodes)}
              fullWidth
              multiline
              rows={2}
              size="small"
              slotProps={{ input: { readOnly: true } }}
              variant="filled"
            />
          </Box>
        </Popover>
      </Toolbar>
    </AppBar>
  );
}
