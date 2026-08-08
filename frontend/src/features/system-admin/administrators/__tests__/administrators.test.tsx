import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';


import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { administratorsApi } from '../api/administrators.api';
import { AdministratorStatsCards } from '../components/AdministratorStatsCards';
import { AdministratorFilters } from '../components/AdministratorFilters';
import { AdministratorTable } from '../components/AdministratorTable';
import type { AdministratorSummary, AdministratorStats, AdministratorDetails, AdministratorAuditEvent } from '../types/administrators.types';
import { PermissionCode } from '../../../../shared/rbac';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// ─── Types Tests ──────────────────────────────────────────────
describe('administrators types', () => {
  it('AdministratorSummary has required fields', () => {
    const item: AdministratorSummary = {
      id: 1, userId: 10, firstName: 'John', lastName: 'Doe',
      email: 'john@test.com', status: 'ACTIVE',
      assignedAt: '2024-01-15T10:00:00Z', lastLogin: '2024-02-01T08:00:00Z', assignedBy: 'Admin',
    };
    expect(item.status).toBe('ACTIVE');
  });

  it('AdministratorStats has all KPI fields', () => {
    const stats: AdministratorStats = { total: 10, active: 8, locked: 2, assignedLast30Days: 3 };
    expect(stats.total).toBeGreaterThanOrEqual(stats.active + stats.locked);
  });

  it('AdministratorDetails has roles and permissions', () => {
    const details: AdministratorDetails = {
      id: 1, userId: 10, firstName: 'John', lastName: 'Doe',
      email: 'john@test.com', status: 'ACTIVE',
      assignedAt: '2024-01-15T10:00:00Z', lastLogin: null, lastActivity: null,
      roles: ['ADMINISTRATOR'], effectivePermissions: [PermissionCode.USER_VIEW, PermissionCode.USER_EDIT],
    };
    expect(details.roles).toContain('ADMINISTRATOR');
    expect(details.effectivePermissions.length).toBe(2);
  });

  it('AdministratorAuditEvent supports all event types', () => {
    const event: AdministratorAuditEvent = {
      id: 1, type: 'ASSIGNED', performedBy: 'System',
      timestamp: '2024-01-15T10:00:00Z', details: 'Assigned as administrator',
    };
    expect(['ASSIGNED', 'REMOVED', 'LOCKED', 'UNLOCKED', 'PERMISSIONS_CHANGED']).toContain(event.type);
  });
});

// ─── API URL construction tests ───────────────────────────────
describe('administrators API param building', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('builds list params correctly with all filters', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('x'));
    await administratorsApi.list({ page: 0, size: 20, search: 'john', status: 'ACTIVE' }).catch(() => {});
    const calledUrl = getSpy.mock.calls[0][0] as string;
    expect(calledUrl).toContain('page=0');
    expect(calledUrl).toContain('size=20');
    expect(calledUrl).toContain('search=john');
    expect(calledUrl).toContain('status=ACTIVE');
  });

  it('omits status param when filter is ALL', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockRejectedValue(new Error('x'));
    await administratorsApi.list({ page: 0, size: 20, status: 'ALL' }).catch(() => {});
    const calledUrl = getSpy.mock.calls[0][0] as string;
    expect(calledUrl).not.toContain('status');
  });
});

// ─── Component Tests ──────────────────────────────────────────
function Wrapper({ children }: { children: React.ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}><BrowserRouter>{children}</BrowserRouter></QueryClientProvider>;
}

describe('AdministratorStatsCards', () => {
  afterEach(cleanup);

  it('renders skeleton when loading', () => {
    const { container } = render(<AdministratorStatsCards stats={undefined} isLoading={true} />, { wrapper: Wrapper });
    expect(container.querySelectorAll('.MuiSkeleton-root').length).toBe(4);
  });

  it('renders stats values when data is provided', () => {
    const stats: AdministratorStats = { total: 10, active: 8, locked: 2, assignedLast30Days: 3 };
    render(<AdministratorStatsCards stats={stats} isLoading={false} />, { wrapper: Wrapper });
    expect(screen.getByText('10')).toBeDefined();
    expect(screen.getByText('8')).toBeDefined();
    expect(screen.getByText('2')).toBeDefined();
    expect(screen.getByText('3')).toBeDefined();
  });
});

describe('AdministratorFilters', () => {
  afterEach(cleanup);

  it('renders search input and status select', () => {
    render(
      <AdministratorFilters search="" status="ALL" onSearchChange={vi.fn()} onStatusChange={vi.fn()} />,
      { wrapper: Wrapper },
    );
    expect(screen.getByRole('textbox')).toBeDefined();
    expect(screen.getByRole('combobox')).toBeDefined();
  });
});

describe('AdministratorTable', () => {
  afterEach(cleanup);

  const mockItems: AdministratorSummary[] = [
    { id: 1, userId: 10, firstName: 'John', lastName: 'Doe', email: 'john@test.com', status: 'ACTIVE', assignedAt: '2024-01-15', lastLogin: '2024-02-01', assignedBy: 'Admin' },
    { id: 2, userId: 11, firstName: 'Jane', lastName: 'Smith', email: 'jane@test.com', status: 'LOCKED', assignedAt: '2024-01-20', lastLogin: null, assignedBy: 'Admin' },
  ];

  it('renders table rows for each administrator', () => {
    render(<AdministratorTable items={mockItems} isLoading={false} canManage={true} onView={vi.fn()} onHistory={vi.fn()} onRemove={vi.fn()} onLock={vi.fn()} onUnlock={vi.fn()} />, { wrapper: Wrapper });
    expect(screen.getByText('John Doe')).toBeDefined();
    expect(screen.getByText('Jane Smith')).toBeDefined();
  });

  it('renders fewer action buttons when canManage is false', () => {
    render(<AdministratorTable items={mockItems} isLoading={false} canManage={false} onView={vi.fn()} onHistory={vi.fn()} onRemove={vi.fn()} onLock={vi.fn()} onUnlock={vi.fn()} />, { wrapper: Wrapper });
    const viewButtons = screen.getAllByTitle('administrators.actionView');
    const historyButtons = screen.getAllByTitle('administrators.actionHistory');
    expect(viewButtons.length).toBe(2);
    expect(historyButtons.length).toBe(2);
  });

  it('returns null when items array is empty', () => {
    const { container } = render(<AdministratorTable items={[]} isLoading={false} canManage={true} onView={vi.fn()} onHistory={vi.fn()} onRemove={vi.fn()} onLock={vi.fn()} onUnlock={vi.fn()} />, { wrapper: Wrapper });
    expect(container.innerHTML).toBe('');
  });
});
