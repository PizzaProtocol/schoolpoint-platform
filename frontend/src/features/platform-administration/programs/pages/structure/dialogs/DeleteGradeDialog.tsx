import { ConfirmDialog } from '../../../../../../shared/design-system/components/ConfirmDialog';
import type { ProgramGradeStructure } from '../../../types/Program';

interface DeleteGradeDialogProps {
  grade: ProgramGradeStructure | null;
  isPending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const DeleteGradeDialog: React.FC<DeleteGradeDialogProps> = ({
  grade,
  isPending,
  onConfirm,
  onCancel,
}) => (
  <ConfirmDialog
    open={grade != null}
    title="Удаление класса"
    message={`Удалить класс "${grade?.gradeLevel} — ${grade?.gradeLevelName}" из программы?`}
    confirmLabel="Удалить"
    confirmColor="error"
    isPending={isPending}
    onConfirm={onConfirm}
    onCancel={onCancel}
  />
);
