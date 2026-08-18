import { describe, it, expect, vi } from 'vitest';

vi.mock('@/features/content-studio/dashboard/api/dashboard.api', () => ({
  dashboardApi: { topicsByStatus: vi.fn(() => Promise.resolve('MOCKED-ALIAS')) },
}));

import { dashboardApi } from '@/features/content-studio/dashboard/api/dashboard.api';

describe('alias mock probe', () => {
  it('mocked via alias', async () => {
    const result = await dashboardApi.topicsByStatus(1, 'DRAFT');
    expect(result).toBe('MOCKED-ALIAS');
  });
});