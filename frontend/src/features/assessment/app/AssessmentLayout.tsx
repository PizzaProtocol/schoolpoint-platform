import React from 'react';

interface AssessmentLayoutProps {
  children: React.ReactNode;
}

/**
 * Assessment layout — now a pass-through.
 * Navigation lives in the global Sidebar via AssessmentWorkspace manifest.
 */
export const AssessmentLayout: React.FC<AssessmentLayoutProps> = ({ children }) => <>{children}</>;
