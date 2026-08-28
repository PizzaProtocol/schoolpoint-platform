import React, { useEffect, useState } from 'react';
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  MenuItem,
  Typography,
  Alert,
  CircularProgress,
  FormControlLabel,
  Checkbox,
  Divider,
  Chip,
} from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import {
  useQuestionsByActivity,
  useCreateQuestion,
  useUpdateQuestion,
} from '../../questions/hooks/useQuestions';
import { INPUT_TYPE_OPTIONS } from '../constants/activityLabels';
import type { InputType, InputQuestionContent, QuestionResponse } from '../../questions/types/Question';

interface TaskActivityEditorProps {
  open: boolean;
  lessonId: number;
  activityId: number;
  activityTitle: string;
  onClose: () => void;
}

interface TaskFormState {
  title: string;
  questionText: string;
  explanation: string;
  preamble: string;
  inputType: InputType;
  correctAnswer: string;
  caseSensitive: boolean;
}

const EMPTY_FORM: TaskFormState = {
  title: '',
  questionText: '',
  explanation: '',
  preamble: '',
  inputType: 'NUMBER',
  correctAnswer: '',
  caseSensitive: false,
};

function buildContentJson(form: TaskFormState): InputQuestionContent {
  const inputId = 'input_1';
  const contentElements = [];

  if (form.preamble) {
    contentElements.push({ type: 'TEXT' as const, value: form.preamble });
  }
  contentElements.push({ type: 'INPUT' as const, id: inputId });

  return {
    content: contentElements,
    inputs: [
      {
        id: inputId,
        inputType: form.inputType,
        correctAnswers: form.correctAnswer ? [form.correctAnswer] : [],
        caseSensitive: form.caseSensitive,
      },
    ],
  };
}

function parseContentToForm(question: QuestionResponse, activityTitle: string): TaskFormState {
  const version = question.currentVersion;
  if (!version) {
    return { ...EMPTY_FORM, title: activityTitle };
  }

  const content = version.content;
  let preamble = '';
  let inputType: InputType = 'NUMBER';
  let correctAnswer = '';
  let caseSensitive = false;

  if (content && content.inputs && content.inputs.length > 0) {
    const inputDef = content.inputs[0];
    inputType = inputDef.inputType;
    correctAnswer = inputDef.correctAnswers[0] ?? '';
    caseSensitive = inputDef.caseSensitive;

    if (content.content) {
      const textParts = content.content
        .filter((el) => el.type === 'TEXT' && el.value)
        .map((el) => el.value!);
      preamble = textParts.join('');
    }
  }

  return {
    title: version.title || activityTitle,
    questionText: version.questionText || '',
    explanation: version.explanation || '',
    preamble,
    inputType,
    correctAnswer,
    caseSensitive,
  };
}

export const TaskActivityEditor: React.FC<TaskActivityEditorProps> = ({
  open,
  lessonId,
  activityId,
  activityTitle,
  onClose,
}) => {
  const { data: questions, isLoading: loadingQuestions } = useQuestionsByActivity(lessonId, activityId);
  const createQuestion = useCreateQuestion(lessonId, activityId);
  const updateQuestion = useUpdateQuestion(lessonId, activityId);

  const existingQuestion = questions && questions.length > 0 ? questions[0] : null;

  const [form, setForm] = useState<TaskFormState>(EMPTY_FORM);
  const [initialized, setInitialized] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSubmitError(null);
      if (existingQuestion) {
        setForm(parseContentToForm(existingQuestion, activityTitle));
      } else {
        setForm({ ...EMPTY_FORM, title: activityTitle });
      }
      setInitialized(true);
    } else {
      setInitialized(false);
    }
  }, [open, existingQuestion, activityTitle]);

  const isCreateMode = !existingQuestion;
  const isSaving = createQuestion.isPending || updateQuestion.isPending;

  const handleFieldChange = (field: keyof TaskFormState, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSubmitError(null);

    const contentJson = buildContentJson(form);

    if (isCreateMode) {
      try {
        await createQuestion.mutateAsync({
          title: form.title,
          questionText: form.questionText,
          explanation: form.explanation || undefined,
          questionType: 'INPUT',
          difficultyLevel: 2,
          points: 10,
          activityId,
          content: contentJson,
        });
        onClose();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Не удалось создать задание';
        setSubmitError(message);
      }
    } else {
      const currentVersion = existingQuestion.currentVersion;
      if (!currentVersion) {
        setSubmitError('Версия вопроса не найдена');
        return;
      }

      if (currentVersion.status !== 'DRAFT') {
        setSubmitError('Только черновик можно редактировать. Используйте механизм создания новой версии.');
        return;
      }

      try {
        await updateQuestion.mutateAsync({
          questionId: existingQuestion.id,
          versionId: currentVersion.id,
          data: {
            title: form.title,
            questionText: form.questionText,
            explanation: form.explanation || undefined,
            questionType: 'INPUT',
            difficultyLevel: currentVersion.difficultyLevel,
            points: currentVersion.points,
            content: contentJson,
            expectedVersion: currentVersion.version,
          },
        });
        onClose();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Не удалось сохранить задание';
        setSubmitError(message);
      }
    }
  };

  const handleClose = () => {
    if (!isSaving) {
      onClose();
    }
  };

  const isValid = form.title.trim() && form.questionText.trim() && form.correctAnswer.trim();

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
        {isCreateMode ? 'Создать содержимое задания' : 'Редактировать содержимое задания'}
        {existingQuestion?.currentVersion && (
          <Chip
            label={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'Опубликовано' : 'Черновик'}
            size="small"
            color={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'success' : 'default'}
            variant="outlined"
          />
        )}
      </DialogTitle>

      <DialogContent>
        {loadingQuestions && !initialized ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              label="Название вопроса"
              value={form.title}
              onChange={(e) => handleFieldChange('title', e.target.value)}
              fullWidth
              required
              helperText="Отображается в списке вопросов"
            />

            <TextField
              label="Текст задания"
              value={form.questionText}
              onChange={(e) => handleFieldChange('questionText', e.target.value)}
              fullWidth
              required
              multiline
              rows={2}
              helperText="Основной текст, который видит ученик"
            />

            <Divider sx={{ my: 0.5 }} />
            <Typography variant="caption" color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Содержимое задания
            </Typography>

            <TextField
              label="Текст перед полем ответа"
              value={form.preamble}
              onChange={(e) => handleFieldChange('preamble', e.target.value)}
              fullWidth
              multiline
              rows={2}
              helperText="Например: x + 5 = 12. Ответ:"
            />

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Тип ответа"
                select
                value={form.inputType}
                onChange={(e) => handleFieldChange('inputType', e.target.value)}
                fullWidth
              >
                {INPUT_TYPE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                label="Правильный ответ"
                value={form.correctAnswer}
                onChange={(e) => handleFieldChange('correctAnswer', e.target.value)}
                fullWidth
                required
                helperText={
                  form.inputType === 'NUMBER'
                    ? 'Целое число, например: 7'
                    : form.inputType === 'DECIMAL'
                      ? 'Десятичное число, например: 7.5'
                      : 'Текстовый ответ, например: Москва'
                }
              />
            </Box>

            <FormControlLabel
              control={
                <Checkbox
                  checked={form.caseSensitive}
                  onChange={(e) => handleFieldChange('caseSensitive', e.target.checked)}
                  size="small"
                />
              }
              label="Учитывать регистр"
            />

            <Divider sx={{ my: 0.5 }} />

            <TextField
              label="Объяснение (необязательно)"
              value={form.explanation}
              onChange={(e) => handleFieldChange('explanation', e.target.value)}
              fullWidth
              multiline
              rows={2}
              helperText="Пояснение, которое ученик увидит после ответа"
            />

            {submitError && (
              <Alert severity="error" onClose={() => setSubmitError(null)}>
                {submitError}
              </Alert>
            )}
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={isSaving}>
          Отмена
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={!isValid || isSaving || loadingQuestions}
          startIcon={isSaving ? <CircularProgress size={14} color="inherit" /> : isCreateMode ? <AddIcon /> : undefined}
        >
          {isSaving ? 'Сохранение...' : isCreateMode ? 'Создать' : 'Сохранить'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default TaskActivityEditor;
