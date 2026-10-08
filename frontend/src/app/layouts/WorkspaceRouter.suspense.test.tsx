import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { WorkspaceRouter } from './WorkspaceRouter';

vi.mock('../../app/providers/SettingsProvider', () => ({
  useSettings: () => ({
    settings: { sidebarCollapsed: false },
    updateSettings: vi.fn(),
  }),
}));

vi.mock('../../features/sidebar/components/Sidebar', () => ({
  Sidebar: () => <div data-testid="sidebar-stub" />,
}));

vi.mock('../../features/account/components/UserMenu', () => ({
  UserMenu: () => <div data-testid="usermenu-stub" />,
}));

/**
 * Regression: a suspending workspace chunk must not unmount the workspace
 * shell. The Suspense boundary lives inside WorkspaceLayout (around the
 * outlet content only), so while the lazy page is loading the layout title
 * stays mounted next to the loader; after resolve both are present.
 */
describe('WorkspaceRouter suspense placement', () => {
  it('keeps the layout mounted while a lazy outlet child suspends', async () => {
    let resolveLazy!: (module: { default: React.ComponentType }) => void;
    const lazyGate = new Promise<{ default: React.ComponentType }>((resolve) => {
      resolveLazy = resolve;
    });
    const SuspendingPage = React.lazy(() => lazyGate);

    render(
      <MemoryRouter initialEntries={['/content/studio']}>
        <Routes>
          <Route element={<WorkspaceRouter />}>
            <Route path="content/studio" element={<SuspendingPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    // While suspended: loader visible AND layout shell still mounted.
    expect(await screen.findByTestId('workspace-page-loader')).toBeInTheDocument();
    expect(screen.getByText('Content Studio')).toBeInTheDocument();

    await act(async () => {
      resolveLazy({ default: () => <div>page ready</div> });
    });

    // After resolve: page content in place, layout never left.
    expect(await screen.findByText('page ready')).toBeInTheDocument();
    expect(screen.getByText('Content Studio')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByTestId('workspace-page-loader')).not.toBeInTheDocument();
    });
  });
});
