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
    console.error('[WorkspaceErrorBoundary] Rendering error caught:', {
      message: error.message,
      name: error.name,
      stack: error.stack,
      componentStack: info.componentStack,
      timestamp: new Date().toISOString(),
      pathname: window.location.pathname,
    });
    if (import.meta.env.DEV) {
      console.error('[WorkspaceErrorBoundary] Full error object:', error);
    }
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return <WorkspaceNotFoundPage />;
    }
    return this.props.children;
  }
}
