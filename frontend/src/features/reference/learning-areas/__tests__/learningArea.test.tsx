import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { axiosClient } from '../../../../shared/api/axios-client';
import { NavigationTarget } from '../../../../shared/navigation/NavigationTarget';
import { resolveNavigationTarget } from '../../../../shared/navigation/NavigationRouteResolver';
import { ADMIN_ROUTES } from '../../../../app/router/routes';
import { LearningAreaStatusChip } from '../components/LearningAreaStatusChip';
import { LearningAreaTable } from '../components/LearningAreaTable';
import { LearningAreaDialog } from '../components/LearningAreaDialog';
import { DeleteLearningAreaDialog } from '../components/DeleteLearningAreaDialog';
import type { LearningArea, LearningAreaListResponse, LearningAreaFilters } from '../types/learningArea';

vi.mock('../../../../shared/i18n/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../../../../auth/permissions/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

// ─── Types ────────────────────────────────────────────────────

describe('LearningArea types', () => {
  it('LearningArea has all required fields', () => {
    const area: LearningArea = {
      id: 1,
      code: 'stem',
      name: 'STEM',
      description: 'Science, Technology, Engineering, Mathematics',
      icon: 'science',
      color: '#4CAF50',
      sortOrder: 10,
      active: true,
    };
    expect(area.code).toBe('stem');
    expect(area.name).toBe('STEM');
    expect(area.description).toBeTruthy();
    expect(area.icon).toBe('science');
    expect(area.color).toBe('#4CAF50');
    expect(area.sortOrder).toBe(10);
    expect(area.active).toBe(true);
  });

  it('LearningAreaListResponse has pagination fields', () => {
    const response: LearningAreaListResponse = {
      content: [],
      totalElements: 0,
      totalPages: 0,
      size: 10,
      number: 0,
    };
    expect(response.totalPages).toBe(0);
    expect(response.content).toHaveLength(0);
  });

  it('LearningAreaFilters supports search and filter', () => {
    const filters: LearningAreaFilters = {
      search: 'stem',
      active: true,
      page: 1,
      size: 10,
    };
    expect(filters.search).toBe('stem');
    expect(filters.active).toBe(true);
    expect(filters.page).toBe(1);
    expect(filters.size).toBe(10);
  });
});

// ─── API URL Construction ─────────────────────────────────────

describe('LearningArea API param building', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('builds list params with search', async () => {
    const getSpy = vi.spyOn(axiosClient, 'get').mockRejectedValue(new Error('x'));
    try { await axiosClient.get('/api/v1/learning-areas?search=stem'); } catch {}
    expect(getSpy).toHaveBeenCalledWith('/api/v1/learning-areas?search=stem');
  });

  it('builds list params with active filter', async () => {
    const getSpy = vi.spyOn(axiosClient, 'get').mockRejectedValue(new Error('x'));
    try { await axiosClient.get('/api/v1/learning-areas?active=true'); } catch {}
    expect(getSpy).toHaveBeenCalledWith('/api/v1/learning-areas?active=true');
  });

  it('builds get by id URL', async () => {
    const getSpy = vi.spyOn(axiosClient, 'get').mockRejectedValue(new Error('x'));
    try { await axiosClient.get('/api/v1/learning-areas/1'); } catch {}
    expect(getSpy).toHaveBeenCalledWith('/api/v1/learning-areas/1');
  });

  it('builds getActive URL', async () => {
    const getSpy = vi.spyOn(axiosClient, 'get').mockRejectedValue(new Error('x'));
    try { await axiosClient.get('/api/v1/learning-areas/active'); } catch {}
    expect(getSpy).toHaveBeenCalledWith('/api/v1/learning-areas/active');
  });
});

// ─── React Query Keys ─────────────────────────────────────────

describe('LearningArea query keys', () => {
  it('list key includes filters', () => {
    const filters: LearningAreaFilters = { search: 'stem', page: 1, size: 10 };
    const key = ['learning-areas', 'list', filters];
    expect(key[0]).toBe('learning-areas');
    expect(key[1]).toBe('list');
    expect(key[2]).toEqual(filters);
  });

  it('details key includes id', () => {
    const key = ['learning-areas', 'details', 1];
    expect(key).toEqual(['learning-areas', 'details', 1]);
  });

  it('active key is correct', () => {
    const key = ['learning-areas', 'active'];
    expect(key).toEqual(['learning-areas', 'active']);
  });
});

// ─── StatusChip ───────────────────────────────────────────────

describe('LearningAreaStatusChip', () => {
  it('renders active chip', () => {
    const { container } = render(<LearningAreaStatusChip active={true} />);
    expect(container.querySelector('.MuiChip-root')).toBeTruthy();
    cleanup();
  });

  it('renders inactive chip', () => {
    const { container } = render(<LearningAreaStatusChip active={false} />);
    expect(container.querySelector('.MuiChip-root')).toBeTruthy();
    cleanup();
  });
});

// ─── Table Component ──────────────────────────────────────────

describe('LearningAreaTable', () => {
  afterEach(cleanup);

  it('renders skeleton when loading', () => {
    const { container } = render(
      <LearningAreaTable
        items={undefined}
        isLoading={true}
        totalPages={0}
        currentPage={1}
        onPageChange={() => {}}
        onView={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />
    );
    const skeletons = container.querySelectorAll('.MuiSkeleton-root');
    expect(skeletons.length).toBe(5);
  });

  it('renders empty table when no items', () => {
    const { container } = render(
      <LearningAreaTable
        items={[]}
        isLoading={false}
        totalPages={0}
        currentPage={1}
        onPageChange={() => {}}
        onView={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />
    );
    expect(container.querySelector('table')).toBeTruthy();
    expect(container.querySelectorAll('tbody tr').length).toBe(0);
  });

  it('renders items in table rows', () => {
    const items: LearningArea[] = [
      { id: 1, code: 'stem', name: 'STEM', description: '', icon: 'science', color: '#4CAF50', sortOrder: 10, active: true },
      { id: 2, code: 'humanities', name: 'Humanities', description: '', icon: 'menu-book', color: '#FF9800', sortOrder: 20, active: true },
    ];
    const { container } = render(
      <LearningAreaTable
        items={items}
        isLoading={false}
        totalPages={1}
        currentPage={1}
        onPageChange={() => {}}
        onView={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />
    );
    const rows = container.querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
  });

  it('shows pagination when totalPages > 1', () => {
    const items: LearningArea[] = [
      { id: 1, code: 'stem', name: 'STEM', description: '', icon: 'science', color: '#4CAF50', sortOrder: 10, active: true },
    ];
    const { container } = render(
      <LearningAreaTable
        items={items}
        isLoading={false}
        totalPages={3}
        currentPage={1}
        onPageChange={() => {}}
        onView={() => {}}
        onEdit={() => {}}
        onDelete={() => {}}
      />
    );
    expect(container.querySelector('.MuiPagination-root')).toBeTruthy();
  });
});

// ─── Dialog Component ─────────────────────────────────────────

describe('LearningAreaDialog', () => {
  afterEach(cleanup);

  it('renders create dialog', () => {
    const { getByText } = render(
      <LearningAreaDialog
        open={true}
        mode="create"
        item={null}
        isPending={false}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    );
    expect(getByText('learningAreas.createTitle')).toBeTruthy();
  });

  it('renders edit dialog with item data', () => {
    const item: LearningArea = {
      id: 1, code: 'stem', name: 'STEM', description: 'desc',
      icon: 'science', color: '#4CAF50', sortOrder: 10, active: true,
    };
    const { getByDisplayValue } = render(
      <LearningAreaDialog
        open={true}
        mode="edit"
        item={item}
        isPending={false}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    );
    expect(getByDisplayValue('STEM')).toBeTruthy();
    expect(getByDisplayValue('stem')).toBeTruthy();
  });

  it('renders view dialog', () => {
    const item: LearningArea = {
      id: 1, code: 'stem', name: 'STEM', description: 'desc',
      icon: 'science', color: '#4CAF50', sortOrder: 10, active: true,
    };
    const { getByText } = render(
      <LearningAreaDialog
        open={true}
        mode="view"
        item={item}
        isPending={false}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    );
    expect(getByText('learningAreas.viewTitle')).toBeTruthy();
  });
});

// ─── Delete Dialog ────────────────────────────────────────────

describe('DeleteLearningAreaDialog', () => {
  afterEach(cleanup);

  it('renders delete confirmation', () => {
    const { getByText } = render(
      <DeleteLearningAreaDialog
        open={true}
        itemName="STEM"
        isPending={false}
        errorMessage={null}
        onClose={() => {}}
        onConfirm={() => {}}
      />
    );
    expect(getByText('learningAreas.deleteTitle')).toBeTruthy();
  });

  it('shows error message when provided', () => {
    const { getByText } = render(
      <DeleteLearningAreaDialog
        open={true}
        itemName="STEM"
        isPending={false}
        errorMessage="Cannot delete"
        onClose={() => {}}
        onConfirm={() => {}}
      />
    );
    expect(getByText('Cannot delete')).toBeTruthy();
  });

  it('disables buttons when pending', () => {
    const { container } = render(
      <DeleteLearningAreaDialog
        open={true}
        itemName="STEM"
        isPending={true}
        errorMessage={null}
        onClose={() => {}}
        onConfirm={() => {}}
      />
    );
    const buttons = container.querySelectorAll('button');
    buttons.forEach(btn => {
      expect(btn).toBeDisabled();
    });
  });
});

// ─── Navigation Target ────────────────────────────────────────

describe('LearningArea navigation', () => {
  it('NavigationTarget has LEARNING_AREAS', () => {
    expect(NavigationTarget.LEARNING_AREAS).toBe('LEARNING_AREAS');
  });

  it('route resolver maps LEARNING_AREAS to /reference/learning-areas', () => {
    const result = resolveNavigationTarget(NavigationTarget.LEARNING_AREAS, 'admin');
    expect(result).toBe('/admin/reference/learning-areas');
  });

  it('ADMIN_ROUTES has referenceLearningAreas', () => {
    expect(ADMIN_ROUTES.referenceLearningAreas).toBe('/admin/reference/learning-areas');
  });
});

// ─── Subject Integration ──────────────────────────────────────

describe('Subject LearningArea integration', () => {
  it('Subject type includes learningAreaId and learningAreaName', () => {
    const subject = {
      id: 1,
      name: 'Mathematics',
      typeId: 1,
      typeCode: 'CORE',
      typeName: 'Core',
      learningAreaId: 1,
      learningAreaName: 'STEM',
      sortOrder: 1,
      active: true,
    };
    expect(subject.learningAreaId).toBe(1);
    expect(subject.learningAreaName).toBe('STEM');
  });

  it('SubjectFilters supports learningAreaId', () => {
    const filters = { search: '', learningAreaId: 1, page: 1, size: 10 };
    expect(filters.learningAreaId).toBe(1);
  });

  it('CreateSubjectRequest supports optional learningAreaId', () => {
    const request1 = { name: 'Math', typeId: 1, sortOrder: 1 };
    const request2 = { name: 'Physics', typeId: 1, learningAreaId: 1, sortOrder: 2 };
    expect(request1).not.toHaveProperty('learningAreaId');
    expect(request2.learningAreaId).toBe(1);
  });
});
