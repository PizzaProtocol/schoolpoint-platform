import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, Typography, Button, Card, Skeleton, TextField, IconButton,
  Menu, MenuItem, ListItemIcon, ListItemText, Divider, Alert,
} from '@mui/material';
import {
  Add as AddIcon, Assignment as HomeworkIcon, MoreHoriz as MoreHorizIcon,
  Edit as EditIcon, Archive as ArchiveIcon, Restore as RestoreIcon,
  Delete as DeleteIcon, Refresh as RefreshIcon,
} from '@mui/icons-material';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable';
import { usePermissions } from '../../../../shared/rbac';
import { PermissionCode } from '../../../../shared/rbac';
import { useNotifier } from '../../../../app/providers/NotifierProvider';
import { ConfirmDialog } from '../../../../shared/design-system/components/ConfirmDialog';
import { EmptyState } from '../../../../shared/design-system/components/States';
import { useActivities } from '../../activities/hooks/useActivities';
import { useQuizList } from '../hooks/useQuizList';
import {
  useHomework,
  useCreateHomework,
  useUpdateHomework,
  useDeleteHomework,
  useArchiveHomework,
  useRestoreHomework,
  useAddHomeworkItem,
  useRemoveHomeworkItem,
  useReorderHomeworkItems,
} from '../hooks/useHomework';
import { HomeworkStatusBadge } from './HomeworkStatusBadge';
import { HomeworkItemRow } from './HomeworkItemRow';
import { AddHomeworkItemDialog } from './AddHomeworkItemDialog';
import type { HomeworkItem } from '../types/Homework';
import type { ReorderRequest } from '../../../../shared/api/types/Reorder';

interface LessonHomeworkWorkspaceProps {
  lessonId: number;
  readOnly?: boolean;
}

export const LessonHomeworkWorkspace: React.FC<LessonHomeworkWorkspaceProps> = ({
  lessonId,
  readOnly = false,
}) => {
  const { hasPermission } = usePermissions();
  const canView = hasPermission(PermissionCode.HOMEWORK_VIEW);
  const canCreate = hasPermission(PermissionCode.HOMEWORK_CREATE);
  const canEdit = hasPermission(PermissionCode.HOMEWORK_EDIT);
  const canDelete = hasPermission(PermissionCode.HOMEWORK_DELETE);
  const canArchive = hasPermission(PermissionCode.HOMEWORK_ARCHIVE);
  const canRestore = hasPermission(PermissionCode.HOMEWORK_RESTORE);
  const canViewQuiz = hasPermission(PermissionCode.QUIZ_VIEW);

  const { data: homework, isLoading, isError, refetch } = useHomework(lessonId);
  const { data: activities } = useActivities(lessonId);

  const hasTestItems = useMemo(
    () => (homework?.items ?? []).some((i) => i.type === 'TEST'),
    [homework?.items],
  );
  const { data: quizPage } = useQuizList(
    hasTestItems ? { size: 100 } : undefined,
  );

  const createHomework = useCreateHomework(lessonId);
  const updateHomework = useUpdateHomework(lessonId);
  const deleteHomework = useDeleteHomework(lessonId);
  const archiveHomework = useArchiveHomework(lessonId);
  const restoreHomework = useRestoreHomework(lessonId);
  const addItem = useAddHomeworkItem(lessonId);
  const removeItem = useRemoveHomeworkItem(lessonId);
  const reorderItems = useReorderHomeworkItems(lessonId);

  const [addItemOpen, setAddItemOpen] = useState(false);
  const [deleteItemTarget, setDeleteItemTarget] = useState<HomeworkItem | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [editingDescription, setEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState('');

  const titleInputRef = useRef<HTMLInputElement>(null);
  const descriptionInputRef = useRef<HTMLInputElement>(null);

  const { notifyError } = useNotifier();

  const isDraft = homework?.status === 'DRAFT';
  const isArchived = homework?.status === 'ARCHIVED';
  const canMutate = isDraft && canEdit && !readOnly;

  const activityTitleMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const a of activities ?? []) {
      map.set(a.id, a.title);
    }
    return map;
  }, [activities]);

  const quizTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const q of quizPage?.content ?? []) {
      map.set(q.id, q.title);
    }
    return map;
  }, [quizPage]);

  const existingItemIds = useMemo(() => {
    return new Set((homework?.items ?? []).map((i) => i.exerciseId ?? 0).filter((id) => id > 0));
  }, [homework?.items]);

  const existingTestIds = useMemo(() => {
    return new Set(
      (homework?.items ?? []).map((i) => i.testId).filter((id): id is string => id != null),
    );
  }, [homework?.items]);

  useEffect(() => {
    if (homework && editingTitle) {
      setTitleValue(homework.title ?? '');
    }
  }, [homework, editingTitle]);

  useEffect(() => {
    if (homework && editingDescription) {
      setDescriptionValue(homework.description ?? '');
    }
  }, [homework, editingDescription]);

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
    }
  }, [editingTitle]);

  useEffect(() => {
    if (editingDescription && descriptionInputRef.current) {
      descriptionInputRef.current.focus();
    }
  }, [editingDescription]);

  const handleCreate = useCallback(() => {
    createHomework.mutate();
  }, [createHomework]);

  const handleSaveTitle = useCallback(() => {
    if (!homework) return;
    const trimmed = titleValue.trim();
    updateHomework.mutate(
      {
        homeworkId: homework.id,
        data: { title: trimmed, description: homework.description },
      },
      {
        onSuccess: () => setEditingTitle(false),
        onError: (error: Error) => notifyError(error.message || 'Не удалось сохранить название'),
      },
    );
  }, [homework, titleValue, updateHomework, notifyError]);

  const handleSaveDescription = useCallback(() => {
    if (!homework) return;
    const trimmed = descriptionValue.trim();
    updateHomework.mutate(
      {
        homeworkId: homework.id,
        data: { title: homework.title ?? '', description: trimmed || null },
      },
      {
        onSuccess: () => setEditingDescription(false),
        onError: (error: Error) => notifyError(error.message || 'Не удалось сохранить описание'),
      },
    );
  }, [homework, descriptionValue, updateHomework, notifyError]);

  const handleTitleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveTitle();
      } else if (e.key === 'Escape') {
        setEditingTitle(false);
      }
    },
    [handleSaveTitle],
  );

  const handleDescriptionKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSaveDescription();
      } else if (e.key === 'Escape') {
        setEditingDescription(false);
      }
    },
    [handleSaveDescription],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      if (!homework) return;
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const items = homework.items;
      const oldIndex = items.findIndex((i) => i.id === Number(active.id));
      const newIndex = items.findIndex((i) => i.id === Number(over.id));
      if (oldIndex < 0 || newIndex < 0) return;

      const reordered = arrayMove(items, oldIndex, newIndex);
      const request: ReorderRequest = {
        items: reordered.map((item, idx) => ({ id: item.id, sortOrder: idx + 1 })),
      };
      reorderItems.mutate({ homeworkId: homework.id, data: request });
    },
    [homework, reorderItems],
  );

  const handleRemoveItem = useCallback(() => {
    if (!homework || !deleteItemTarget) return;
    removeItem.mutate(
      { homeworkId: homework.id, itemId: deleteItemTarget.id },
      {
        onSuccess: () => setDeleteItemTarget(null),
        onError: (error: Error) => notifyError(error.message || 'Не удалось удалить задание'),
      },
    );
  }, [homework, deleteItemTarget, removeItem, notifyError]);

  const runMenuAction = useCallback(
    (action?: () => void) => () => {
      setMenuAnchor(null);
      action?.();
    },
    [],
  );

  const getItemTitle = useCallback(
    (item: HomeworkItem): string => {
      if (item.type === 'EXERCISE' && item.exerciseId != null) {
        return activityTitleMap.get(item.exerciseId) ?? `Упражнение недоступно`;
      }
      if (item.type === 'TEST' && item.testId != null) {
        return quizTitleMap.get(item.testId) ?? `Тест недоступен`;
      }
      return `Элемент недоступен`;
    },
    [activityTitleMap, quizTitleMap],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  if (!canView) {
    return null;
  }

  if (isLoading) {
    return <Skeleton variant="rounded" height={200} />;
  }

  if (isError) {
    return (
      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ p: 3 }}>
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={() => refetch()}>
                Повторить
              </Button>
            }
          >
            Не удалось загрузить домашнее задание.
          </Alert>
        </Box>
      </Card>
    );
  }

  if (!homework) {
    return (
      <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <EmptyState
          title="Домашнее задание ещё не создано"
          description="Создайте домашнее задание, чтобы добавить упражнения и тесты для этого урока."
          icon={<HomeworkIcon sx={{ fontSize: 32 }} />}
          action={
            canCreate && !readOnly ? (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={handleCreate}
                disabled={createHomework.isPending}
              >
                {createHomework.isPending ? 'Создание...' : 'Создать домашнее задание'}
              </Button>
            ) : undefined
          }
        />
      </Card>
    );
  }

  return (
    <Card variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden' }}>
      {/* Header */}
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Домашнее задание
        </Typography>
        <HomeworkStatusBadge status={homework.status} />
        <Box sx={{ flex: 1 }} />
        {(isDraft || isArchived) && !readOnly && (
          <IconButton
            size="small"
            onClick={(e) => setMenuAnchor(e.currentTarget)}
            aria-label="Действия с домашним заданием"
          >
            <MoreHorizIcon fontSize="small" />
          </IconButton>
        )}
        <Menu
          anchorEl={menuAnchor}
          open={menuAnchor != null}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { elevation: 2, sx: { minWidth: 180 } } }}
        >
          {isDraft && canEdit && (
            <MenuItem onClick={runMenuAction(() => setEditingTitle(true))}>
              <ListItemIcon><EditIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Редактировать</ListItemText>
            </MenuItem>
          )}
          {isDraft && canArchive && (
            <MenuItem onClick={runMenuAction(() => setArchiveOpen(true))}>
              <ListItemIcon><ArchiveIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Архивировать</ListItemText>
            </MenuItem>
          )}
          {isArchived && canRestore && (
            <MenuItem onClick={runMenuAction(() => setRestoreOpen(true))}>
              <ListItemIcon><RestoreIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Восстановить</ListItemText>
            </MenuItem>
          )}
          {(isDraft || isArchived) && (isDraft ? canDelete : canRestore || canDelete) && <Divider />}
          {isDraft && canDelete && (
            <MenuItem onClick={runMenuAction(() => setDeleteOpen(true))} sx={{ color: 'error.main' }}>
              <ListItemIcon sx={{ color: 'error.main' }}><DeleteIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Удалить</ListItemText>
            </MenuItem>
          )}
          {isArchived && canDelete && (
            <MenuItem onClick={runMenuAction(() => setDeleteOpen(true))} sx={{ color: 'error.main' }}>
              <ListItemIcon sx={{ color: 'error.main' }}><DeleteIcon fontSize="small" /></ListItemIcon>
              <ListItemText>Удалить</ListItemText>
            </MenuItem>
          )}
        </Menu>
      </Box>

      {/* Content */}
      <Box sx={{ px: 2, pb: 2 }}>
        {/* Title & Description */}
        {editingTitle ? (
          <Box sx={{ mb: 2 }}>
            <TextField
              inputRef={titleInputRef}
              label="Название"
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onKeyDown={handleTitleKeyDown}
              fullWidth
              size="small"
              sx={{ mb: 1 }}
              slotProps={{
                input: {
                  endAdornment: (
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                      <IconButton size="small" onClick={handleSaveTitle} disabled={updateHomework.isPending} aria-label="Сохранить название">
                        <EditIcon fontSize="small" color="primary" />
                      </IconButton>
                      <IconButton size="small" onClick={() => setEditingTitle(false)} disabled={updateHomework.isPending} aria-label="Отменить">
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ),
                },
              }}
            />
          </Box>
        ) : (
          <Box
            sx={{ mb: 0.5, cursor: canMutate ? 'pointer' : 'default', display: 'flex', alignItems: 'baseline', gap: 1 }}
            onClick={() => canMutate && setEditingTitle(true)}
          >
            <Typography
              variant="body1"
              sx={{
                fontWeight: 600,
                color: homework.title ? 'text.primary' : 'text.disabled',
                fontStyle: homework.title ? 'normal' : 'italic',
              }}
            >
              {homework.title || 'Без названия'}
            </Typography>
            {canMutate && (
              <IconButton size="small" aria-label="Редактировать название" sx={{ opacity: 0.5, '&:hover': { opacity: 1 } }}>
                <EditIcon fontSize="small" />
              </IconButton>
            )}
          </Box>
        )}

        {editingDescription ? (
          <Box sx={{ mb: 2 }}>
            <TextField
              inputRef={descriptionInputRef}
              label="Описание"
              value={descriptionValue}
              onChange={(e) => setDescriptionValue(e.target.value)}
              onKeyDown={handleDescriptionKeyDown}
              fullWidth
              size="small"
              multiline
              rows={2}
              slotProps={{
                input: {
                  endAdornment: (
                    <Box sx={{ display: 'flex', gap: 0.5, alignSelf: 'flex-start', mt: 0.5 }}>
                      <IconButton size="small" onClick={handleSaveDescription} disabled={updateHomework.isPending} aria-label="Сохранить описание">
                        <EditIcon fontSize="small" color="primary" />
                      </IconButton>
                      <IconButton size="small" onClick={() => setEditingDescription(false)} disabled={updateHomework.isPending} aria-label="Отменить">
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ),
                },
              }}
            />
          </Box>
        ) : (
          <Box
            sx={{ mb: 2, cursor: canMutate ? 'pointer' : 'default' }}
            onClick={() => canMutate && setEditingDescription(true)}
          >
            {homework.description ? (
              <Typography variant="body2" color="text.secondary">
                {homework.description}
              </Typography>
            ) : canMutate ? (
              <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
                Добавьте описание
              </Typography>
            ) : null}
          </Box>
        )}

        {/* Задания section */}
        <Box sx={{ mb: 1 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, color: 'text.secondary', mb: 1 }}>
            Задания
          </Typography>
        </Box>

        {homework.items.length === 0 ? (
          <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', p: 2, textAlign: 'center' }}>
            <Typography variant="body2" color="text.secondary">
              Задания пока не добавлены.
            </Typography>
          </Box>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={homework.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <Box sx={{ borderRadius: 1, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
                {homework.items.map((item, idx) => (
                  <HomeworkItemRow
                    key={item.id}
                    item={item}
                    index={idx}
                    title={getItemTitle(item)}
                    canEdit={canMutate}
                    onRemove={setDeleteItemTarget}
                  />
                ))}
              </Box>
            </SortableContext>
          </DndContext>
        )}

        {canMutate && (
          <Button
            size="small"
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setAddItemOpen(true)}
            sx={{ mt: 1.5, flexShrink: 0, minHeight: 28, px: 1.75 }}
          >
            Добавить задание
          </Button>
        )}
      </Box>

      {/* Dialogs */}
      <AddHomeworkItemDialog
        open={addItemOpen}
        lessonId={lessonId}
        existingItemIds={existingItemIds}
        existingTestIds={existingTestIds}
        canViewQuiz={canViewQuiz}
        isPending={addItem.isPending}
        onConfirm={(type, exerciseId, testId) => {
          if (!homework) return;
          addItem.mutate(
            { homeworkId: homework.id, data: { type, exerciseId, testId } },
            {
              onSuccess: () => setAddItemOpen(false),
              onError: (error: Error) => notifyError(error.message || 'Не удалось добавить задание'),
            },
          );
        }}
        onCancel={() => setAddItemOpen(false)}
      />

      <ConfirmDialog
        open={deleteItemTarget != null}
        title="Удалить задание из домашней работы?"
        message={
          deleteItemTarget
            ? `Задание «${getItemTitle(deleteItemTarget)}» будет удалено из домашнего задания. Само упражнение/тест не будет удалено.`
            : 'Само упражнение/тест не будет удалено.'
        }
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={removeItem.isPending}
        onConfirm={handleRemoveItem}
        onCancel={() => setDeleteItemTarget(null)}
      />

      <ConfirmDialog
        open={archiveOpen}
        title="Архивировать домашнее задание?"
        message="После архивации его нельзя будет редактировать."
        confirmLabel="Архивировать"
        confirmColor="primary"
        isPending={archiveHomework.isPending}
        onConfirm={() => {
          if (!homework) return;
          archiveHomework.mutate(homework.id, {
            onSuccess: () => setArchiveOpen(false),
            onError: (error: Error) => notifyError(error.message || 'Не удалось архивировать'),
          });
        }}
        onCancel={() => setArchiveOpen(false)}
      />

      <ConfirmDialog
        open={restoreOpen}
        title="Восстановить домашнее задание?"
        message="Оно снова станет доступно для редактирования."
        confirmLabel="Восстановить"
        confirmColor="primary"
        isPending={restoreHomework.isPending}
        onConfirm={() => {
          if (!homework) return;
          restoreHomework.mutate(homework.id, {
            onSuccess: () => setRestoreOpen(false),
            onError: (error: Error) => notifyError(error.message || 'Не удалось восстановить'),
          });
        }}
        onCancel={() => setRestoreOpen(false)}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Удалить домашнее задание?"
        message="Упражнения и тесты внутри него не будут удалены."
        confirmLabel="Удалить"
        confirmColor="error"
        isPending={deleteHomework.isPending}
        onConfirm={() => {
          if (!homework) return;
          deleteHomework.mutate(homework.id, {
            onSuccess: () => setDeleteOpen(false),
            onError: (error: Error) => notifyError(error.message || 'Не удалось удалить домашнее задание'),
          });
        }}
        onCancel={() => setDeleteOpen(false)}
      />
    </Card>
  );
};
