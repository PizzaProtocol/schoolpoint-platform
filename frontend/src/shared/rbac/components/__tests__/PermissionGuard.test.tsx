import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { PermissionGuard, type PermissionGuardMode } from '../PermissionGuard';
import { PermissionCode } from '../../constants/permission-codes';
import { ROUTES, type RoutePath } from '../../../../app/router/routes';

const { authState } = vi.hoisted(() => ({
  authState: {
    user: null as { permissions: string[] } | null,
    isLoading: false,
    isSystemAdmin: false,
    isAuthenticated: true,
  },
}));

vi.mock('../../../../app/providers/AuthProvider', () => ({
  useAuth: () => authState,
  useAuthState: () => authState,
  AuthProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

const CHILDREN = <span data-testid="children">содержимое</span>;
const FALLBACK = <span data-testid="fallback">нет доступа</span>;

function renderGuard(options: {
  path?: string;
  permission?: PermissionCode;
  behavior?: PermissionGuardMode;
  redirectTo?: RoutePath;
} = {}) {
  const {
    path = '/student/questions/q-1',
    permission = PermissionCode.QUESTION_ANSWER,
    behavior = 'redirect',
    redirectTo,
  } = options;

  const guardProps: {
    permission: PermissionCode;
    behavior: PermissionGuardMode;
    fallback: ReactNode;
    redirectTo?: RoutePath;
  } = { permission, behavior, fallback: FALLBACK };
  if (redirectTo) {
    guardProps.redirectTo = redirectTo;
  }

  const routes = [
    <Route
      key="guard"
      path={path}
      element={
        <PermissionGuard {...guardProps}>
          {CHILDREN}
        </PermissionGuard>
      }
    />,
  ];
  if (path !== ROUTES.accessDenied) {
    routes.push(
      <Route
        key="denied"
        path={ROUTES.accessDenied}
        element={<span data-testid="denied">Отказано</span>}
      />,
    );
  }

  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{routes}</Routes>
    </MemoryRouter>,
  );
}

describe('PermissionGuard', () => {
  beforeEach(() => {
    authState.user = { permissions: [PermissionCode.QUESTION_ANSWER] };
    authState.isLoading = false;
    authState.isSystemAdmin = false;
    authState.isAuthenticated = true;
  });

  it('не выполняет редирект, пока авторизация ещё не подтверждена', () => {
    authState.user = null;
    authState.isLoading = true;

    renderGuard();

    // Редиректа нет — содержимое ещё не проверено, отказывать нельзя.
    expect(screen.queryByTestId('denied')).toBeNull();
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('показывает содержимое, когда право есть', () => {
    renderGuard();

    expect(screen.getByTestId('children')).toBeInTheDocument();
    expect(screen.queryByTestId('denied')).toBeNull();
  });

  it('перенаправляет на страницу отказа, когда права нет', () => {
    authState.user = { permissions: [PermissionCode.QUIZ_VIEW] };

    renderGuard();

    expect(screen.getByTestId('denied')).toBeInTheDocument();
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('не перенаправляет на текущий маршрут — циклический редирект невозможен', () => {
    authState.user = { permissions: [] };

    renderGuard({ path: ROUTES.accessDenied, redirectTo: ROUTES.accessDenied });

    expect(screen.getByTestId('fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('children')).toBeNull();
  });

  it('скрывает содержимое вместо редиректа в режиме hide', () => {
    authState.user = { permissions: [] };

    renderGuard({ behavior: 'hide' });

    expect(screen.getByTestId('fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('children')).toBeNull();
    expect(screen.queryByTestId('denied')).toBeNull();
  });

  it('SYSTEM_ADMIN имеет доступ без списка прав', () => {
    authState.user = { permissions: [] };
    authState.isSystemAdmin = true;

    renderGuard();

    expect(screen.getByTestId('children')).toBeInTheDocument();
  });
});
