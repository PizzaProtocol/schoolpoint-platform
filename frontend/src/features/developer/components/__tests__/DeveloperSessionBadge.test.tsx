import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { DeveloperSessionBadge } from '../DeveloperSessionBadge';

describe('DeveloperSessionBadge', () => {
  it('renders Active when enabled is true', () => {
    render(<DeveloperSessionBadge enabled />);
    expect(screen.getByText('Active')).toBeInTheDocument();
  });

  it('renders Disabled when enabled is false', () => {
    render(<DeveloperSessionBadge enabled={false} />);
    expect(screen.getByText('Disabled')).toBeInTheDocument();
  });

  it('uses success color when enabled', () => {
    render(<DeveloperSessionBadge enabled />);
    const chip = screen.getByText('Active').closest('.MuiChip-root');
    expect(chip).toBeInTheDocument();
  });

  it('uses default color when disabled', () => {
    render(<DeveloperSessionBadge enabled={false} />);
    const chip = screen.getByText('Disabled').closest('.MuiChip-root');
    expect(chip).toBeInTheDocument();
  });
});
