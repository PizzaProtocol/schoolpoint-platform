import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { DeveloperLayout } from '../DeveloperLayout';

describe('DeveloperLayout', () => {
  it('renders children via Outlet', () => {
    render(
      <MemoryRouter initialEntries={['/developer']}>
        <Routes>
          <Route element={<DeveloperLayout />}>
            <Route path="/developer" element={<div data-testid="child">Child Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('child')).toHaveTextContent('Child Content');
  });

  it('renders empty when no outlet route matches', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/other']}>
        <Routes>
          <Route element={<DeveloperLayout />}>
            <Route path="/developer" element={<div>Content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(container.textContent).toBe('');
  });
});
