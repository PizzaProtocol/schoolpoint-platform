import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../app/providers/AuthProvider';
import { PASSWORD_CHANGE_ALLOWED_ROUTES, ROUTES, type RoutePath } from '../../app/router/routes';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';

/**
 * ProtectedRoute — gate for all routes that require authentication.
 *
 * 1. If the session is being restored (BOOTING) → show a loader,
 *    never redirect. This prevents a flash to /login for users
 *    with a valid JWT in storage.
 * 2. If the user is not authenticated → redirect to /login, carrying
 *    the original location in `state.from` for post-login redirect.
 * 3. If the user must change their password and the current route is
 *    not on the PASSWORD_CHANGE_ALLOWED_ROUTES allow-list → redirect
 *    to /change-password-required.
 * 4. Otherwise → render <Outlet />.
 */
export const ProtectedRoute = () => {
  const { isAuthenticated, isLoading, isPasswordChangeRequired } = useAuth();
  const location = useLocation();

  const pathname = location.pathname as RoutePath;

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={ROUTES.login} replace state={{ from: location }} />;
  }

  if (isPasswordChangeRequired && !PASSWORD_CHANGE_ALLOWED_ROUTES.includes(pathname)) {
    return <Navigate to={ROUTES.changePasswordRequired} replace />;
  }

  return <Outlet />;
};
