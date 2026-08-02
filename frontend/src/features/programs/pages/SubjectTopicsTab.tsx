import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Box, Paper, Typography, Button, IconButton, Chip, Alert, Skeleton,
  Dialog, DialogTitle, DialogContent, DialogActions, TextField,
  Collapse,
} from '@mui/material';
import {
  Add as AddIcon, Delete as DeleteIcon, Edit as EditIcon,
  Publish as PublishIcon, Unarchive as UnarchiveIcon,
  ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';
import {
  useCurriculums, useCreateCurriculum, useUpdateCurriculum, useDeleteCurriculum,
  usePublishCurriculum, useArchiveCurriculum, useRestoreCurriculum,
} from '../hooks/useCurriculums';
import {
  useTopics, useCreateTopic, useUpdateTopic, useDeleteTopic,
  usePublishTopic, useArchiveTopic, useRestoreTopic,
} from '../hooks/useTopics';
import { ConfirmDialog } from '../../../shared/design-system/components/ConfirmDialog';
import type { Curriculum } from '../types/Curriculum';
import type { Topic } from '../types/Topic';

interface SubjectContext {
  programId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number };
}

// TODO (Этап 3, коммит 2): вынести CRUD-блоки в shared/curriculum/components без изменения
// поведения — аккордеон «учебный план → темы», диалог плана/темы, панель плана.

export const SubjectTopicsTab: React.FC = () => {
  const { subjectId, subject } = useOutletContext<SubjectContext>();

  const { data: curriculums, isLoading, isError, refetch } = useCurriculums(subjectId);
  const createCurriculum = useCreateCurriculum(subjectId);
  const updateCurriculum = useUpdateCurriculum(subjectId);
  const deleteCurriculum = useDeleteCurriculum(subjectId);
  const publishCurriculum = usePublishCurriculum(subjectId);
  const archiveCurriculum = useArchiveCurriculum(subjectId);
  const restoreCurriculum = useRestoreCurriculum(subjectId);

  const [curriculumDialogOpen, setCurriculumDialogOpen] = useState(false);
  const [editCurriculum, setEditCurriculum] = useState<Curriculum | null>(null);
  const [deleteCurriculumTarget, setDeleteCurriculumTarget] = useState<Curriculum | null>(null);
  const [expandedCurriculumId, setExpandedCurriculumId] = useState<number | null>(null);

  const [curriculumTitle, setCurriculumTitle] = useState('');
  const [curriculumHours, setCurriculumHours] = useState('');
  const [curriculumSortOrder, setCurriculumSortOrder] = useState(1);

  const resetCurriculumForm = () => {
    setCurriculumTitle('');
    setCurriculumHours('');
    setCurriculumSortOrder(1);
    setEditCurriculum(null);
  };

  const openCurriculumCreate = () => {
    resetCurriculumForm();
    setCurriculumDialogOpen(true);
  };

  const openCurriculumEdit = (c: Curriculum) => {
    setEditCurriculum(c);
    setCurriculumTitle(c.title);
    setCurriculumHours(c.hours?.toString() ?? '');
    setCurriculumSortOrder(c.sortOrder);
    setCurriculumDialogOpen(true);
  };

  const handleCurriculumSave = () => {
    if (editCurriculum) {
      updateCurriculum.mutate(
        {
          id: editCurriculum.id,
          data: {
            title: curriculumTitle,
            hours: curriculumHours ? Number(curriculumHours) : undefined,
            sortOrder: curriculumSortOrder,
          },
        },
        { onSuccess: () => { setCurriculumDialogOpen(false); resetCurriculumForm(); } },
      );
    } else {
      createCurriculum.mutate(
        {
          programGradeSubjectId: subjectId,
          title: curriculumTitle,
          hours: curriculumHours ? Number(curriculumHours) : undefined,
          sortOrder: curriculumSortOrder,
        },
        { onSuccess: () => { setCurriculumDialogOpen(false); resetCurriculumForm(); } },
      );
    }
  };

  if (isLoading) {
    return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={60} />)}
    </Box>;
  }

  if (isError) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} action={
        <Button color="inherit" size="small" onClick={() => refetch()}>Повторить</Button>
      }>
        Не удалось загрузить учебные планы
      </Alert>
    );
  }

  if (!curriculums || curriculums.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center', py: 6 }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 1 }}>
          В предмете пока нет учебных планов
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Добавьте первый учебный план, затем наполняйте его темами
        </Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCurriculumCreate}>
          Добавить учебный план
        </Button>
        <CurriculumDialog
          open={curriculumDialogOpen}
          title={editCurriculum ? 'Редактировать учебный план' : 'Создать учебный план'}
          titleValue={curriculumTitle}
          hoursValue={curriculumHours}
          sortOrderValue={curriculumSortOrder}
          isPending={createCurriculum.isPending || updateCurriculum.isPending}
          onTitleChange={setCurriculumTitle}
          onHoursChange={setCurriculumHours}
          onSortOrderChange={setCurriculumSortOrder}
          onSave={handleCurriculumSave}
          onClose={() => { setCurriculumDialogOpen(false); resetCurriculumForm(); }}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h6" sx={{ fontWeight: 600 }}>
          Учебные планы — {subject.subjectName} ({subject.gradeLevel} класс)
        </Typography>
        <Button size="small" startIcon={<AddIcon />} onClick={openCurriculumCreate}>
          Добавить учебный план
        </Button>
      </Box>

      {curriculums.map((c, idx) => (
        <CurriculumSection
          key={c.id}
          curriculum={c}
          isLast={idx === curriculums.length - 1}
          expanded={expandedCurriculumId === c.id}
          onToggle={() => setExpandedCurriculumId(expandedCurriculumId === c.id ? null : c.id)}
          onEdit={() => openCurriculumEdit(c)}
          onDelete={() => setDeleteCurriculumTarget(c)}
          onPublish={() => publishCurriculum.mutate(c.id)}
          onArchive={() => archiveCurriculum.mutate(c.id)}
          onRestore={() => restoreCurriculum.mutate(c.id)}
        />
      ))}

      <CurriculumDialog
        open={curriculumDialogOpen}
        title={editCurriculum ? 'Редактировать учебный план' : 'Создать учебный план'}
        titleValue={curriculumTitle}
        hoursValue={curriculumHours}
        sortOrderValue={curriculumSortOrder}
        isPending={createCurriculum.isPending || updateCurriculum.isPending}
        onTitleChange={setCurriculumTitle}
        onHoursChange={setCurriculumHours}
        onSortOrderChange={setCurriculumSortOrder}
        onSave={handleCurriculumSave}
        onClose={() => { setCurriculumDialogOpen(false); resetCurriculumForm(); }}
      />

      <ConfirmDialog
        open={!!deleteCurriculumTarget}
        title="Удаление учебного плана"
        message={`Вы уверены, что хотите удалить учебный план "${deleteCurriculumTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteCurriculum.isPending}
        onConfirm={() => deleteCurriculumTarget && deleteCurriculum.mutate(deleteCurriculumTarget.id, { onSuccess: () => setDeleteCurriculumTarget(null) })}
        onCancel={() => setDeleteCurriculumTarget(null)}
      />
    </Box>
  );
};

interface CurriculumSectionProps {
  curriculum: Curriculum;
  isLast: boolean;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onPublish: () => void;
  onArchive: () => void;
  onRestore: () => void;
}

const CurriculumSection: React.FC<CurriculumSectionProps> = ({
  curriculum, isLast, expanded, onToggle, onEdit, onDelete, onPublish, onArchive, onRestore,
}) => (
  <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
    <Box
      sx={{
        display: 'flex', alignItems: 'center', gap: 2, p: 2,
        borderBottom: expanded ? '1px solid' : isLast ? 'none' : '1px solid',
        borderColor: 'divider',
        '&:hover': { bgcolor: 'action.hover' },
        cursor: 'pointer',
      }}
      onClick={onToggle}
    >
      {expanded ? <ExpandLessIcon color="action" /> : <ExpandMoreIcon color="action" />}
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
        {curriculum.sortOrder}
      </Typography>
      <Box sx={{ flex: 1 }}>
        <Typography variant="body1" sx={{ fontWeight: 500 }}>
          {curriculum.title}
        </Typography>
        {curriculum.gradeLevelName && (
          <Typography variant="caption" color="text.secondary">
            {curriculum.gradeLevelName} класс
          </Typography>
        )}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} onClick={(e) => e.stopPropagation()}>
        <Chip
          label={curriculum.status === 'PUBLISHED' ? 'Опубликован' : curriculum.status === 'ARCHIVED' ? 'Архивирован' : 'Черновик'}
          size="small"
          color={curriculum.status === 'PUBLISHED' ? 'success' : curriculum.status === 'ARCHIVED' ? 'default' : 'warning'}
          variant="outlined"
        />
        <Chip label={`v${curriculum.currentVersion}`} size="small" variant="outlined" />
        {curriculum.hours && <Chip label={`${curriculum.hours} ч`} size="small" variant="outlined" />}
        {curriculum.status === 'DRAFT' && (
          <IconButton size="small" color="success" onClick={onPublish} title="Опубликовать">
            <PublishIcon fontSize="small" />
          </IconButton>
        )}
        {curriculum.status === 'PUBLISHED' && (
          <IconButton size="small" color="warning" onClick={onArchive} title="Архивировать">
            <DeleteIcon fontSize="small" />
          </IconButton>
        )}
        {curriculum.status === 'ARCHIVED' && (
          <IconButton size="small" onClick={onRestore} title="Восстановить">
            <UnarchiveIcon fontSize="small" />
          </IconButton>
        )}
        <IconButton size="small" onClick={onEdit}>
          <EditIcon fontSize="small" />
        </IconButton>
        <IconButton size="small" color="error" onClick={onDelete}>
          <DeleteIcon fontSize="small" />
        </IconButton>
      </Box>
    </Box>
    <Collapse in={expanded}>
      <TopicsSection curriculumId={curriculum.id} curriculumTitle={curriculum.title} />
    </Collapse>
  </Paper>
);

interface TopicsSectionProps {
  curriculumId: number;
  curriculumTitle: string;
}

const TopicsSection: React.FC<TopicsSectionProps> = ({ curriculumId, curriculumTitle }) => {
  const { data: topics, isLoading } = useTopics(curriculumId);
  const createTopic = useCreateTopic(curriculumId);
  const updateTopic = useUpdateTopic(curriculumId);
  const deleteTopic = useDeleteTopic(curriculumId);
  const publishTopic = usePublishTopic(curriculumId);
  const archiveTopic = useArchiveTopic(curriculumId);
  const restoreTopic = useRestoreTopic(curriculumId);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Topic | null>(null);
  const [editTarget, setEditTarget] = useState<Topic | null>(null);

  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [estimatedHours, setEstimatedHours] = useState('');

  const resetForm = () => {
    setTitle('');
    setCode('');
    setDescription('');
    setSortOrder(1);
    setEstimatedHours('');
    setEditTarget(null);
  };

  const openCreate = () => {
    resetForm();
    setDialogOpen(true);
  };

  const openEdit = (topic: Topic) => {
    setEditTarget(topic);
    setTitle(topic.title);
    setCode(topic.code);
    setDescription(topic.description || '');
    setSortOrder(topic.sortOrder);
    setEstimatedHours(topic.estimatedHours?.toString() || '');
    setDialogOpen(true);
  };

  const handleSave = () => {
    const data = {
      title,
      code,
      description: description || undefined,
      sortOrder,
      estimatedHours: estimatedHours ? Number(estimatedHours) : undefined,
      visibilityScope: 'PRIVATE',
    };
    if (editTarget) {
      updateTopic.mutate({ id: editTarget.id, data }, { onSuccess: () => { setDialogOpen(false); resetForm(); } });
    } else {
      createTopic.mutate(data, { onSuccess: () => { setDialogOpen(false); resetForm(); } });
    }
  };

  if (isLoading) {
    return (
      <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
        {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} variant="rounded" height={44} />)}
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, pl: 5, display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="subtitle2" color="text.secondary">
          Темы плана «{curriculumTitle}» ({topics?.length ?? 0})
        </Typography>
        <Button size="small" startIcon={<AddIcon />} onClick={openCreate}>
          Добавить тему
        </Button>
      </Box>

      {(!topics || topics.length === 0) && (
        <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
          В этом учебном плане пока нет тем
        </Typography>
      )}

      {topics?.map((topic, idx) => (
        <Box
          key={topic.id}
          sx={{
            display: 'flex', alignItems: 'center', gap: 2, p: 1.5,
            borderBottom: idx < topics.length - 1 ? '1px solid' : 'none',
            borderColor: 'divider',
            '&:hover': { bgcolor: 'action.hover' },
          }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ minWidth: 24, fontWeight: 600 }}>
            {topic.sortOrder}
          </Typography>
          <Box sx={{ flex: 1 }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              {topic.title}
            </Typography>
            {topic.description && (
              <Typography variant="caption" color="text.secondary">
                {topic.description}
              </Typography>
            )}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Chip
              label={topic.status === 'PUBLISHED' ? 'Опубликована' : topic.status === 'ARCHIVED' ? 'Архивирована' : 'Черновик'}
              size="small"
              color={topic.status === 'PUBLISHED' ? 'success' : topic.status === 'ARCHIVED' ? 'default' : 'warning'}
              variant="outlined"
            />
            {topic.estimatedHours && (
              <Chip label={`${topic.estimatedHours} ч`} size="small" variant="outlined" />
            )}
            {topic.status === 'DRAFT' && (
              <IconButton size="small" color="success" onClick={() => publishTopic.mutate(topic.id)} title="Опубликовать">
                <PublishIcon fontSize="small" />
              </IconButton>
            )}
            {topic.status === 'PUBLISHED' && (
              <IconButton size="small" color="warning" onClick={() => archiveTopic.mutate(topic.id)} title="Архивировать">
                <DeleteIcon fontSize="small" />
              </IconButton>
            )}
            {topic.status === 'ARCHIVED' && (
              <IconButton size="small" onClick={() => restoreTopic.mutate(topic.id)} title="Восстановить">
                <UnarchiveIcon fontSize="small" />
              </IconButton>
            )}
            <IconButton size="small" onClick={() => openEdit(topic)}>
              <EditIcon fontSize="small" />
            </IconButton>
            <IconButton size="small" color="error" onClick={() => setDeleteTarget(topic)}>
              <DeleteIcon fontSize="small" />
            </IconButton>
          </Box>
        </Box>
      ))}

      <TopicDialog
        open={dialogOpen}
        title={editTarget ? 'Редактировать тему' : 'Создать тему'}
        titleValue={title}
        codeValue={code}
        descriptionValue={description}
        sortOrderValue={sortOrder}
        estimatedHoursValue={estimatedHours}
        isPending={createTopic.isPending || updateTopic.isPending}
        onTitleChange={setTitle}
        onCodeChange={setCode}
        onDescriptionChange={setDescription}
        onSortOrderChange={setSortOrder}
        onEstimatedHoursChange={setEstimatedHours}
        onSave={handleSave}
        onClose={() => { setDialogOpen(false); resetForm(); }}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Удаление темы"
        message={`Вы уверены, что хотите удалить тему "${deleteTarget?.title}"?`}
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteTopic.isPending}
        onConfirm={() => deleteTarget && deleteTopic.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}
        onCancel={() => setDeleteTarget(null)}
      />
    </Box>
  );
};

interface CurriculumDialogProps {
  open: boolean;
  title: string;
  titleValue: string;
  hoursValue: string;
  sortOrderValue: number;
  isPending: boolean;
  onTitleChange: (v: string) => void;
  onHoursChange: (v: string) => void;
  onSortOrderChange: (v: number) => void;
  onSave: () => void;
  onClose: () => void;
}

const CurriculumDialog: React.FC<CurriculumDialogProps> = ({
  open, title, titleValue, hoursValue, sortOrderValue, isPending,
  onTitleChange, onHoursChange, onSortOrderChange, onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth required />
        <TextField label="Часы" type="number" value={hoursValue} onChange={(e) => onHoursChange(e.target.value)} fullWidth />
        <TextField label="Порядок сортировки" type="number" value={sortOrderValue} onChange={(e) => onSortOrderChange(Number(e.target.value))} fullWidth />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

interface TopicDialogProps {
  open: boolean;
  title: string;
  titleValue: string;
  codeValue: string;
  descriptionValue: string;
  sortOrderValue: number;
  estimatedHoursValue: string;
  isPending: boolean;
  onTitleChange: (v: string) => void;
  onCodeChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onSortOrderChange: (v: number) => void;
  onEstimatedHoursChange: (v: string) => void;
  onSave: () => void;
  onClose: () => void;
}

const TopicDialog: React.FC<TopicDialogProps> = ({
  open, title, titleValue, codeValue, descriptionValue,
  sortOrderValue, estimatedHoursValue, isPending,
  onTitleChange, onCodeChange, onDescriptionChange,
  onSortOrderChange, onEstimatedHoursChange,
  onSave, onClose,
}) => (
  <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
    <DialogTitle sx={{ fontWeight: 600 }}>{title}</DialogTitle>
    <DialogContent>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
        <TextField label="Название" value={titleValue} onChange={(e) => onTitleChange(e.target.value)} fullWidth required />
        <TextField label="Код" value={codeValue} onChange={(e) => onCodeChange(e.target.value)} fullWidth required helperText="Уникальный код темы" />
        <TextField label="Описание" value={descriptionValue} onChange={(e) => onDescriptionChange(e.target.value)} fullWidth multiline rows={3} />
        <TextField label="Порядок сортировки" type="number" value={sortOrderValue} onChange={(e) => onSortOrderChange(Number(e.target.value))} fullWidth />
        <TextField label="Оценочное время (часы)" type="number" value={estimatedHoursValue} onChange={(e) => onEstimatedHoursChange(e.target.value)} fullWidth />
      </Box>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button onClick={onClose} disabled={isPending}>Отмена</Button>
      <Button variant="contained" onClick={onSave} disabled={isPending || !titleValue || !codeValue}>
        Сохранить
      </Button>
    </DialogActions>
  </Dialog>
);

export default SubjectTopicsTab;
