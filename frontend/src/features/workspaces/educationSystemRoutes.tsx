import type { RouteObject } from 'react-router-dom';
import { GuardedRoute } from '../../auth/permissions/GuardedRoute';
import { GuardedEducationSystemRoute } from '../education-system/components/GuardedEducationSystemRoute';
import { PermissionCode } from '../../auth/permissions/permission-codes';
import { EDUCATION_SYSTEM_ROUTE_SEGMENTS } from '../../app/router/routes';
import { EducationSystemDetailPage } from '../education-system/pages/EducationSystemDetailPage';
import { LearningAreaListPage } from '../reference/learning-areas/pages/LearningAreaListPage';
import { SubjectTypeListPage } from '../reference/subject-types/pages/SubjectTypeListPage';
import { SubjectListPage } from '../reference/subjects/pages/SubjectListPage';
import { CurriculumPage } from '../reference/curriculum/pages/CurriculumPage';
import { ProgramsPage } from '../reference/programs/pages/ProgramsPage';

export const educationSystemRoutes: RouteObject[] = [
  {
    path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.root,
    children: [
      {
        index: true,
        element: <GuardedRoute permission={PermissionCode.EDUCATION_SYSTEM_VIEW}><EducationSystemDetailPage /></GuardedRoute>,
      },
      {
        path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.learningAreas,
        element: <GuardedEducationSystemRoute permission={PermissionCode.LEARNING_AREA_VIEW}><LearningAreaListPage /></GuardedEducationSystemRoute>,
      },
      {
        path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.subjectTypes,
        element: <GuardedEducationSystemRoute permission={PermissionCode.SUBJECT_TYPE_VIEW}><SubjectTypeListPage /></GuardedEducationSystemRoute>,
      },
      {
        path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.subjects,
        element: <GuardedEducationSystemRoute permission={PermissionCode.SUBJECT_VIEW}><SubjectListPage /></GuardedEducationSystemRoute>,
      },
      {
        path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.curriculum,
        element: <GuardedEducationSystemRoute permission={PermissionCode.CURRICULUM_VIEW}><CurriculumPage /></GuardedEducationSystemRoute>,
      },
      {
        path: EDUCATION_SYSTEM_ROUTE_SEGMENTS.programs,
        element: <GuardedEducationSystemRoute permission={PermissionCode.PROGRAM_VIEW}><ProgramsPage /></GuardedEducationSystemRoute>,
      },
    ],
  },
];
