import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Typography, Button, TextField, InputAdornment, Skeleton, Alert,
  ToggleButton, ToggleButtonGroup, Select, MenuItem,
} from '@mui/material';
import { Add as AddIcon, Search as SearchIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useAcademicContext, useIsAcademicContextReadOnly } from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { useProgramGradeSubjectId } from '@/shared/hooks/useProgramGradeSubjectId';
import { useTopics, useCreateTopic, useUpdateTopic, useDeleteTopic, useArchiveTopic, useTopicContext } from '../hooks/useTopics';
import { useContentEditorService } from '../../services/content-editor.service';
import { TopicListRow } from '../components/TopicListRow';
import { TopicDialog } from '../components/TopicDialog';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { ConflictError } from '../../../../shared/api/errors/ConflictError';
import { useContentStudioCrumb } from '../../layout/ContentStudioLayout';
import { CONTENT_ROUTES } from '../../../../app/router/routes';
import { useUserPreferences } from '../../settings/hooks/useUserPreferences';
import { useTranslation } from '../../../../shared/i18n/useTranslation';
import {
  mapTopicSaveError,
  parseTargetLessonsCountInput,
  TARGET_LESSONS_COUNT_VALIDATION_MESSAGE,
} from '../utils/topicForm';
import type { Topic, TopicContext, TopicStatus } from '../types/Topic';

type StatusFilter = 'all' | TopicStatus;
type SortKey = 'title' | 'updated' | 'status' | 'version';

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'DRAFT', label: 'Черновики' },
  { value: 'PUBLISHED', label: 'Опубликованные' },
  { value: 'ARCHIVED', label: 'Архив' },
];

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'title', label: 'По названию' },
  { value: 'updated', label: 'По последнему изменению' },
  { value: 'status', label: 'По статусу' },
  { value: 'version', label: 'По версии' },
];

const STATUS_ORDER: Record<'DRAFT' | 'PUBLISHED' | 'ARCHIVED', number> = { DRAFT: 0, PUBLISHED: 1, ARCHIVED: 2 };

function sortTopics(topics: Topic[], key: SortKey): Topic[] {
  const list = [...topics];
  switch (key) {
    case 'title':
      return list.sort((a, b) => a.title.localeCompare(b.title, 'ru'));
    case 'updated':
      return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    case 'status':
      return list.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
    case 'version':
      return list.sort((a, b) => b.currentVersion - a.currentVersion);
  }
}

interface TopicsListViewProps {
  context: TopicContext;
  readOnly: boolean;
  subjectName: string;
  /** Режим «создать тему» (маршрут /content/topics/new): диалог открывается сразу. */
  createMode?: boolean;
}

/**
 * Список тем: поиск, фильтрация, сортировка, создание. Отвечает только за
 * поиск и выбор темы — никаких больших карточек, прогресса и lifecycle.
 */
const TopicsListView: React.FC<TopicsListViewProps> = ({ context, readOnly, subjectName, createMode = false }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setCrumb = useContentStudioCrumb();
  const { data: topics, isLoading } = useTopics(context);
  const createTopic = useCreateTopic(context);
  const updateTopic = useUpdateTopic(context);
  const deleteTopic = useDeleteTopic(context);
  const archiveTopic = useArchiveTopic(context);
  const editor = useContentEditorService();
  const { data: userPreferences } = useUserPreferences();
  const defaultLessonsPerTopic = userPreferences?.defaultLessonsPerTopic;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('title');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Topic | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formSortOrder, setFormSortOrder] = useState('');
  const [formEstimatedHours, setFormEstimatedHours] = useState('');
  const [formTargetLessonsCount, setFormTargetLessonsCount] = useState('');
  const [sortOrderError, setSortOrderError] = useState<string | null>(null);
  const [targetLessonsCountError, setTargetLessonsCountError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Breadcrumb «… › Темы › Новая тема» в режиме создания (Content StudioLayout).
  useEffect(() => {
    if (!createMode) return;
    setCrumb({ label: 'Новая тема' });
    return () => setCrumb(null);
  }, [createMode, setCrumb]);

  const resetForm = useCallback(() => {
    setFormTitle('');
    setFormDescription('');
    setFormSortOrder('');
    setFormEstimatedHours('');
    setFormTargetLessonsCount('');
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    setEditTarget(null);
  }, []);

  const openCreate = useCallback(() => {
    resetForm();
    const nextSortOrder = topics?.reduce((max, t) => Math.max(max, t.sortOrder), 0) ?? 0;
    setFormSortOrder(String(nextSortOrder + 1));
    setDialogOpen(true);
  }, [resetForm, topics]);

  // Авто-открытие диалога создания при входе на /content/topics/new.
  const createAutoOpened = useRef(false);
  useEffect(() => {
    if (!createMode || readOnly || createAutoOpened.current) return;
    createAutoOpened.current = true;
    openCreate();
  }, [createMode, readOnly, openCreate]);

  /** Выход из режима создания — возврат на текущий список тем (тот же workspace). */
  const closeCreateMode = useCallback(() => {
    setDialogOpen(false);
    resetForm();
    navigate(CONTENT_ROUTES.topics, { replace: true });
  }, [navigate, resetForm]);

  const openEdit = (topic: Topic) => {
    setEditTarget(topic);
    setFormTitle(topic.title);
    setFormDescription(topic.description || '');
    setFormSortOrder(String(topic.sortOrder));
    setFormEstimatedHours(topic.estimatedHours?.toString() || '');
    setFormTargetLessonsCount(
      topic.targetLessonsCount != null ? String(topic.targetLessonsCount) : '',
    );
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const parsedTarget = parseTargetLessonsCountInput(formTargetLessonsCount);
    setSortOrderError(null);
    setTargetLessonsCountError(null);
    setFormError(null);
    if (parsedTarget.error) {
      setTargetLessonsCountError(t(parsedTarget.error || TARGET_LESSONS_COUNT_VALIDATION_MESSAGE));
      return;
    }

    const data = {
      title: formTitle,
      description: formDescription || null,
      sortOrder: formSortOrder ? Number(formSortOrder) : 0,
      estimatedHours: formEstimatedHours ? Number(formEstimatedHours) : null,
      targetLessonsCount: parsedTarget.value,
    };
    try {
      if (editTarget) {
        await updateTopic.mutateAsync({ id: editTarget.id, data });
      } else {
        await createTopic.mutateAsync(data);
      }
      setDialogOpen(false);
      resetForm();
      if (!editTarget && createMode) closeCreateMode();
    } catch (err) {
      const mapped = mapTopicSaveError(err);
      setSortOrderError(mapped.sortOrderError);
      setTargetLessonsCountError(mapped.targetLessonsCountError ? t(mapped.targetLessonsCountError) : null);
      setFormError(mapped.formError);
    }
  };

  /** Закрытие диалога: в режиме создания — возврат на список тем. */
  const handleDialogClose = useCallback(() => {
    if (createMode) {
      closeCreateMode();
      return;
    }
    setDialogOpen(false);
    resetForm();
  }, [createMode, closeCreateMode, resetForm]);

  /** Сохраняет прежний flow работ с read-only контекстом (ADR-014). */
  const handleEdit = useCallback(async (topic: Topic) => {
    if (editor.isPreparing) return;
    const ready = await editor.openEditor({ kind: 'topic', entityId: topic.id, code: topic.code });
    if (ready) openEdit(topic);
  }, [editor]);

  const visibleTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = (topics ?? []).filter((topic) => {
      if (statusFilter !== 'all' && topic.status !== statusFilter) return false;
      if (q && !topic.title.toLowerCase().includes(q)) return false;
      return true;
    });
    return sortTopics(filtered, sortBy);
  }, [topics, search, statusFilter, sortBy]);

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={44} />)}
      </Box>
    );
  }

  const hasTopics = (topics?.length ?? 0) > 0;
  const isEmptyResult = hasTopics && visibleTopics.length === 0;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {/* Заголовок и создание темы */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            Темы {subjectName ? `«${subjectName}»` : ''}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Поиск и выбор темы — детали и публикация открываются кликом
          </Typography>
        </Box>
        {!readOnly && (
          <Button size="small" variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Добавить тему
          </Button>
        )}
      </Box>

      {/* Панель управления списком */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          placeholder="Поиск по названию"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 240, maxWidth: 340 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 18, color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
          }}
        />
        <ToggleButtonGroup
          exclusive
          size="small"
          value={statusFilter}
          onChange={(_, value: StatusFilter | null) => { if (value != null) setStatusFilter(value); }}
          aria-label="Фильтр по статусу"
        >
          {STATUS_FILTERS.map((option) => (
            <ToggleButton key={option.value} value={option.value} sx={{ textTransform: 'none' }}>
              {option.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <Select
          size="small"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          aria-label="Сортировка"
          sx={{ minWidth: 200 }}
        >
          {SORT_OPTIONS.map((option) => (
            <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
          ))}
        </Select>
      </Box>

      {/* Список компактных строк */}
      {(!hasTopics || isEmptyResult) ? (
        <Box sx={{ p: 4, borderRadius: 1, border: '1px solid', borderColor: 'divider', textAlign: 'center' }}>
          <Typography variant="body1" color="text.secondary">
            {!hasTopics ? 'В этом предмете пока нет тем' : 'Ничего не найдено по заданным условиям'}
          </Typography>
        </Box>
      ) : (
        <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
          {visibleTopics.map((topic) => (
            <TopicListRow
              key={topic.id}
              topic={topic}
              readOnly={readOnly}
              defaultLessonsPerTopic={defaultLessonsPerTopic}
              onEdit={handleEdit}
              onDelete={(t) => { setDeleteError(null); setDeleteTarget(t); }}
              onArchive={(id) => archiveTopic.mutate(id)}
            />
          ))}
        </Box>
      )}

      <TopicDialog
        open={dialogOpen}
        title={editTarget ? 'Редактировать тему' : 'Создать тему'}
        titleValue={formTitle}
        descriptionValue={formDescription}
        sortOrderValue={formSortOrder}
        estimatedHoursValue={formEstimatedHours}
        targetLessonsCountValue={formTargetLessonsCount}
        isPending={createTopic.isPending || updateTopic.isPending}
        sortOrderError={sortOrderError}
        targetLessonsCountError={targetLessonsCountError}
        formError={formError}
        onTitleChange={setFormTitle}
        onDescriptionChange={setFormDescription}
        onSortOrderChange={(v) => { setSortOrderError(null); setFormSortOrder(v); }}
        onEstimatedHoursChange={setFormEstimatedHours}
        onTargetLessonsCountChange={(v) => { setTargetLessonsCountError(null); setFormTargetLessonsCount(v); }}
        onResetTargetLessonsCount={() => { setTargetLessonsCountError(null); setFormTargetLessonsCount(''); }}
        onSave={handleSave}
        onClose={handleDialogClose}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление темы"
        message={`Вы уверены, что хотите удалить тему "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteTopic.isPending}
        error={deleteError ?? undefined}
        onConfirm={() => {
          if (!deleteTarget) return;
          setDeleteError(null);
          deleteTopic.mutate(deleteTarget.id, {
            onSuccess: () => setDeleteTarget(null),
            onError: (err) => {
              if (err instanceof ConflictError && err.code === 'RESOURCE_HAS_ACTIVE_CHILDREN') {
                setDeleteError('Нельзя удалить тему: у неё есть активные уроки. Сначала удалите уроки.');
              } else {
                setDeleteError(err instanceof Error ? err.message : 'Не удалось удалить тему');
              }
            },
          });
        }}
        onCancel={() => { setDeleteTarget(null); setDeleteError(null); }}
      />
    </Box>
  );
};

export const TopicsListPage: React.FC<{ createMode?: boolean }> = ({ createMode = false }) => {
  const ctx = useAcademicContext();
  const context = useTopicContext();
  const readOnly = useIsAcademicContextReadOnly();
  const { openDrawer } = useAcademicContextUIStore();
  const { data: programGradeSubjectId, isLoading: pgsLoading } = useProgramGradeSubjectId(

    ctx.programId,
    ctx.gradeId,
    ctx.subjectId,
  );

  if (!context) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" gutterBottom>Рабочий контекст не выбран</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Для поиска тем выберите образовательную систему, программу, класс и предмет.
        </Typography>
        <Button variant="contained" onClick={() => openDrawer('topics')}>Выбрать контекст</Button>
      </Box>
    );
  }

  if (pgsLoading) {
    return <Skeleton variant="rounded" height={200} />;
  }

  if (!programGradeSubjectId) {
    return (
      <Alert severity="warning" sx={{ m: 3 }}>
        Не удалось определить структуру программы для выбранного класса.
      </Alert>
    );
  }

  return (
    <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <TopicsListView
        context={context}
        readOnly={readOnly}
        subjectName={ctx.subjectName ?? 'Темы'}
        createMode={createMode}
      />
    </Box>
  );
};

export default TopicsListPage;
