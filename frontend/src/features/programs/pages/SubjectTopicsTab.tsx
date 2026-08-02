import { useOutletContext } from 'react-router-dom';
import { CurriculumTopicsWorkspace } from '../../../shared/curriculum/components/CurriculumTopicsWorkspace';

interface SubjectContext {
  programId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number };
}

export const SubjectTopicsTab: React.FC = () => {
  const { subjectId, subject } = useOutletContext<SubjectContext>();

  return (
    <CurriculumTopicsWorkspace subjectId={subjectId} subject={subject} />
  );
};

export default SubjectTopicsTab;