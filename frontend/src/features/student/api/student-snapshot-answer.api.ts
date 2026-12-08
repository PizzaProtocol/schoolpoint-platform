import { apiClient, API_ENDPOINTS } from '../../../shared/api';
import type { SnapshotAttemptResult } from '../types/SnapshotAttempt';

/**
 * API client for Snapshot Submit Flow.
 *
 * Endpoint: POST /api/v1/student/exercise-references/{exerciseReferenceId}/questions/{questionSnapshotId}/attempts
 */
export const studentSnapshotAnswerApi = {
  submitSnapshotAttempt: async (
    exerciseReferenceId: number,
    questionSnapshotId: string,
    answers: Record<string, string>,
    idempotencyKey: string,
  ): Promise<SnapshotAttemptResult> => {
    return apiClient.post<SnapshotAttemptResult>(
      API_ENDPOINTS.assessment.studentSnapshotAttempt(String(exerciseReferenceId), questionSnapshotId),
      { exerciseReferenceId, questionSnapshotId, answers, idempotencyKey },
    );
  },
};