import React from 'react';
import {
  createBrowserRouter,
  RouterProvider,
  Navigate,
  Outlet,
  useLocation,
  type RouteObject,
} from 'react-router-dom';
import { AppProviders } from '../providers/AppProviders';
import { AppErrorBoundary } from '../layouts/AppErrorBoundary';
import { ProtectedRoute } from '../../shared/ui/ProtectedRoute';
import { AuthLayout } from '../layouts/AuthLayout';
import { MainLayout } from '../layouts/MainLayout';
import { WorkspaceAccessGuard } from '../layouts/WorkspaceAccessGuard';
import { WorkspaceRouter } from '../layouts/WorkspaceRouter';
import { LoginPage } from '../../features/auth/pages/LoginPage';
import { ChangePasswordRequiredPage } from '../../features/auth/pages/ChangePasswordRequiredPage';
import { EmailConfirmationPage } from '../../features/auth/pages/EmailConfirmationPage';
import { VerifyEmailPage } from '../../features/auth/pages/VerifyEmailPage';
import { ForgotPasswordPage } from '../../features/auth/pages/ForgotPasswordPage';
import { ChangePasswordPage } from '../../features/auth/pages/ChangePasswordPage';
import { ResetPasswordPage } from '../../features/auth/pages/ResetPasswordPage';
import { AssessmentRouter } from '../../features/assessment/app/AssessmentRouter';
import { OnboardingQuizPage } from '../../features/onboarding/pages/OnboardingQuizPage';
import { AccessDeniedPage } from '../../features/system/pages/AccessDeniedPage';
import { ProfilePage, LegacyAccountRedirect } from '../../features/account/pages/ProfilePage';
import { ProfileGeneralSection } from '../../features/account/pages/sections/ProfileGeneralSection';
import { ProfileContactsSection } from '../../features/account/pages/sections/ProfileContactsSection';
import { ProfileSecuritySection } from '../../features/account/pages/sections/ProfileSecuritySection';
import { ProfilePreferencesSection } from '../../features/account/pages/sections/ProfilePreferencesSection';
import { ProfileNotificationsSection } from '../../features/account/pages/sections/ProfileNotificationsSection';
import { ROUTES, RELATIVE_ROUTES } from './routes';

const SystemAdminRoutes = React.lazy(() => import('../../features/workspaces/SystemAdminRoutes'));
const PlatformAdminRoutes = React.lazy(() => import('../../features/workspaces/PlatformAdminRoutes'));
const ContentStudioRoutes = React.lazy(() => import('../../features/workspaces/ContentStudioRoutes'));
const TeacherRoutes = React.lazy(() => import('../../features/workspaces/TeacherRoutes'));
const StudentRoutes = React.lazy(() => import('../../features/workspaces/StudentRoutes'));
const ParentRoutes = React.lazy(() => import('../../features/workspaces/ParentRoutes'));

const CatchAllRedirect: React.FC = () => {
  const location = useLocation();
  if (import.meta.env.DEV) {
    console.warn('[CATCH_ALL] Unmatched route:', location.pathname);
  }
  return <Navigate to={ROUTES.login} replace />;
};

const LocationTracker: React.FC = () => {
  const loc = useLocation();
  React.useEffect(() => {
    if (import.meta.env.DEV) {
      // no-op: dev location tracking placeholder
      void loc;
    }
  }, [loc]);
  return null;
};

const RootLayout: React.FC = () => (
  <>
    <LocationTracker />
    <Outlet />
  </>
);

const appRoutes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      { path: ROUTES.login.slice(1), element: <LoginPage /> },
      {
        path: ROUTES.forgotPassword.slice(1),
        element: <AuthLayout><ForgotPasswordPage /></AuthLayout>,
      },
      {
        path: ROUTES.emailConfirmation.slice(1),
        element: <AuthLayout><EmailConfirmationPage /></AuthLayout>,
      },
      {
        path: ROUTES.verifyEmail.slice(1),
        element: <AuthLayout><VerifyEmailPage /></AuthLayout>,
      },
      {
        path: ROUTES.changePassword.slice(1),
        element: <AuthLayout><ChangePasswordPage /></AuthLayout>,
      },
      {
        path: ROUTES.resetPassword.slice(1),
        element: <AuthLayout><ResetPasswordPage /></AuthLayout>,
      },

      {
        element: <ProtectedRoute />,
        children: [
          {
            path: ROUTES.changePasswordRequired.slice(1),
            element: <AuthLayout><ChangePasswordRequiredPage /></AuthLayout>,
          },

          {
            element: <WorkspaceAccessGuard />,
            children: [
              {
                // No Suspense here by design: the boundary lives inside
                // WorkspaceLayout (around the outlet content only), so a
                // suspending lazy chunk never unmounts the workspace shell.
                element: <WorkspaceRouter />,
                children: [
                  { path: 'system/*', element: <SystemAdminRoutes /> },
                  { path: 'admin/*', element: <PlatformAdminRoutes /> },
                  { path: 'content/*', element: <ContentStudioRoutes /> },
                  { path: 'teacher/*', element: <TeacherRoutes /> },
                  { path: 'student/*', element: <StudentRoutes /> },
                  { path: 'parent/*', element: <ParentRoutes /> },
                ],
              },
            ],
          },

          { path: 'assessment/*', element: <AssessmentRouter /> },

          {
            element: <MainLayout />,
            children: [
              { path: RELATIVE_ROUTES.onboarding, element: <OnboardingQuizPage /> },
              {
                path: 'profile',
                element: <ProfilePage />,
                children: [
                  { index: true, element: <ProfileGeneralSection /> },
                  { path: 'contacts', element: <ProfileContactsSection /> },
                  { path: 'security', element: <ProfileSecuritySection /> },
                  { path: 'preferences', element: <ProfilePreferencesSection /> },
                  { path: 'notifications', element: <ProfileNotificationsSection /> },
                ],
              },
              { path: 'account', element: <LegacyAccountRedirect /> },
              { path: 'account/*', element: <LegacyAccountRedirect /> },
            ],
          },

          { path: 'settings/email', element: <Navigate to={ROUTES.profileContacts} replace /> },
          { path: 'settings/security', element: <Navigate to={ROUTES.profileSecurity} replace /> },
          { path: 'settings/change-password', element: <Navigate to={ROUTES.profileSecurity} replace /> },
        ],
      },

      { path: RELATIVE_ROUTES.accessDenied, element: <AccessDeniedPage /> },
      { path: '*', element: <CatchAllRedirect /> },
    ],
  },
];

const router = createBrowserRouter(appRoutes);

export const AppRouter: React.FC = () => {
  return (
    // Outermost guard: it also covers the providers below, so a render failure
    // in Auth/Theme/Query setup still ends on a recovery screen instead of a
    // blank page. It also installs the page-level error / unhandledrejection
    // filters used to isolate third-party extension failures.
    <AppErrorBoundary>
      <AppProviders>
        <RouterProvider router={router} />
      </AppProviders>
    </AppErrorBoundary>
  );
};