import type { QueryClient } from '@tanstack/react-query';
import { SessionManager } from './SessionManager';
import { identityApi } from '../api/identity-api';
import { authStorageService } from '../services/auth';
import { clearClientState } from '../services/session/sessionCleanup';

export function createSessionManager(queryClient: QueryClient): SessionManager {
  return new SessionManager({
    identityApi,
    storage: authStorageService,
    clearClientState,
    onClearQueryCache: () => queryClient.clear(),
  });
}
