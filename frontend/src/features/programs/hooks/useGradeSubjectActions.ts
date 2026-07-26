import { useUpdateGradeSubject } from './useGradeSubjects';
import { useCreateTopic, useDeleteTopic, useUpdateTopic } from './useTopics';

export function useGradeSubjectActions() {
  return {
    updateGradeSubject: useUpdateGradeSubject(),
    createTopic: useCreateTopic(),
    deleteTopic: useDeleteTopic(),
    updateTopic: useUpdateTopic(),
  };
}
