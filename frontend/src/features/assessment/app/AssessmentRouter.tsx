import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

const ASSESSMENT_REDIRECTS: Record<string, string> = {
  '/assessment': '/content',
  '/assessment/questions': '/content/questions',
  '/assessment/questions/new': '/content/questions/new',
  '/assessment/dashboard': '/content',
  '/assessment/review': '/content/review',
  '/assessment/reports': '/content/coverage',
};

export const AssessmentRouter: React.FC = () => {
  const location = useLocation();
  const target = ASSESSMENT_REDIRECTS[location.pathname] ?? '/content';
  return <Navigate to={target} replace />;
};
