import React from 'react';
import { ContextRequirement, useHasAcademicContext } from '@/shared/context/academic/useAcademicContext';
import { ContextRequiredEmptyState } from './ContextRequiredEmptyState';

interface AcademicContextGuardProps {
  requires: ContextRequirement;
  children: React.ReactNode;
  title?: string;
  description?: string;
  actionLabel?: string;
}

export const AcademicContextGuard: React.FC<AcademicContextGuardProps> = ({
  requires,
  children,
  title,
  description,
  actionLabel,
}) => {
  const satisfied = useHasAcademicContext(requires);

  if (!satisfied) {
    return (
      <ContextRequiredEmptyState
        title={title}
        description={description}
        actionLabel={actionLabel}
      />
    );
  }

  return <>{children}</>;
};
