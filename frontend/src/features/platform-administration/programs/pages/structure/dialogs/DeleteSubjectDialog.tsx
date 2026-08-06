import { ConfirmDialog } from '../../../../../../shared/design-system/components/ConfirmDialog';
import type { ProgramGradeSubject } from '../../../types/Program';

interface DeleteSubjectDialogProps {
  subject: ProgramGradeSubject | null;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteSubjectDialog: React.FC<DeleteSubjectDialogProps> = ({
  subject,
  isPending,
  onConfirm,
  onCancel,
}) => (
  <ConfirmDialog
    open={subject != null}
    title="Удаление предмета"
    message={`Удалить предмет "${subject?.subjectName}" из этого класса?`}
    confirmLabel="Удалить"
    confirmColor="error"
    isPending={isPending}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);
