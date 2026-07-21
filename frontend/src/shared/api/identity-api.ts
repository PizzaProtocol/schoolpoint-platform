/**
 * =============================================================================
 * Transport layer — Identity API (GET /api/v1/identity/me)
 * =============================================================================
 *
 * Architecture:
 *
 *   Backend JSON (HTTP response)
 *         │
 *         ▼
 *   [Transport DTO]   ← IdentityMeDto (auth-dto.types.ts)
 *         │             Only primitive & transport-safe types.
 *         │             No domain logic, no validation, no type narrowing.
 *         │
 *         ▼
 *   axios-client.ts   ← Global interceptor unwraps { data, user, payload, ... }
 *         │
 *         ▼
 *   [Mapper]          ← AuthMapper.mapIdentity()
 *         │             Pure transformation layer.
 *         │             Casts simple types; produces domain shape.
 *         │
 *         ▼
 *   validateUser.ts   ← Runtime validation & type narrowing
 *         │
 *         ▼
 *   [Domain User]     ← User (auth.types.ts)
 *         │             The single shape consumed by the rest of the application.
 *         │             Stored in AuthContext → SessionManager.
 *         │
 *         ▼
 *   [Auth Context]    ← AuthProvider → usePermissions
 *
 * Rules:
 *   - IdentityMeDto is NEVER used outside the transport layer.
 *     No component, hook, or service imports IdentityMeDto directly.
 *   - AuthMapper.mapIdentity() is the ONLY bridge between transport and domain.
 *   - The backend is the single source of authorization state.
 *     No derivation is done client-side.
 *
 * The global axios response interceptor (axios-client.ts) already
 * unwraps common envelope patterns ({ data, user, payload, result, body })
 * before the result reaches this module.
 */
import { axiosClient } from './axios-client';
import type { IdentityMeDto } from './auth-dto.types';
import { API_ENDPOINTS } from './endpoints';

export const identityApi = {
  getMe: async (signal?: AbortSignal): Promise<IdentityMeDto> => {
    const response = await axiosClient.get<IdentityMeDto>(API_ENDPOINTS.identity.me, { signal });
    return response.data;
  },
};
