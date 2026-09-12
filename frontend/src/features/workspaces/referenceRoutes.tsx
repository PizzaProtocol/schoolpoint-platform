import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { GuardedRoute, PermissionCode } from '../../shared/rbac';
import { ADMIN_ROUTES, REFERENCE_ROUTE_SEGMENTS } from '../../app/router/routes';
import { SubjectListPage } from '../reference/subjects/pages/SubjectListPage';
import { SubjectTypeListPage } from '../reference/subject-types/pages/SubjectTypeListPage';
import { LearningAreaListPage } from '../reference/learning-areas/pages/LearningAreaListPage';
import { EducationSystemListPage } from '../reference/education-systems/pages/EducationSystemListPage';
import { TagListPage } from '../reference/tags/pages/TagListPage';

export const referenceRoutes: RouteObject[] = [
  {
    path: 'reference',
    children: [
      {
        path: REFERENCE_ROUTE_SEGMENTS.subjects,
        element: <GuardedRoute permission={PermissionCode.SUBJECT_VIEW}><SubjectListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.subjectTypes,
        element: <GuardedRoute permission={PermissionCode.SUBJECT_TYPE_VIEW}><SubjectTypeListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.learningAreas,
        element: <GuardedRoute permission={PermissionCode.LEARNING_AREA_VIEW}><LearningAreaListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.educationSystems,
        element: <GuardedRoute permission={PermissionCode.EDUCATION_SYSTEM_VIEW}><EducationSystemListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.tags,
        element: <GuardedRoute permission={PermissionCode.TAG_VIEW}><TagListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.programs,
        element: <Navigate to={ADMIN_ROUTES.programs} replace />,
      },
    ],
  },
];
