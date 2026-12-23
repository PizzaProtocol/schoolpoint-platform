import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../../../shared/api/client/ApiClient';
import { dashboardApi } from './dashboard.api';

describe('dashboardApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests selected subject aggregates from GET /api/v1/program-grade-subjects/{id}', async () => {
    const payload = {
      id: 42,
      programGradeId: 2,
      programId: 1,
      gradeLevelId: 5,
      gradeLevelName: '5 класс',
      gradeLevel: 5,
      subjectId: 3,
      subjectName: 'Математика',
      sortOrder: 1,
      active: true,
      lessonsActualTotal: 3,
      lessonsPlannedTotal: 10,
    };
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(payload);

    await expect(dashboardApi.programGradeSubjectProgress(42)).resolves.toEqual(payload);
    expect(getSpy).toHaveBeenCalledWith('/api/v1/program-grade-subjects/42');
  });

  it('keeps program progress fallback endpoint', async () => {
    const payload = {
      id: 1,
      title: 'Основная программа',
      lessonsActualTotal: 12,
      lessonsPlannedTotal: 25,
    };
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue(payload);

    await expect(dashboardApi.programLessonProgress(1)).resolves.toEqual(payload);
    expect(getSpy).toHaveBeenCalledWith('/api/v1/programs/1');
  });
});
