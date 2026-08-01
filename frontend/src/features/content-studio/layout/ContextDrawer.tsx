import React, { useEffect, useState } from 'react';
import {
  Box,
  Drawer,
  Typography,
  IconButton,
  Divider,
  Button,
  Alert,
  CircularProgress,
} from '@mui/material';
import { Close as CloseIcon, DeleteOutline as DeleteIcon } from '@mui/icons-material';
import { tokens } from '@/shared/design-system/tokens';
import {
  useEditingContext,
  useIsDirty,
  useStartEditing,
  useApplyEditing,
  useCancelEditing,
  useResetEditingContext,
  useAcademicContext,
} from '@/shared/context/academic/useAcademicContext';
import { useAcademicContextUIStore } from '@/shared/context/academic/AcademicContextUIStore';
import { AcademicContextCascade } from './AcademicContextCascade';
import { CurrentContextCard } from './CurrentContextCard';
import { NavigationGuardDialog } from './NavigationGuardDialog';

const DRAWER_WIDTH = tokens.layout.drawers.context.width;

export const ContextDrawer: React.FC = () => {
  const editing = useEditingContext();
  const savedContext = useAcademicContext();
  const isDirty = useIsDirty();
  const startEditing = useStartEditing();
  const applyEditing = useApplyEditing();
  const cancelEditing = useCancelEditing();
  const resetEditingContext = useResetEditingContext();

  const {
    drawerOpen,
    saveStatus,
    lastError,
    showDiscardDialog,
    closeDrawer,
    requestClose,
    confirmDiscard,
    cancelDiscard,
  } = useAcademicContextUIStore();

  const [internalError, setInternalError] = useState<string | null>(null);

  // Start editing when drawer opens
  useEffect(() => {
    if (drawerOpen) {
      startEditing();
      setInternalError(null);
    }
  }, [drawerOpen, startEditing]);

  // Reactive close on successful save
  useEffect(() => {
    if (saveStatus === 'success' && drawerOpen) {
      closeDrawer();
    }
  }, [saveStatus, drawerOpen, closeDrawer]);

  // beforeunload guard
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const handleApply = () => {
    setInternalError(null);
    try {
      applyEditing();
    } catch {
      setInternalError('Не удалось применить изменения.');
    }
  };

  const handleCancel = () => {
    cancelEditing();
    closeDrawer();
  };

  const handleReset = () => {
    resetEditingContext();
  };

  const handleCloseAttempt = () => {
    if (isDirty) {
      requestClose();
    } else {
      closeDrawer();
    }
  };

  const handleDiscardConfirm = () => {
    cancelEditing();
    confirmDiscard();
  };

  const saving = saveStatus === 'saving';
  const showError = saveStatus === 'error' && lastError;
  const showInternalError = internalError != null;

  return (
    <>
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={handleCloseAttempt}
        slotProps={{
          paper: {
            sx: {
              width: DRAWER_WIDTH,
              display: 'flex',
              flexDirection: 'column',
            },
          },
        }}
      >
        {/* Header */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 2.5, py: 2 }}>
          <Typography variant="h6" sx={{ fontSize: '1.1rem', fontWeight: 600 }}>
            Рабочий контекст
          </Typography>
          <IconButton size="small" onClick={handleCloseAttempt} aria-label="Закрыть">
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        <Divider />

        {/* Current context */}
        <Box sx={{ px: 2.5, py: 2 }}>
          <Typography variant="caption" color="text.disabled" sx={{ mb: 1, display: 'block', textTransform: 'uppercase', letterSpacing: 0.5 }}>
            Текущий контекст
          </Typography>
          <CurrentContextCard context={savedContext} />
        </Box>

        <Divider />

        {/* Cascade selects */}
        <Box sx={{ px: 2.5, py: 2, flex: 1, overflow: 'auto' }}>
          <AcademicContextCascade
            editing={editing}
            layout="column"
            hideButtons
          />
        </Box>

        <Divider />

        {/* Reset section */}
        <Box sx={{ px: 2.5, py: 2 }}>
          <Button
            variant="outlined"
            color="error"
            size="small"
            startIcon={<DeleteIcon />}
            onClick={handleReset}
            disabled={saving}
            sx={{ mb: 1 }}
          >
            Сбросить рабочий контекст
          </Button>
          <Typography variant="caption" color="text.disabled" sx={{ display: 'block' }}>
            После сброса контекст будет удалён.
            Страницы Content Studio перейдут в режим без выбранного контекста.
          </Typography>
        </Box>

        {/* Error alerts */}
        {(showError || showInternalError) && (
          <Box sx={{ px: 2.5 }}>
            <Alert severity="error" sx={{ mb: 1 }} onClose={() => setInternalError(null)}>
              {showInternalError ? internalError : lastError}
            </Alert>
          </Box>
        )}

        <Box sx={{ flex: 1 }} />

        {/* Footer */}
        <Divider />
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', px: 2.5, py: 2 }}>
          <Button size="small" onClick={handleCancel} disabled={saving}>
            Отмена
          </Button>
          <Button
            size="small"
            variant="contained"
            disabled={!isDirty || saving}
            onClick={handleApply}
            startIcon={saving ? <CircularProgress size={14} color="inherit" /> : undefined}
          >
            {saving ? 'Сохранение...' : 'Применить'}
          </Button>
        </Box>
      </Drawer>

      {/* Navigation guard dialog */}
      <NavigationGuardDialog
        open={showDiscardDialog}
        onApply={handleApply}
        onDiscard={handleDiscardConfirm}
        onCancel={cancelDiscard}
        applying={saving}
      />
    </>
  );
};
