import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../providers/AuthProvider';
import { useTranslation, type TranslationKeys } from '../../shared/i18n/useTranslation';
import { WORKSPACE_DEFINITIONS } from '../../shared/navigation/workspaces/WorkspaceDefinition';

interface WorkspaceErrorBoundaryProps {
  children: React.ReactNode;
}

interface WorkspaceErrorBoundaryState {
  hasError: boolean;
}

export class WorkspaceErrorBoundary extends React.Component<
  WorkspaceErrorBoundaryProps,
  WorkspaceErrorBoundaryState
> {
  constructor(props: WorkspaceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WorkspaceErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[WorkspaceErrorBoundary] Caught error:', error.message, error.stack);
    console.error('[WorkspaceErrorBoundary] Component stack:', info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return <WorkspaceNotFoundPage />;
    }
    return this.props.children;
  }
}

const WorkspaceNotFoundPage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user } = useAuth();

  const primaryWorkspace = user?.availableWorkspaces?.[0];
  const safeRoute = primaryWorkspace
    ? (WORKSPACE_DEFINITIONS.find((d) => d.id === primaryWorkspace)?.defaultRoute ?? '/system')
    : '/system';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: 2 }}>
      <Typography variant="h4">{t('workspaceError.title' as TranslationKeys)}</Typography>
      <Typography variant="body1" color="text.secondary">
        {t('workspaceError.description' as TranslationKeys)}
      </Typography>
      <Button variant="contained" onClick={() => navigate(safeRoute)}>
        {t('workspaceError.goHome' as TranslationKeys)}
      </Button>
    </Box>
  );
};
