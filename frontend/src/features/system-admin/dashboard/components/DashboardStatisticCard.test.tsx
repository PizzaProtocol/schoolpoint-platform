import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DashboardStatisticCard } from './DashboardStatisticCard';

describe('DashboardStatisticCard', () => {
  it('renders the title and formatted value', () => {
    render(<DashboardStatisticCard title="Total Users" value={1250} />);
    expect(screen.getByText('Total Users')).toBeInTheDocument();
    expect(screen.getByText('1,250')).toBeInTheDocument();
  });

  it('renders 0 correctly', () => {
    render(<DashboardStatisticCard title="Schools" value={0} />);
    expect(screen.getByText('Schools')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  it('renders skeleton when loading', () => {
    const { container } = render(<DashboardStatisticCard title="Users" value={0} loading />);
    expect(screen.getByText('Users')).toBeInTheDocument();
    expect(container.querySelector('.MuiSkeleton-root')).toBeInTheDocument();
  });

  it('formats large numbers with commas', () => {
    render(<DashboardStatisticCard title="Total" value={1000000} />);
    expect(screen.getByText('1,000,000')).toBeInTheDocument();
  });
});
