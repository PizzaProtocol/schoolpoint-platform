import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { studentSnapshotAnswerApi } from '../api/student-snapshot-answer.api';

export interface SubmitSnapshotAnswerRequest {
  exerciseReferenceId: number;
  questionSnapshotId: string;
  answers: Record<string, string>;
  idempotencyKey: string;
}

/**
 * Snapshot Submit mutation with a per-card idempotency key.
 *
 * One key identifies ONE intentional answer:
 * - network retries of the same mutation reuse the same key;
 * - a successful submit rotates the key, so the next intentional answer is a new operation.
 */
export const useSubmitSnapshotAnswer = () => {
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());
  const idempotencyKeyRef = useRef(idempotencyKey);

  const rotateIdempotencyKey = () => {
    const nextKey = crypto.randomUUID();
    idempotencyKeyRef.current = nextKey;
    setIdempotencyKey(nextKey);
    return nextKey;
  };

  const mutation = useMutation({
    mutationFn: (data: SubmitSnapshotAnswerRequest) =>
      studentSnapshotAnswerApi.submitSnapshotAttempt(
        data.exerciseReferenceId,
        data.questionSnapshotId,
        data.answers,
        data.idempotencyKey,
      ),
    onSuccess: () => {
      rotateIdempotencyKey();
    },
    onError: () => {
      // Keep the same key so a retry is recognised as the same operation.
    },
  });

  const submitSnapshotAttempt = (
    data: Omit<SubmitSnapshotAnswerRequest, 'idempotencyKey'>,
    options?: { freshKey?: boolean },
  ) => {
    const key = options?.freshKey ? rotateIdempotencyKey() : idempotencyKeyRef.current;
    return mutation.mutateAsync({ ...data, idempotencyKey: key });
  };

  const resetIdempotencyKey = () => rotateIdempotencyKey();

  return {
    ...mutation,
    submitSnapshotAttempt,
    idempotencyKey,
    resetIdempotencyKey,
  };
};
