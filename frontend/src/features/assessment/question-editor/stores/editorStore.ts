import { create } from 'zustand';
import type { UUID, QuestionVersion } from '../../shared/model';
import { QuestionType, ContentScope } from '../../core/enums';
import type { DifficultyLevel } from '../../core/enums';
import { cleanupRegistry } from '../../../../shared/core/cleanupRegistry';

export type EditorTab = 'general' | 'answers' | 'preview' | 'history';

interface EditorState {
  questionId: UUID | null;
  versionId: UUID | null;
  activeTab: EditorTab;
  isDirty: boolean;
  saveStatus: 'saved' | 'saving' | 'unsaved' | 'error';

  /* Form data */
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: DifficultyLevel;
  points: number;
  xpReward: number | null;
  contentScope: ContentScope;
  activityId: number | null;

  /* Actions */
  setActiveTab: (tab: EditorTab) => void;
  setDirty: (dirty: boolean) => void;
  setSaveStatus: (status: 'saved' | 'saving' | 'unsaved' | 'error') => void;
  loadFromVersion: (questionId: UUID, version: QuestionVersion) => void;
  updateField: <K extends keyof Pick<EditorState, 'title' | 'questionText' | 'explanation' | 'questionType' | 'difficultyLevel' | 'points' | 'xpReward' | 'contentScope' | 'activityId'>>(key: K, value: EditorState[K]) => void;
  reset: () => void;
}

const INITIAL: Partial<EditorState> = {
  questionId: null,
  versionId: null,
  activeTab: 'general',
  isDirty: false,
  saveStatus: 'saved',
  title: '',
  questionText: '',
  explanation: '',
  questionType: QuestionType.SINGLE_CHOICE,
  difficultyLevel: 3 as DifficultyLevel,
  points: 10,
  xpReward: null,
  contentScope: ContentScope.SCHOOL,
  activityId: null,
};

export const useEditorStore = create<EditorState>((set) => ({
  ...INITIAL as EditorState,

  setActiveTab: (tab) => set({ activeTab: tab }),

  setDirty: (dirty) => set({ isDirty: dirty }),

  setSaveStatus: (status) => set({ saveStatus: status }),

  loadFromVersion: (questionId, version) => set({
    questionId,
    versionId: version.id,
    title: version.title,
    questionText: version.questionText,
    explanation: version.explanation ?? '',
    questionType: version.questionType,
    difficultyLevel: version.difficultyLevel,
    points: version.points,
    xpReward: version.xpReward,
    contentScope: version.contentScope,
    isDirty: false,
    saveStatus: 'saved',
    activeTab: 'general',
  }),

  updateField: (key, value) => set({ [key]: value, isDirty: true, saveStatus: 'unsaved' } as Partial<EditorState>),

  reset: () => set(INITIAL as EditorState),
}));

cleanupRegistry.register(() => {
  useEditorStore.getState().reset();
});
