import { useMutation } from '@tanstack/react-query';
import { authApi } from '../api';
import type { LoginRequest, ChangePasswordRequest, ConfirmPasswordResetRequest } from '../types';
import { useAuth } from '../../app/providers/AuthProvider';
import { useSettings } from '../../app/providers/SettingsProvider';
import { useNavigate } from 'react-router-dom';
import { getDefaultRoute } from '../utils/getDefaultRoute';

export const useLoginMutation = () => {
  const { login, reloadIdentity } = useAuth();
  const { refresh } = useSettings();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (data: LoginRequest) => authApi.login(data),
    onSuccess: async (response) => {
      // 1) Persist the access token + minimal user payload from login.
      try {
        await login(response.accessToken, response.user);
      } catch (err) {
        console.error('useLoginMutation: login() rejected the payload', err);
        throw err;
      }

      // 2) Reload the canonical identity from /api/v1/identity/me.
      let canonicalUser: typeof response.user = response.user;
      let identityLoaded = false;
      try {
        const reloaded = await reloadIdentity();
        if (reloaded) {
          canonicalUser = reloaded;
          identityLoaded = true;
        }
      } catch (err) {
        console.error('useLoginMutation: failed to refresh identity from /identity/me', err);
      }

      // ── Diagnostic logging ──────────────────────────────────────────
      console.log('[LOGIN_FLOW] user shape', {
        source: identityLoaded ? 'identity/me' : 'login-response',
        id: canonicalUser.id,
        primaryRole: canonicalUser.primaryRole,
        roles: canonicalUser.roles,
        availableWorkspaces: canonicalUser.availableWorkspaces,
      });

      try {
        await refresh();
      } catch {
        // Settings cache fallback
      }

      // 3) Compute the target route.
      //    getDefaultRoute is the single source of truth for the
      //    post-login landing route. If it throws (malformed user),
      //    the error propagates and onSuccess aborts — user stays on
      //    the current page, which is the correct contract-violation
      //    response.
      const targetRoute = getDefaultRoute(canonicalUser);

      console.log('[LOGIN_FLOW] routing decision', {
        from: '/login',
        to: targetRoute,
        primaryRole: canonicalUser.primaryRole,
        availableWorkspaces: canonicalUser.availableWorkspaces,
        roles: canonicalUser.roles,
      });

      navigate(targetRoute, { replace: true });
    },
  });
};

export const useChangePasswordMutation = () => {
  return useMutation({
    mutationFn: (data: ChangePasswordRequest) => authApi.changePassword(data),
  });
};

export const useChangePasswordRequiredMutation = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (data: ChangePasswordRequest) => authApi.changePasswordRequired(data),
    onSuccess: async (response) => {
      await login(response.accessToken, response.user);
      const targetRoute = getDefaultRoute(response.user);
      navigate(targetRoute, { replace: true });
    },
  });
};

export const useRequestPasswordResetMutation = () => {
  return useMutation({
    mutationFn: (email: string) => authApi.requestPasswordReset(email),
  });
};

export const useConfirmPasswordResetMutation = () => {
  return useMutation({
    mutationFn: (data: ConfirmPasswordResetRequest) => authApi.confirmPasswordReset(data),
  });
};
