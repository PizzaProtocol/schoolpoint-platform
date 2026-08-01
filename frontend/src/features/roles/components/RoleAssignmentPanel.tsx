import React, { useCallback, useRef, useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Chip,
  Typography,
  Paper,
  Skeleton,
  IconButton,
} from '@mui/material';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { RoleAssignmentResponse, RoleSummaryResponse } from '../api/roleAssignmentApi';
import type { RoleCode } from '../../../shared/types/rbac';
import { StatusBadge } from '../../../shared/design-system/components/RoleBadge';

interface RoleAssignmentPanelProps {
  assignmentData: RoleAssignmentResponse | null;
  loading: boolean;
  error: string | null;
  selectedRoleCode: RoleCode | null;
  actionLoading: boolean;
  onSelectRole: (roleCode: RoleCode | null) => void;
  onAssign: (roleCode: RoleCode) => void;
}

const RoleCard: React.FC<{
  role: RoleSummaryResponse;
  selected: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}> = ({ role, selected, onClick, onDoubleClick, onDragStart, onDrop }) => {
  const [dragOver, setDragOver] = useState(false);

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 1.5,
        mb: 0.75,
        cursor: 'pointer',
        borderColor: selected ? 'primary.main' : dragOver ? 'primary.light' : 'divider',
        borderWidth: selected ? 2 : 1,
        bgcolor: selected ? 'action.selected' : 'background.paper',
        transition: 'all 120ms ease',
        '&:hover': { borderColor: 'primary.light', bgcolor: 'action.hover' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
      }}
      draggable
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onDragStart={onDragStart}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); onDrop(e); }}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
      role="option"
      aria-selected={selected}
    >
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Typography variant="body2" sx={{ fontWeight: 600, fontSize: '0.8125rem' }}>
          {role.displayName}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {role.code}
        </Typography>
      </CardContent>
    </Card>
  );
};

export const RoleAssignmentPanel: React.FC<RoleAssignmentPanelProps> = ({
  assignmentData,
  loading,
  error,
  selectedRoleCode,
  actionLoading,
  onSelectRole,
  onAssign,
}) => {
  const { t } = useTranslation();
  const dragRoleCode = useRef<RoleCode | null>(null);

  const handleDragStart = useCallback((e: React.DragEvent, roleCode: RoleCode) => {
    dragRoleCode.current = roleCode;
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDropOnCurrent = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const code = dragRoleCode.current;
    if (code === null) return;
    dragRoleCode.current = null;
    if (!assignmentData) return;
    if (assignmentData.currentRole?.code === code) return;
    onAssign(code);
  }, [assignmentData, onAssign]);

  if (loading) {
    return (
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} variant="rounded" height={52} sx={{ mb: 1 }} />
        ))}
      </Paper>
    );
  }

  if (error) {
    return (
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
        <Typography variant="body2" color="error">{t(error as 'roleAssignment.loadFailed')}</Typography>
      </Paper>
    );
  }

  if (!assignmentData) {
    return (
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
          {t('roleAssignment.selectUserPrompt')}
        </Typography>
      </Paper>
    );
  }

  return (
    <>
      <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1, flexWrap: 'wrap' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, fontSize: '0.875rem' }}>
            {assignmentData.user.displayName}
          </Typography>
          <StatusBadge status={assignmentData.user.status} />
          {assignmentData.currentRole && (
            <Chip label={assignmentData.currentRole.displayName} size="small" color="primary" variant="outlined" />
          )}
        </Box>
        <Typography variant="caption" color="text.secondary">
          {`${t('roleAssignment.id')}: ${assignmentData.user.id}`}
          {assignmentData.user.email ? ` · ${assignmentData.user.email}` : ''}
        </Typography>
      </Paper>

      <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('roleAssignment.currentRole')}
            </Typography>
            <Box onDragOver={(e) => e.preventDefault()} onDrop={handleDropOnCurrent}>
              {assignmentData.currentRole ? (
                  <RoleCard
                      role={assignmentData.currentRole}
                      selected={selectedRoleCode === assignmentData.currentRole.code}
                      onClick={() => onSelectRole(selectedRoleCode === assignmentData.currentRole!.code ? null : assignmentData.currentRole!.code)}
                      onDoubleClick={() => {}}
                      onDragStart={(e) => handleDragStart(e, assignmentData.currentRole!.code)}
                      onDrop={() => {}}
                    />
              ) : (
                <Typography variant="body2" color="text.disabled" sx={{ py: 2, textAlign: 'center' }}>
                  {t('roleAssignment.noRole')}
                </Typography>
              )}
            </Box>
          </Paper>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0, pt: 2 }}>
          <IconButton
            color="primary"
            disabled={!selectedRoleCode || actionLoading}
            onClick={() => selectedRoleCode && onAssign(selectedRoleCode)}
            aria-label={t('roleAssignment.assign')}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 1.5 }}
          >
            <SwapHorizIcon />
          </IconButton>
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Typography variant="caption" sx={{ fontWeight: 600, display: 'block', mb: 1, color: 'text.secondary', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {t('roleAssignment.availableRoles')}
            </Typography>
            <Box onDragOver={(e) => e.preventDefault()} onDrop={handleDropOnCurrent}>
              {assignmentData.availableRoles.length > 0 ? (
                assignmentData.availableRoles
                  .filter((r) => r.code !== assignmentData.currentRole?.code)
                  .map((role) => (
                    <RoleCard
                      key={role.code}
                      role={role}
                      selected={selectedRoleCode === role.code}
                      onClick={() => onSelectRole(selectedRoleCode === role.code ? null : role.code)}
                      onDoubleClick={() => onAssign(role.code)}
                      onDragStart={(e) => handleDragStart(e, role.code)}
                      onDrop={() => {}}
                    />
                  ))
              ) : (
                <Typography variant="body2" color="text.disabled" sx={{ py: 2, textAlign: 'center' }}>
                  {t('roleAssignment.noRole')}
                </Typography>
              )}
            </Box>
          </Paper>
        </Box>
      </Box>
    </>
  );
};
