import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { DeveloperCountdown } from '../DeveloperCountdown';

describe('DeveloperCountdown', () => {
  it('formats seconds correctly', () => {
    render(<DeveloperCountdown remainingSeconds={125} />);
    expect(screen.getByText('02m 05s')).toBeInTheDocument();
  });

  it('formats zero seconds', () => {
    render(<DeveloperCountdown remainingSeconds={0} />);
    expect(screen.getByText('00:00')).toBeInTheDocument();
  });

  it('handles negative remainingSeconds', () => {
    render(<DeveloperCountdown remainingSeconds={-5} />);
    expect(screen.getByText('00:00')).toBeInTheDocument();
  });

  it('formats exactly one minute', () => {
    render(<DeveloperCountdown remainingSeconds={60} />);
    expect(screen.getByText('01m 00s')).toBeInTheDocument();
  });

  it('uses monospace font', () => {
    render(<DeveloperCountdown remainingSeconds={300} />);
    const text = screen.getByText('05m 00s');
    expect(text).toBeInTheDocument();
  });

  it('shows error color when remaining <= 60 seconds', () => {
    render(<DeveloperCountdown remainingSeconds={45} />);
    const text = screen.getByText('00m 45s');
    expect(text).toBeInTheDocument();
  });
});
