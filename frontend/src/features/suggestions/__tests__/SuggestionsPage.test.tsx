import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import SuggestionsPage from '../pages/SuggestionsPage';

const theme = createTheme();

const mockMutateAsync = vi.fn().mockResolvedValue(undefined);

vi.mock('../hooks/useTopicProposals', () => ({
  useMyTopicProposals: vi.fn(),
  useAllTopicProposals: vi.fn(),
  useApproveTopicProposal: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
  useRejectTopicProposal: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
  useCancelTopicProposal: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock('../../../shared/rbac/hooks/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: (code: string) =>
      code === 'TOPIC_PROPOSAL_VIEW_OWN' || code === 'TOPIC_PROPOSAL_APPROVE' || code === 'TOPIC_PROPOSAL_REJECT',
  }),
}));

vi.mock('../components/RejectProposalDialog', () => ({
  RejectProposalDialog: ({ open, onClose }: { open: boolean; onClose: () => void }) =>
    open ? (
      <div data-testid="reject-dialog">
        <button onClick={onClose}>Close Reject</button>
      </div>
    ) : null,
}));

import {
  useMyTopicProposals,
  useAllTopicProposals,
} from '../hooks/useTopicProposals';

const mockUseMyTopicProposals = vi.mocked(useMyTopicProposals);
const mockUseAllTopicProposals = vi.mocked(useAllTopicProposals);

function wrapper({ children }: { children: React.ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider theme={theme}>{children}</ThemeProvider>
      </QueryClientProvider>
    </MemoryRouter>
  );
}

const sampleProposals = [
  {
    id: 1,
    programId: 10,
    programTitle: 'Программа 10 класс',
    programGradeSubjectId: 50,
    subjectName: 'Математика',
    gradeLevel: 10,
    title: 'Квадратные уравнения',
    description: 'Тема про квадратные уравнения',
    reason: 'Нужно для ЕГЭ',
    status: 'PENDING' as const,
    createdBy: 100,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const emptyPage = {
  content: [] as never[],
  totalElements: 0,
  totalPages: 0,
  page: 0,
  size: 20,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('SuggestionsPage', () => {
  it('renders page title and tabs', () => {
    mockUseMyTopicProposals.mockReturnValue({ data: emptyPage, isLoading: false } as never);
    mockUseAllTopicProposals.mockReturnValue({ data: emptyPage, isLoading: false } as never);

    render(<SuggestionsPage />, { wrapper });

    expect(screen.getByText('Предложения тем')).toBeInTheDocument();
    expect(screen.getByText('На проверке')).toBeInTheDocument();
  });

  it('shows loading spinner', () => {
    mockUseMyTopicProposals.mockReturnValue({ data: undefined, isLoading: true } as never);
    mockUseAllTopicProposals.mockReturnValue({ data: undefined, isLoading: true } as never);

    render(<SuggestionsPage />, { wrapper });

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders proposals in table', () => {
    mockUseMyTopicProposals.mockReturnValue({
      data: { ...emptyPage, content: sampleProposals },
      isLoading: false,
    } as never);
    mockUseAllTopicProposals.mockReturnValue({ data: emptyPage, isLoading: false } as never);

    render(<SuggestionsPage />, { wrapper });

    expect(screen.getByText('Квадратные уравнения')).toBeInTheDocument();
    expect(screen.getByText('Математика · 10 класс')).toBeInTheDocument();
  });

  it('shows empty message when no proposals', () => {
    mockUseMyTopicProposals.mockReturnValue({ data: emptyPage, isLoading: false } as never);
    mockUseAllTopicProposals.mockReturnValue({ data: emptyPage, isLoading: false } as never);

    render(<SuggestionsPage />, { wrapper });

    expect(screen.getByText('Нет предложений тем')).toBeInTheDocument();
  });
});
