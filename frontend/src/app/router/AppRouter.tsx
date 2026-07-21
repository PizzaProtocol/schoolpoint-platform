import React, { Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../providers/AuthProvider';
import { SettingsProvider } from '../providers/SettingsProvider';
import { ThemeProvider } from '../providers/ThemeProvider';
import { LanguageProvider } from '../providers/LanguageProvider';
import { NotifierProvider } from '../providers/NotifierProvider';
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
import { ROUTES } from './routes';

const SystemAdminRoutes = React.lazy(() => import('../../features/workspaces/SystemAdminRoutes'));
const PlatformAdminRoutes = React.lazy(() => import('../../features/workspaces/PlatformAdminRoutes'));
const ContentStudioRoutes = React.lazy(() => import('../../features/workspaces/ContentStudioRoutes'));
const TeacherRoutes = React.lazy(() => import('../../features/workspaces/TeacherRoutes'));
const StudentRoutes = React.lazy(() => import('../../features/workspaces/StudentRoutes'));
const ParentRoutes = React.lazy(() => import('../../features/workspaces/ParentRoutes'));

const CatchAllRedirect: React.FC = () => {
  const location = useLocation();
  console.warn('[CATCH_ALL] Unmatched route:', location.pathname);
  return <Navigate to={ROUTES.login} replace />;
};

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ThemedApp: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return <ThemeProvider>{children}</ThemeProvider>;
};

const LocationTracker: React.FC = () => {
  const loc = useLocation();
  React.useEffect(() => {
    console.log('[TRACE] AppRouter location', loc.pathname);
  }, [loc]);
  return null;
};

export const AppRouter: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <NotifierProvider>
        <AuthProvider>
          <SettingsProvider>
            <LanguageProvider>
              <ThemedApp>
                <BrowserRouter>
                  <LocationTracker />
                  <Routes>
                    {/* Public */}
                    <Route
                      path={ROUTES.login}
                      element={<LoginPage />}
                    />
                    <Route
                      path={ROUTES.forgotPassword}
                      element={
                        <AuthLayout>
                          <ForgotPasswordPage />
                        </AuthLayout>
                      }
                    />
                    <Route
                      path={ROUTES.emailConfirmation}
                      element={
                        <AuthLayout>
                          <EmailConfirmationPage />
                        </AuthLayout>
                      }
                    />
                    <Route
                      path={ROUTES.verifyEmail}
                      element={
                        <AuthLayout>
                          <VerifyEmailPage />
                        </AuthLayout>
                      }
                    />
                    <Route
                      path={ROUTES.changePassword}
                      element={
                        <AuthLayout>
                          <ChangePasswordPage />
                        </AuthLayout>
                      }
                    />
                    <Route
                      path={ROUTES.resetPassword}
                      element={
                        <AuthLayout>
                          <ResetPasswordPage />
                        </AuthLayout>
                      }
                    />
                    {/* ─── Protected routes (React Router v7 layout route) ─── */}
                    <Route element={<ProtectedRoute />}>
                      <Route
                        path={ROUTES.changePasswordRequired}
                        element={
                          <AuthLayout>
                            <ChangePasswordRequiredPage />
                          </AuthLayout>
                        }
                      />

                      {/* Workspace Routes */}
                      <Route element={<WorkspaceAccessGuard />}>
                        <Route element={<Suspense fallback={null}><WorkspaceRouter /></Suspense>}>
                          <Route path="system/*" element={<SystemAdminRoutes />} />
                          <Route path="admin/*" element={<PlatformAdminRoutes />} />
                          <Route path="content/*" element={<ContentStudioRoutes />} />
                          <Route path="teacher/*" element={<TeacherRoutes />} />
                          <Route path="student/*" element={<StudentRoutes />} />
                          <Route path="parent/*" element={<ParentRoutes />} />
                        </Route>
                      </Route>

                      {/* ASSESSMENT redirect (merged into Content Studio) */}
                      <Route path="assessment/*" element={<AssessmentRouter />} />

                      {/* Shared routes: onboarding, profile, account */}
                      <Route element={<MainLayout />}>
                        <Route path={ROUTES.onboarding.substring(1)} element={<OnboardingQuizPage />} />
                        <Route path="profile" element={<ProfilePage />}>
                          <Route index element={<ProfileGeneralSection />} />
                          <Route path="contacts" element={<ProfileContactsSection />} />
                          <Route path="security" element={<ProfileSecuritySection />} />
                          <Route path="preferences" element={<ProfilePreferencesSection />} />
                          <Route path="notifications" element={<ProfileNotificationsSection />} />
                        </Route>
                        <Route path="account" element={<LegacyAccountRedirect />} />
                        <Route path="account/*" element={<LegacyAccountRedirect />} />
                      </Route>

                      {/* Backward-compat redirects */}
                      <Route path="settings/email" element={<Navigate to={ROUTES.profileContacts} replace />} />
                      <Route path="settings/security" element={<Navigate to={ROUTES.profileSecurity} replace />} />
                      <Route path="settings/change-password" element={<Navigate to={ROUTES.profileSecurity} replace />} />
                    </Route>

                    <Route path={ROUTES.accessDenied.substring(1)} element={<AccessDeniedPage />} />
                    <Route path="*" element={<CatchAllRedirect />} />
                  </Routes>
                </BrowserRouter>
              </ThemedApp>
            </LanguageProvider>
          </SettingsProvider>
        </AuthProvider>
      </NotifierProvider>
    </QueryClientProvider>
  );
};
