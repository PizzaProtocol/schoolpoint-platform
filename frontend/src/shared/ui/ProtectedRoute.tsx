import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { PASSWORD_CHANGE_ALLOWED_ROUTES, ROUTES, type RoutePath } from '../../app/router/routes';

/**
 * ProtectedRoute — gate for all routes that require authentication.
 *
 * 1. If the user is not authenticated → redirect to /login, carrying
 *    the original location in `state.from` for post-login redirect.
 * 2. If the user must change their password and the current route is
 *    not on the PASSWORD_CHANGE_ALLOWED_ROUTES allow-list → redirect
 *    to /change-password-required.
 * 3. Otherwise → render <Outlet />.
 */
export const ProtectedRoute = () => {
  const { isAuthenticated, isPasswordChangeRequired } = useAuth();
  const location = useLocation();

  const authenticated = isAuthenticated;
  const passwordChangeRequired = isPasswordChangeRequired;
  const pathname = location.pathname as RoutePath;

  if (!authenticated) {
    return <Navigate to={ROUTES.login} replace state={{ from: location }} />;
  }

  if (passwordChangeRequired && !PASSWORD_CHANGE_ALLOWED_ROUTES.includes(pathname)) {
    return <Navigate to={ROUTES.changePasswordRequired} replace />;
  }

  return <Outlet />;
};
