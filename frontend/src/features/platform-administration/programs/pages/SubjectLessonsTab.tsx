import { useOutletContext } from 'react-router-dom';

interface SubjectContext {
  programId: number;
  subjectId: number;
  subject: { subjectName: string; gradeLevel: number };
}

export const SubjectLessonsTab: React.FC = () => {
  const { subjectId, subject } = useOutletContext<SubjectContext>();

  return (
    <div>
      Lessons for {subject.subjectName} (grade {subject.gradeLevel})
    </div>
  );
};

export default SubjectLessonsTab;
