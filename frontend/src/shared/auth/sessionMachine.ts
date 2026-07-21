import type { User } from '../types';

export const SessionPhase = {
  BOOTING: 'BOOTING',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  AUTHENTICATED: 'AUTHENTICATED',
  REFRESHING: 'REFRESHING',
  LOGGING_OUT: 'LOGGING_OUT',
} as const;

export type SessionPhase = (typeof SessionPhase)[keyof typeof SessionPhase];

export type SessionState = Readonly<{
  phase: SessionPhase;
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isAnonymous: boolean;
}>;

/**
 * @internal — used only within SessionManager / sessionMachine.
 * External code should never import this type directly.
 */
export type SessionListener = (state: SessionState) => void;

const TRANSITION_MAP: Record<SessionPhase, ReadonlySet<SessionPhase>> = {
  [SessionPhase.BOOTING]: new Set([
    SessionPhase.BOOTING,
    SessionPhase.UNAUTHENTICATED,
    SessionPhase.AUTHENTICATED,
    SessionPhase.LOGGING_OUT,
  ]),
  [SessionPhase.UNAUTHENTICATED]: new Set([
    SessionPhase.UNAUTHENTICATED,
    SessionPhase.AUTHENTICATED,
    SessionPhase.LOGGING_OUT,
  ]),
  [SessionPhase.AUTHENTICATED]: new Set([
    SessionPhase.AUTHENTICATED,
    SessionPhase.REFRESHING,
    SessionPhase.LOGGING_OUT,
  ]),
  [SessionPhase.REFRESHING]: new Set([
    SessionPhase.REFRESHING,
    SessionPhase.AUTHENTICATED,
    SessionPhase.LOGGING_OUT,
  ]),
  [SessionPhase.LOGGING_OUT]: new Set([
    SessionPhase.LOGGING_OUT,
    SessionPhase.UNAUTHENTICATED,
  ]),
};

/**
 * @internal — thrown by assertTransition on invalid phase change.
 * External code SHOULD NOT catch or import this directly.
 */
export class IllegalTransitionError extends Error {
  constructor(from: SessionPhase, to: SessionPhase) {
    super(`Illegal state transition: ${from} → ${to}`);
    this.name = 'IllegalTransitionError';
  }
}

/**
 * @internal — validates phase transition against TRANSITION_MAP.
 * External code MUST NOT call this directly.
 */
export function assertTransition(from: SessionPhase, to: SessionPhase): void {
  if (!TRANSITION_MAP[from]?.has(to)) {
    throw new IllegalTransitionError(from, to);
  }
}
