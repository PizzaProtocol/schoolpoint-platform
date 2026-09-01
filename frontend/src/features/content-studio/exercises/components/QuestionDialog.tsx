import { useState, useEffect, useCallback } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, MenuItem, Box, Typography, Alert,
  CircularProgress, IconButton, Divider, Chip, Slider,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { useCreateQuestion, useUpdateQuestion, useQuestion } from '../../questions/hooks/useQuestions';
import { QUESTION_TYPE_LABELS } from '../../activities/constants/activityLabels';
import { INPUT_TYPE_OPTIONS } from '../../activities/constants/activityLabels';
import type {
  QuestionType, QuestionResponse, InputQuestionContent,
  InputType, CreateQuestionRequest, UpdateQuestionRequest,
} from '../../questions/types/Question';

const CHOICE_TYPES: ReadonlySet<QuestionType> = new Set([
  'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE',
]);

interface OptionDraft {
  key: string;
  text: string;
  correct: boolean;
}

interface QuestionFormState {
  title: string;
  questionText: string;
  explanation: string;
  questionType: QuestionType;
  difficultyLevel: number;
  points: number;
  options: OptionDraft[];
  inputType: InputType;
  preamble: string;
  inputCorrectAnswer: string;
  inputCaseSensitive: boolean;
}

function createEmptyForm(): QuestionFormState {
  return {
    title: '',
    questionText: '',
    explanation: '',
    questionType: 'SINGLE_CHOICE',
    difficultyLevel: 2,
    points: 10,
    options: [
      { key: 'opt_1', text: '', correct: true },
      { key: 'opt_2', text: '', correct: false },
    ],
    inputType: 'NUMBER',
    preamble: '',
    inputCorrectAnswer: '',
    inputCaseSensitive: false,
  };
}

function buildInputContentJson(
  preamble: string,
  inputType: InputType,
  correctAnswer: string,
  caseSensitive: boolean,
): InputQuestionContent {
  const inputId = 'input_1';
  const contentElements = [];
  if (preamble) {
    contentElements.push({ type: 'TEXT' as const, value: preamble });
  }
  contentElements.push({ type: 'INPUT' as const, id: inputId });
  return {
    content: contentElements,
    inputs: [{
      id: inputId,
      inputType,
      correctAnswers: correctAnswer ? [correctAnswer] : [],
      caseSensitive,
    }],
  };
}

function parseQuestionToForm(q: QuestionResponse): QuestionFormState {
  const v = q.currentVersion;
  if (!v) return createEmptyForm();

  const isChoiceType = CHOICE_TYPES.has(v.questionType as QuestionType);
  const isInput = v.questionType === 'INPUT';

  let options: OptionDraft[] = [];
  if (isChoiceType && v.options.length > 0) {
    options = v.options.map((o, i) => ({
      key: o.id || `opt_${i}`,
      text: o.text,
      correct: o.correct,
    }));
  } else if (isChoiceType) {
    options = [
      { key: 'opt_1', text: '', correct: true },
      { key: 'opt_2', text: '', correct: false },
    ];
  }

  let preamble = '';
  let inputType: InputType = 'NUMBER';
  let inputCorrectAnswer = '';
  let inputCaseSensitive = false;

  if (isInput && v.content) {
    inputType = v.content.inputs[0]?.inputType ?? 'NUMBER';
    inputCorrectAnswer = v.content.inputs[0]?.correctAnswers[0] ?? '';
    inputCaseSensitive = v.content.inputs[0]?.caseSensitive ?? false;
    if (v.content.content) {
      preamble = v.content.content
        .filter((el) => el.type === 'TEXT' && el.value)
        .map((el) => el.value!)
        .join('');
    }
  }

  return {
    title: v.title,
    questionText: v.questionText,
    explanation: v.explanation || '',
    questionType: v.questionType as QuestionType,
    difficultyLevel: v.difficultyLevel,
    points: v.points,
    options,
    inputType,
    preamble,
    inputCorrectAnswer,
    inputCaseSensitive,
  };
}

interface QuestionDialogProps {
  open: boolean;
  exerciseId: number;
  questionId: string | null;
  onClose: () => void;
}

export const QuestionDialog: React.FC<QuestionDialogProps> = ({
  open,
  exerciseId,
  questionId,
  onClose,
}) => {
  const isEditMode = questionId != null;

  const { data: existingQuestion, isLoading: loadingQuestion } = useQuestion(
    isEditMode ? questionId : null,
  );

  const createQuestion = useCreateQuestion(exerciseId);
  const updateQuestion = useUpdateQuestion(exerciseId);

  const [form, setForm] = useState<QuestionFormState>(createEmptyForm);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSubmitError(null);
      return;
    }
    setSubmitError(null);
    if (isEditMode && existingQuestion) {
      setForm(parseQuestionToForm(existingQuestion));
    } else if (!isEditMode) {
      setForm(createEmptyForm());
    }
  }, [open, isEditMode, existingQuestion]);

  const isSaving = createQuestion.isPending || updateQuestion.isPending;
  const showOptions = CHOICE_TYPES.has(form.questionType);
  const showInput = form.questionType === 'INPUT';

  const handleFieldChange = useCallback((field: keyof QuestionFormState, value: unknown) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleAddOption = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      options: [...prev.options, { key: `opt_${Date.now()}`, text: '', correct: false }],
    }));
  }, []);

  const handleRemoveOption = useCallback((key: string) => {
    setForm((prev) => ({
      ...prev,
      options: prev.options.filter((o) => o.key !== key),
    }));
  }, []);

  const handleOptionChange = useCallback((key: string, field: 'text' | 'correct', value: string | boolean) => {
    setForm((prev) => ({
      ...prev,
      options: prev.options.map((o) => o.key === key ? { ...o, [field]: value } : o),
    }));
  }, []);

  const handleSave = useCallback(async () => {
    setSubmitError(null);

    if (showOptions) {
      const validOptions = form.options.filter((o) => o.text.trim());
      if (validOptions.length < 2) {
        setSubmitError('Добавьте минимум 2 варианта ответа');
        return;
      }
      if (!validOptions.some((o) => o.correct)) {
        setSubmitError('Отметьте хотя бы один правильный вариант');
        return;
      }
    }

    const commonData = {
      title: form.title.trim(),
      questionText: form.questionText.trim(),
      explanation: form.explanation.trim() || undefined,
      questionType: form.questionType,
      difficultyLevel: form.difficultyLevel,
      points: form.points,
    };

    if (showInput) {
      const contentJson = buildInputContentJson(
        form.preamble,
        form.inputType,
        form.inputCorrectAnswer,
        form.inputCaseSensitive,
      );
      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') {
          setSubmitError('Только черновик можно редактировать');
          return;
        }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: {
              ...commonData,
              options: [],
              content: contentJson,
              expectedVersion: cv.version,
            } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения');
        }
      } else {
        try {
          await createQuestion.mutateAsync({
            ...commonData,
            exerciseId,
            options: [],
            content: contentJson,
          } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка создания');
        }
      }
    } else if (showOptions) {
      const optionsPayload = form.options
        .filter((o) => o.text.trim())
        .map((o, i) => ({ text: o.text.trim(), correct: o.correct, orderNumber: i + 1 }));

      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') {
          setSubmitError('Только черновик можно редактировать');
          return;
        }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: {
              ...commonData,
              options: optionsPayload,
              expectedVersion: cv.version,
            } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения');
        }
      } else {
        try {
          await createQuestion.mutateAsync({
            ...commonData,
            exerciseId,
            options: optionsPayload,
          } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка создания');
        }
      }
    } else {
      if (isEditMode && existingQuestion?.currentVersion) {
        const cv = existingQuestion.currentVersion;
        if (cv.status !== 'DRAFT') {
          setSubmitError('Только черновик можно редактировать');
          return;
        }
        try {
          await updateQuestion.mutateAsync({
            questionId: existingQuestion.id,
            versionId: cv.id,
            data: {
              ...commonData,
              options: [],
              expectedVersion: cv.version,
            } as UpdateQuestionRequest,
          });
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка сохранения');
        }
      } else {
        try {
          await createQuestion.mutateAsync({
            ...commonData,
            exerciseId,
            options: [],
          } as CreateQuestionRequest);
          onClose();
        } catch (err: unknown) {
          setSubmitError(err instanceof Error ? err.message : 'Ошибка создания');
        }
      }
    }
  }, [form, showOptions, showInput, isEditMode, existingQuestion, exerciseId, createQuestion, updateQuestion, onClose]);

  const handleClose = useCallback(() => {
    if (!isSaving) onClose();
  }, [isSaving, onClose]);

  const isValid = form.title.trim().length > 0
    && form.questionText.trim().length > 0
    && form.points > 0;

  const isLoading = isEditMode && loadingQuestion;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 1 }}>
        {isEditMode ? 'Редактировать вопрос' : 'Новый вопрос'}
        {isEditMode && existingQuestion?.currentVersion && (
          <Chip
            label={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'Опубликовано' : 'Черновик'}
            size="small"
            color={existingQuestion.currentVersion.status === 'PUBLISHED' ? 'success' : 'default'}
            variant="outlined"
          />
        )}
      </DialogTitle>

      <DialogContent>
        {isLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
            <TextField
              label="Название"
              value={form.title}
              onChange={(e) => handleFieldChange('title', e.target.value)}
              fullWidth
              required
            />

            <TextField
              label="Текст вопроса"
              value={form.questionText}
              onChange={(e) => handleFieldChange('questionText', e.target.value)}
              fullWidth
              required
              multiline
              rows={3}
            />

            <TextField
              label="Тип вопроса"
              select
              value={form.questionType}
              onChange={(e) => handleFieldChange('questionType', e.target.value)}
              fullWidth
            >
              {Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </TextField>

            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Баллы"
                type="number"
                value={form.points}
                onChange={(e) => handleFieldChange('points', Math.max(1, Number(e.target.value)))}
                fullWidth
                inputProps={{ min: 1 }}
              />
              <Box sx={{ flex: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                  Сложность: {form.difficultyLevel}
                </Typography>
                <Slider
                  value={form.difficultyLevel}
                  onChange={(_, v) => handleFieldChange('difficultyLevel', v as number)}
                  min={1}
                  max={5}
                  step={1}
                  marks
                  size="small"
                />
              </Box>
            </Box>

            <Divider sx={{ my: 0.5 }} />

            {showOptions && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography variant="caption" color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Варианты ответа
                </Typography>
                {form.options.map((opt, idx) => (
                  <Box key={opt.key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ minWidth: 20 }}>
                      {idx + 1}.
                    </Typography>
                    <TextField
                      value={opt.text}
                      onChange={(e) => handleOptionChange(opt.key, 'text', e.target.value)}
                      placeholder={`Вариант ${idx + 1}`}
                      fullWidth
                      size="small"
                    />
                    <Button
                      size="small"
                      variant={opt.correct ? 'contained' : 'outlined'}
                      color={opt.correct ? 'success' : 'inherit'}
                      onClick={() => handleOptionChange(opt.key, 'correct', !opt.correct)}
                      sx={{ minWidth: 80, textTransform: 'none' }}
                    >
                      {opt.correct ? 'Верно' : 'Неверно'}
                    </Button>
                    {form.options.length > 2 && (
                      <IconButton size="small" color="error" onClick={() => handleRemoveOption(opt.key)}>
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    )}
                  </Box>
                ))}
                <Button
                  size="small"
                  startIcon={<AddIcon />}
                  onClick={handleAddOption}
                  sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
                >
                  Добавить вариант
                </Button>
              </Box>
            )}

            {showInput && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <Typography variant="caption" color="text.disabled" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  Содержимое (поле ввода)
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
                      <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    label="Правильный ответ"
                    value={form.inputCorrectAnswer}
                    onChange={(e) => handleFieldChange('inputCorrectAnswer', e.target.value)}
                    fullWidth
                    required
                  />
                </Box>
              </Box>
            )}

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
        <Button onClick={handleClose} disabled={isSaving}>Отмена</Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={!isValid || isSaving || isLoading}
          startIcon={isSaving ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          {isSaving ? 'Сохранение...' : isEditMode ? 'Сохранить' : 'Создать'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default QuestionDialog;
