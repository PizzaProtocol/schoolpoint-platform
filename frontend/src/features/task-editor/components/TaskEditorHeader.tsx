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
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Settings as SettingsIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  CallMerge as MergeIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import {
  useTaskEditorDocument,
  useTaskEditorSaveState,
  useTaskEditorStore,
} from '../model/editorStore';
import { SaveStatus } from './SaveStatus';
import { useTaskEditorContext } from './TaskEditorContext';

interface TaskEditorHeaderProps {
  topicId: number;
  lessonId: number;
  activityTitle: string;
}

export function TaskEditorHeader({ topicId, lessonId, activityTitle }: TaskEditorHeaderProps): ReactNode {
  const navigate = useNavigate();
  const doc = useTaskEditorDocument();
  const saveState = useTaskEditorSaveState();
  const lastError = useTaskEditorStore((s) => s.lastError);
  const { readOnly, previewMode, setPreviewMode } = useTaskEditorContext();
  const setTitle = useTaskEditorStore((s) => s.setTitle);
  const setQuestionText = useTaskEditorStore((s) => s.setQuestionText);
  const setExplanation = useTaskEditorStore((s) => s.setExplanation);
  const selectedNodeIds = useTaskEditorStore((s) => s.selectedNodeIds);
  const mergeSelectedTextNodes = useTaskEditorStore((s) => s.mergeSelectedTextNodes);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(doc.title);
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLElement | null>(null);

  const handleBack = useCallback(() => {
    navigate(`/content/topics/${topicId}/lessons/${lessonId}`);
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

  return (
    <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}>
      <Toolbar sx={{ gap: 0.5, minHeight: 56, px: { xs: 1, md: 1.5 } }}>
        <IconButton aria-label="Назад к уроку" onClick={handleBack} edge="start" size="small">
          <ArrowBackIcon fontSize="small" />
        </IconButton>

        <Box sx={{ minWidth: 0, flex: '1 1 auto', pr: 1 }}>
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
              {doc.title || activityTitle}
            </Typography>
          )}
          <Typography
            variant="caption"
            color="text.secondary"
            noWrap
            sx={{ display: 'block', lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {doc.questionText ? 'Вопрос' : 'Новый вопрос'}
          </Typography>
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
              label="Текст задания"
              value={doc.questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              fullWidth
              multiline
              rows={2}
              size="small"
              sx={{ mb: 1.5 }}
            />
            <TextField
              label="Объяснение"
              value={doc.explanation}
              onChange={(e) => setExplanation(e.target.value)}
              fullWidth
              multiline
              rows={2}
              size="small"
            />
          </Box>
        </Popover>
      </Toolbar>
    </AppBar>
  );
}
