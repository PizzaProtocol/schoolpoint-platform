import { useState } from 'react';
import { Box, Collapse } from '@mui/material';
import { GradeSubjectHeader } from './GradeSubjectHeader';
import { GradeSubjectMenu } from './GradeSubjectMenu';
import { GradeSubjectTopics } from './GradeSubjectTopics';
import { GradeSubjectForm, type EditGradeSubjectPayload } from './GradeSubjectForm';
import { TopicForm } from './TopicForm';
import { useGradeSubjectActions } from '../hooks/useGradeSubjectActions';
import type { GradeSubject } from '../types/GradeSubject';
import type { Topic, CreateTopicRequest } from '../types/Topic';

interface GradeSubjectNodeProps {
  gradeSubject: GradeSubject;
  onDelete: (id: number) => void;
  isDeleting?: boolean;
}

export const GradeSubjectNode: React.FC<GradeSubjectNodeProps> = ({ gradeSubject, onDelete, isDeleting }) => {
  const [expanded, setExpanded] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [gsEditOpen, setGsEditOpen] = useState(false);
  const [topicFormOpen, setTopicFormOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);

  const actions = useGradeSubjectActions();

  const handleCreateTopic = (data: CreateTopicRequest) => {
    actions.createTopic.mutate(data, {
      onSuccess: () => setTopicFormOpen(false),
    });
  };

  const handleUpdateTopic = (data: Partial<CreateTopicRequest>) => {
    if (!editingTopic) return;
    actions.updateTopic.mutate({ id: editingTopic.id, data }, {
      onSuccess: () => setEditingTopic(null),
    });
  };

  const handleDeleteTopic = (id: number) => {
    actions.deleteTopic.mutate(id);
  };

  const handleEdit = (data: EditGradeSubjectPayload) => {
    actions.updateGradeSubject.mutate({ id: gradeSubject.id, data }, {
      onSuccess: () => setGsEditOpen(false),
    });
  };

  return (
    <Box>
      <GradeSubjectHeader
        gradeSubject={gradeSubject}
        expanded={expanded}
        disabled={isDeleting}
        onToggle={() => setExpanded((p) => !p)}
        onMenuOpen={(e) => setMenuAnchor(e.currentTarget)}
      />

      <GradeSubjectMenu
        anchorEl={menuAnchor}
        isDeleting={isDeleting}
        onClose={() => setMenuAnchor(null)}
        onEdit={() => { setMenuAnchor(null); setGsEditOpen(true); }}
        onAddTopic={() => { setMenuAnchor(null); setTopicFormOpen(true); }}
        onDelete={() => { setMenuAnchor(null); onDelete(gradeSubject.id); }}
      />

      <Collapse in={expanded}>
        <Box sx={{ ml: 1, borderLeft: '2px solid', borderColor: 'divider', pl: 1 }}>
          <GradeSubjectTopics
            gradeSubjectId={gradeSubject.id}
            expanded={expanded}
            onEditTopic={setEditingTopic}
            onDeleteTopic={handleDeleteTopic}
            isDeletingTopic={actions.deleteTopic.isPending}
          />
        </Box>
      </Collapse>

      <GradeSubjectForm
        open={gsEditOpen}
        mode="edit"
        gradeSubject={gradeSubject}
        isPending={actions.updateGradeSubject.isPending}
        onClose={() => setGsEditOpen(false)}
        onSubmit={handleEdit}
      />

      <TopicForm
        open={topicFormOpen}
        isPending={actions.createTopic.isPending}
        onClose={() => setTopicFormOpen(false)}
        onSubmit={(data) => handleCreateTopic({ ...data, gradeSubjectId: gradeSubject.id })}
      />

      {editingTopic && (
        <TopicForm
          open={!!editingTopic}
          isPending={actions.updateTopic.isPending}
          onClose={() => setEditingTopic(null)}
          onSubmit={handleUpdateTopic}
        />
      )}
    </Box>
  );
};
