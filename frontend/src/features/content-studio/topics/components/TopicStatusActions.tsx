import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  Tooltip,
  Typography,
} from '@mui/material';
import PublishIcon from '@mui/icons-material/Publish';
import ArchiveIcon from '@mui/icons-material/Archive';
import UnarchiveIcon from '@mui/icons-material/Unarchive';
import DeleteIcon from '@mui/icons-material/Delete';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import { usePermissions } from '@/shared/rbac';
import { ConfirmDialog } from '@/shared/design-system/components/ConfirmDialog';
import {
  TOPIC_STATUS_META,
  canTransitionTopic,
} from '../topicLifecycle';
import type { TopicStatus } from '../types/Topic';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TopicStatusActionsProps {
  /** Current topic status — drives the entire action set. */
  status: TopicStatus;
  /** Whether the topic has at least one lesson (used to gate "Publish"). */
  hasLessons: boolean;
  /** Called when the user initiates a publish action. */
  onPublish: () => void;
  /** Called when the user initiates an archive action. */
  onArchive: () => void;
  /** Called when the user initiates a restore action. */
  onRestore: () => void;
  /** Called when the user initiates a delete action. */
  onDelete: () => void;
  /** Whether the topic is in read-only mode. */
  readOnly?: boolean;
}

// ---------------------------------------------------------------------------
// Confirm Dialog Text per Transition
// ---------------------------------------------------------------------------

const CONFIRM_TEXT: Record<string, { title: string; message: string; confirmLabel: string }> = {
  publish: {
    title: 'Опубликовать тему?',
    message: 'Тема станет доступна ученикам. Продолжить?',
    confirmLabel: 'Опубликовать',
  },
  archive: {
    title: 'Архивировать тему?',
    message: 'Ученики потеряют доступ к этой теме. Продолжить?',
    confirmLabel: 'Архивировать',
  },
  restore: {
    title: 'Восстановить тему из архива?',
    message: 'Тема вернется в статус «Черновик». Вы сможете продолжить редактирование и опубликовать её повторно.',
    confirmLabel: 'Восстановить',
  },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * TopicStatusActions — renders a context-aware status badge and a set of
 * action buttons that correspond to the **allowed transitions** for the
 * current {@link TopicStatus}.
 *
 * - No generic `<Select>` for status — only explicit action buttons.
 * - The badge is purely informational (read-only chip).
 * - Disabled buttons include a Tooltip explaining why.
 * - All destructive actions open a {@link ConfirmDialog}.
 */
export const TopicStatusActions: React.FC<TopicStatusActionsProps> = ({
  status,
  hasLessons,
  onPublish,
  onArchive,
  onRestore,
  onDelete,
  readOnly = false,
}) => {
  const { isAuthorized } = usePermissions();

  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [confirmAction, setConfirmAction] = useState<'publish' | 'archive' | 'restore' | null>(null);

  const meta = TOPIC_STATUS_META[status];
  const canPublish = !readOnly && canTransitionTopic(status, 'PUBLISHED') && isAuthorized('TOPIC_PUBLISH');
  const canArchive = !readOnly && canTransitionTopic(status, 'ARCHIVED') && isAuthorized('TOPIC_ARCHIVE');
  const canRestore = !readOnly && canTransitionTopic(status, 'DRAFT') && isAuthorized('TOPIC_RESTORE');
  const canDelete = !readOnly && isAuthorized('TOPIC_EDIT');

  const publishDisabled = canPublish && !hasLessons;
  const publishTooltip = publishDisabled ? 'Добавьте хотя бы один урок' : '';

  const runAction = (action: () => void) => {
    setMenuAnchor(null);
    action();
  };

  const handleConfirm = () => {
    if (confirmAction === 'publish') onPublish();
    else if (confirmAction === 'archive') onArchive();
    else if (confirmAction === 'restore') onRestore();
    setConfirmAction(null);
  };

  const confirmData = confirmAction ? CONFIRM_TEXT[confirmAction] : null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
      {/* Status Badge */}
      <Chip
        size="small"
        variant="outlined"
        color={meta.badgeColor}
        label={meta.badgeLabel}
      />

      {/* Action Buttons per Status */}
      {status === 'DRAFT' && (
        <>
          <Tooltip title={publishTooltip}>
            <span>
              <Button
                size="small"
                variant="contained"
                startIcon={<PublishIcon />}
                disabled={publishDisabled}
                onClick={() => setConfirmAction('publish')}
              >
                Опубликовать
              </Button>
            </span>
          </Tooltip>
          {canArchive && (
            <IconButton
              size="small"
              aria-label="Архивировать"
              onClick={() => setConfirmAction('archive')}
              sx={{ color: 'text.secondary' }}
            >
              <ArchiveIcon fontSize="small" />
            </IconButton>
          )}
        </>
      )}

      {status === 'PUBLISHED' && (
        <>
          {canArchive && (
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              startIcon={<ArchiveIcon />}
              onClick={() => setConfirmAction('archive')}
            >
              Архивировать
            </Button>
          )}
        </>
      )}

      {status === 'ARCHIVED' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 0.5 }}>
          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.4 }}>
            Контент в архиве. Для редактирования или публикации восстановите тему в черновик.
          </Typography>
          {canRestore && (
            <Button
              size="small"
              variant="contained"
              startIcon={<UnarchiveIcon />}
              onClick={() => setConfirmAction('restore')}
            >
              Восстановить тему
            </Button>
          )}
        </Box>
      )}

      {/* Overflow Menu for Non-Primary Actions */}
      {status !== 'ARCHIVED' && canDelete && (
        <>
          <IconButton
            size="small"
            aria-label="Действия"
            sx={{ color: 'text.secondary' }}
            onClick={(e) => setMenuAnchor(e.currentTarget)}
          >
            <MoreHorizIcon fontSize="small" />
          </IconButton>
          <Menu
            anchorEl={menuAnchor}
            open={menuAnchor != null}
            onClose={() => setMenuAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{ paper: { elevation: 2, sx: { minWidth: 180 } } }}
          >
            <MenuItem
              onClick={() => runAction(() => onDelete())}
              sx={{ color: 'error.main' }}
            >
              <ListItemIcon sx={{ color: 'error.main' }}>
                <DeleteIcon fontSize="small" />
              </ListItemIcon>
              Удалить
            </MenuItem>
          </Menu>
        </>
      )}

      {/* Confirm Dialog */}
      {confirmData && (
        <ConfirmDialog
          open
          title={confirmData.title}
          message={confirmData.message}
          confirmLabel={confirmData.confirmLabel}
          confirmColor={confirmAction === 'archive' ? 'error' : 'primary'}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmAction(null)}
        />
      )}
    </Box>
  );
};

export default TopicStatusActions;
