import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';
import { GuardedRoute } from '../../auth/permissions/GuardedRoute';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { ADMIN_ROUTES, REFERENCE_ROUTE_SEGMENTS } from '../../app/router/routes';
import { SubjectListPage } from '../reference/subjects/pages/SubjectListPage';
import { SubjectTypeListPage } from '../reference/subject-types/pages/SubjectTypeListPage';
import { LearningAreaListPage } from '../reference/learning-areas/pages/LearningAreaListPage';
import { EducationSystemListPage } from '../reference/education-systems/pages/EducationSystemListPage';
import { ClassReferencePage } from '../reference/classes/pages/ClassReferencePage';
import { CurriculumPage } from '../reference/curriculum/pages/CurriculumPage';
import { ProgramsPage } from '../reference/programs/pages/ProgramsPage';
import GradeLevelsPage from '../reference/grade-levels/pages/GradeLevelsPage';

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
        path: REFERENCE_ROUTE_SEGMENTS.subjectCategories,
        element: <GuardedRoute permission={PermissionCode.SUBJECT_TYPE_VIEW}><SubjectTypeListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.learningAreas,
        element: <GuardedRoute permission={PermissionCode.LEARNING_AREA_VIEW}><LearningAreaListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.educationAreas,
        element: <Navigate to={ADMIN_ROUTES.referenceLearningAreas} replace />,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.educationSystems,
        element: <GuardedRoute permission={PermissionCode.EDUCATION_SYSTEM_VIEW}><EducationSystemListPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.curriculum,
        element: <GuardedRoute permission={PermissionCode.CURRICULUM_VIEW}><CurriculumPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.programs,
        element: <GuardedRoute permission={PermissionCode.PROGRAM_VIEW}><ProgramsPage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.classes,
        element: <GuardedRoute permission={PermissionCode.CLASS_VIEW}><ClassReferencePage /></GuardedRoute>,
      },
      {
        path: REFERENCE_ROUTE_SEGMENTS.grades,
        element: <GradeLevelsPage />,
      },
    ],
  },
];
