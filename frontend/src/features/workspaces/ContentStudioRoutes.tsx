import React from 'react';
import { useRoutes, type RouteObject } from 'react-router-dom';
import { ContentCenterPage } from '../content-center/pages/ContentCenterPage';
import { ProgramDetailsPage } from '../programs/pages/ProgramDetailsPage';
import { ProgramOverviewPage } from '../programs/pages/ProgramOverviewPage';
import { ProgramContentPage } from '../programs/pages/ProgramContentPage';
import { ProgramCurriculumPage } from '../programs/pages/ProgramCurriculumPage';
import { ProgramApprovalPage } from '../programs/pages/ProgramApprovalPage';

const contentRoutes: RouteObject[] = [
  { index: true, element: <ContentCenterPage /> },
  {
    path: 'programs/:id',
    element: <ProgramDetailsPage />,
    children: [
      { index: true, element: <ProgramOverviewPage /> },
      { path: 'overview', element: <ProgramOverviewPage /> },
      { path: 'content', element: <ProgramContentPage /> },
      { path: 'curriculum', element: <ProgramCurriculumPage /> },
      { path: 'approval', element: <ProgramApprovalPage /> },
    ],
  },
];

const ContentStudioRoutes: React.FC = () => useRoutes(contentRoutes);

export default ContentStudioRoutes;
