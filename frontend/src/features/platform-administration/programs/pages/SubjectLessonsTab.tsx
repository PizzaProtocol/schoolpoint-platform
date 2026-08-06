import { useOutletContext } from 'react-router-dom';
import { LessonsActivitiesWorkspace } from '../../../shared/curriculum/components/LessonsActivitiesWorkspace';

interface SubjectContext {
  programId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number };
}

export const SubjectLessonsTab: React.FC = () => {
  const { subjectId, subject } = useOutletContext<SubjectContext>();

  return (
    <LessonsActivitiesWorkspace subjectId={subjectId} subject={subject} />
  );
};

export default SubjectLessonsTab;