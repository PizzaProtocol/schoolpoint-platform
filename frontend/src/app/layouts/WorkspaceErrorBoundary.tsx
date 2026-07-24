import React from 'react';
import { WorkspaceNotFoundPage } from './WorkspaceNotFoundPage';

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
    if (import.meta.env.DEV) {
      console.error('[WorkspaceErrorBoundary] Caught error:', error.message, error.stack);
      console.error('[WorkspaceErrorBoundary] Component stack:', info.componentStack);
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return <WorkspaceNotFoundPage />;
    }
    return this.props.children;
  }
}
