import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import {
  Box, Button, CircularProgress, FormControl, IconButton, InputLabel, MenuItem,
  Paper, Select, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { Delete as DeleteIcon, DragIndicator as DragIndicatorIcon } from '@mui/icons-material';
import {
  DndContext, DragOverlay, PointerSensor, useSensor, useSensors, useDraggable,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { QuestionType, QuestionVersion, DifficultyLevel, UUID, CreateQuestionRequest } from '../types/question';
import { LocationSelector } from './LocationSelector';
import type { LocationValue } from './LocationSelector';

/* ─── Internal form model ─────────────────────────────────────────── */

interface QuestionOptionForm {
  localId: string;
  text: string;
  correct: boolean;
}

type ValidationErrorCode =
  | 'titleRequired'
  | 'textRequired'
  | 'tfOptionsCount'
  | 'optionsTextRequired'
  | 'minOptions'
  | 'singleCorrect'
  | 'multipleCorrect'
  | 'orderError';

interface ValidationErrors {
  title?: ValidationErrorCode;
  questionText?: ValidationErrorCode;
  options?: ValidationErrorCode;
}

const createLocalId = () => {
  try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
};

interface CreateOptionParams {
  text?: string;
  correct?: boolean;
}

function createOption(params: CreateOptionParams = {}): QuestionOptionForm {
  return { localId: createLocalId(), text: params.text ?? '', correct: params.correct ?? false };
}

const ERROR_KEYS = {
  titleRequired: 'questions.validationTitleRequired',
  textRequired: 'questions.validationTextRequired',
  tfOptionsCount: 'questions.validationTfOptionsCount',
  optionsTextRequired: 'questions.validationOptionsTextRequired',
  minOptions: 'questions.validationMinOptions',
  singleCorrect: 'questions.validationSingleCorrect',
  multipleCorrect: 'questions.validationMultipleCorrect',
  orderError: 'questions.validationOrderError',
} as const satisfies Record<ValidationErrorCode, string>;

/* ─── Pure helpers ────────────────────────────────────────────────── */

function reorderOptions(
  items: QuestionOptionForm[],
  activeLocalId: string,
  overLocalId: string,
): QuestionOptionForm[] {
  const oldIdx = items.findIndex(o => o.localId === activeLocalId);
  if (oldIdx === -1) return items;
  const newIdx = items.findIndex(o => o.localId === overLocalId);
  if (newIdx === -1 || oldIdx === newIdx) return items;
  const next = [...items];
  const [moved] = next.splice(oldIdx, 1);
  next.splice(Math.min(newIdx, next.length), 0, moved);
  return next;
}

function validateForm(
  options: QuestionOptionForm[],
  questionType: QuestionType,
  title: string,
  questionText: string,
): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!title.trim()) errors.title = 'titleRequired';
  if (!questionText.trim()) errors.questionText = 'textRequired';
  if (questionType === 'SHORT_TEXT' || questionType === 'NUMBER') return errors;

  if (questionType === 'TRUE_FALSE') {
    if (options.length !== 2) errors.options = 'tfOptionsCount';
    else if (options.some(o => !o.text.trim())) errors.options = 'optionsTextRequired';
    return errors;
  }

  if (options.length < 2) errors.options = 'minOptions';
  if (options.some(o => !o.text.trim())) errors.options = 'optionsTextRequired';
  const correctCount = options.filter(o => o.correct).length;
  if (questionType === 'SINGLE_CHOICE' && correctCount !== 1) errors.options = 'singleCorrect';
  if (questionType === 'MULTIPLE_CHOICE' && correctCount < 1) errors.options = 'multipleCorrect';
  return errors;
}

/* ─── Constants ───────────────────────────────────────────────────── */

interface QuestionFormProps {
  initialData?: QuestionVersion;
  isPending: boolean;
  onSubmit: (data: CreateQuestionRequest) => void;
  onCancel: () => void;
  submitLabel?: string;
}

const QUESTION_TYPES: { value: QuestionType; labelKey: string }[] = [
  { value: 'SINGLE_CHOICE', labelKey: 'questions.typeSingle' },
  { value: 'MULTIPLE_CHOICE', labelKey: 'questions.typeMultiple' },
  { value: 'TRUE_FALSE', labelKey: 'questions.typeTrueFalse' },
  { value: 'SHORT_TEXT', labelKey: 'questions.typeShortText' },
  { value: 'NUMBER', labelKey: 'questions.typeNumber' },
] as const;

const MAX_OPTIONS = 10;

function initOptions(questionType: QuestionType): QuestionOptionForm[] {
  if (questionType === 'TRUE_FALSE') {
    return [createOption({ text: 'True', correct: true }), createOption({ text: 'False' })];
  }
  if (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE') {
    return Array.from({ length: 4 }, () => createOption());
  }
  return [];
}

/* ─── Component ───────────────────────────────────────────────────── */

export const QuestionForm: React.FC<QuestionFormProps> = ({
  initialData, isPending, onSubmit, onCancel, submitLabel,
}) => {
  const { t } = useTranslation();

  const [title, setTitle] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [explanation, setExplanation] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType>('SINGLE_CHOICE');
  const [difficultyLevel, setDifficultyLevel] = useState<DifficultyLevel>(3);
  const [location, setLocation] = useState<LocationValue>({ subjectId: null, topicId: null, chapterId: null });
  const [points, setPoints] = useState<number>(10);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [options, setOptions] = useState<QuestionOptionForm[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [locationErrors, setLocationErrors] = useState<{ subject?: string; topic?: string; chapter?: string }>({});
  const formKeyRef = useRef<UUID | undefined>(undefined);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  /* ── Initialization ─────────────────────────────────────────────── */

  useEffect(() => {
    if (!initialData) {
      formKeyRef.current = undefined;
      return;
    }
    if (initialData.id === formKeyRef.current) return;
    formKeyRef.current = initialData.id;
    setTitle(initialData.title);
    setQuestionText(initialData.questionText);
    setExplanation(initialData.explanation ?? '');
    setQuestionType(initialData.questionType);
    setDifficultyLevel(initialData.difficultyLevel);
    setLocation({
      subjectId: initialData.subjectId,
      topicId: initialData.topicId,
      chapterId: initialData.chapterId,
    });
    setPoints(initialData.points);
    setOptions(initialData.options.map(o => createOption({ text: o.text, correct: o.correct })));
    setActiveDragId(null);
    setSubmitError(null);
    setLocationErrors({});
  }, [initialData]);

  /* ── Reset on type change (only for new questions) ──────────────── */

  useEffect(() => {
    if (initialData) return;
    setOptions(initOptions(questionType));
    setSubmitError(null);
  }, [questionType, initialData]);

  /* ── optionMap for quick lookups ────────────────────────────────── */

  const optionMap = useMemo(() => {
    const map = new Map<string, QuestionOptionForm>();
    for (const o of options) map.set(o.localId, o);
    return map;
  }, [options]);

  /* ── Callbacks ──────────────────────────────────────────────────── */

  const handleOptionTextChange = useCallback((localId: string, value: string) => {
    setOptions(prev => prev.map(o => o.localId === localId ? { ...o, text: value } : o));
    setSubmitError(null);
  }, []);

  const addOption = useCallback(() => {
    setOptions(prev => prev.length >= MAX_OPTIONS ? prev : [...prev, createOption()]);
  }, []);

  const handleRemoveOption = useCallback((localId: string) => {
    if (questionType === 'TRUE_FALSE') return;
    setOptions(prev => {
      const removed = prev.find(o => o.localId === localId);
      if (!removed) return prev;
      const filtered = prev.filter(o => o.localId !== localId);
      if (removed.correct && questionType === 'SINGLE_CHOICE') {
        return filtered.map(o => ({ ...o, correct: false }));
      }
      return filtered;
    });
  }, [questionType]);

  const handleSwitchChange = useCallback((localId: string) => {
    if (questionType === 'SINGLE_CHOICE') {
      setOptions(prev => prev.map(o => ({ ...o, correct: o.localId === localId })));
    } else {
      setOptions(prev => prev.map(o => o.localId === localId ? { ...o, correct: !o.correct } : o));
    }
  }, [questionType]);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  }, []);

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over) return;
    setOptions(prev => reorderOptions(prev, String(active.id), String(over.id)));
  }, []);

  /* ── Validation ─────────────────────────────────────────────────── */

  const validationErrors = useMemo(
    () => validateForm(options, questionType, title, questionText),
    [options, questionType, title, questionText],
  );

  const hasValidationErrors = useMemo(() => {
    for (const v of Object.values(validationErrors)) if (v) return true;
    return false;
  }, [validationErrors]);

  const firstErrorKey = useMemo((): ValidationErrorCode | null => {
    return (Object.keys(validationErrors) as ValidationErrorCode[])[0] ?? null;
  }, [validationErrors]);

  const hasOptions = questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE' || questionType === 'TRUE_FALSE';
  const showOptions = questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE';

  const isValid = !hasValidationErrors && location.subjectId !== null && location.topicId !== null && location.chapterId !== null && points > 0;

  const draggedOption = activeDragId ? (optionMap.get(activeDragId) ?? null) : null;

  const errorText = (code: ValidationErrorCode | undefined) =>
    code ? t(ERROR_KEYS[code]) : undefined;

  /* ── Submit ─────────────────────────────────────────────────────── */

  const handleSubmit = useCallback(() => {
    const errs: { subject?: string; topic?: string; chapter?: string } = {};
    if (!location.subjectId) errs.subject = t('questions.subjectRequired');
    if (!location.topicId) errs.topic = t('questions.topicRequired');
    if (!location.chapterId) errs.chapter = t('questions.chapterRequired');
    if (errs.subject || errs.topic || errs.chapter) { setLocationErrors(errs); return; }

    if (firstErrorKey) { setSubmitError(ERROR_KEYS[firstErrorKey]); return; }

    const orderedOptions = options.map((o, i) => ({
      text: o.text,
      correct: o.correct,
      orderNumber: i + 1,
    }));

    const orders = orderedOptions.map(o => o.orderNumber);
    if (new Set(orders).size !== orders.length) {
      setSubmitError(ERROR_KEYS.orderError);
      return;
    }

    onSubmit({
      title, questionText, explanation: explanation || undefined,
      questionType, difficultyLevel,
      subjectId: location.subjectId!, topicId: location.topicId!, chapterId: location.chapterId!,
      points, xpReward: undefined, tagIds: [], options: orderedOptions,
    });
  }, [title, questionText, explanation, questionType, difficultyLevel, location, points, options, firstErrorKey, onSubmit, t]);

  /* ── Render ─────────────────────────────────────────────────────── */

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <Box sx={{ display: 'flex', gap: 3, mt: 1 }}>
        <Box sx={{ flex: '1 1 50%', minWidth: 0 }}>
          <Stack spacing={2}>
            <TextField fullWidth size="small" label={t('questions.fieldTitle')} value={title}
              onChange={(e) => setTitle(e.target.value)}
              error={!!validationErrors.title}
              helperText={errorText(validationErrors.title)} />

            <Stack direction="row" spacing={1.5}>
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel>{t('questions.fieldType')}</InputLabel>
                <Select value={questionType} label={t('questions.fieldType')}
                  onChange={(e) => setQuestionType(e.target.value as QuestionType)}>
                  {QUESTION_TYPES.map(qt => (
                    <MenuItem key={qt.value} value={qt.value}>{t(qt.labelKey as 'questions.typeSingle')}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ minWidth: 100 }}>
                <InputLabel>{t('questions.colDifficulty')}</InputLabel>
                <Select value={difficultyLevel} label={t('questions.colDifficulty')}
                  onChange={(e) => setDifficultyLevel(Number(e.target.value) as DifficultyLevel)}>
                  {[1, 2, 3, 4, 5].map(d => (
                    <MenuItem key={d} value={d}>{`${d} — ${t(`questions.difficulty${d}` as 'questions.difficulty1')}`}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField size="small" type="number" label={t('questions.fieldPoints')} value={points}
                onChange={(e) => setPoints(Math.max(1, Number(e.target.value) || 1))} sx={{ width: 90 }} />
            </Stack>

            <LocationSelector
              value={location}
              onChange={(v) => { setLocation(v); setLocationErrors({}); }}
              errors={locationErrors}
            />

            <TextField fullWidth size="small" multiline minRows={2} label={t('questions.fieldQuestionText')} value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              error={!!validationErrors.questionText}
              helperText={errorText(validationErrors.questionText)} />
            <TextField fullWidth size="small" label={t('questions.fieldExplanation')} value={explanation}
              onChange={(e) => setExplanation(e.target.value)} />

            {hasOptions && (
              <Box>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1 }}>{t('questions.fieldOptions')}</Typography>
                {options.length === 0 ? (
                  <Typography variant="body2" color="text.disabled" sx={{ py: 2, textAlign: 'center' }}>
                    {t('questions.noOptions')}
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    {options.map(option => (
                      <DraggableOptionRow
                        key={option.localId} localId={option.localId}
                        option={option} questionType={questionType} canRemove={showOptions}
                        onTextChange={handleOptionTextChange}
                        onSwitchChange={handleSwitchChange}
                        onRemove={handleRemoveOption}
                      />
                    ))}
                  </Stack>
                )}
                {validationErrors.options && (
                  <Typography variant="caption" color="error" sx={{ display: 'block', mt: 1 }}>
                    {errorText(validationErrors.options)}
                  </Typography>
                )}
                {showOptions && (<Button size="small" onClick={addOption} sx={{ mt: 1 }}>{t('questions.addOption')}</Button>)}
              </Box>
            )}
            {submitError && (
              <Typography variant="caption" color="error" sx={{ display: 'block' }}>
                {t(submitError as 'questions.validationTitleRequired')}
              </Typography>
            )}
          </Stack>
        </Box>

        <Box sx={{ flex: '1 1 50%', minWidth: 0, position: 'sticky', top: 0, alignSelf: 'flex-start' }}>
          <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, minHeight: 300 }}>
            <Typography variant="overline" color="text.disabled" sx={{ fontWeight: 700, letterSpacing: '0.08em' }}>{t('questions.title')}</Typography>

            {questionText ? (
              <Typography variant="h6" sx={{ fontWeight: 600, mt: 1.5, mb: 2, lineHeight: 1.4 }}>{questionText}</Typography>
            ) : (
              <Box sx={{ mt: 1.5, mb: 2, p: 2, borderRadius: 1.5, border: '2px dashed', borderColor: 'divider', textAlign: 'center' }}>
                <Typography variant="body2" color="text.disabled">{t('questions.fieldQuestionText')}</Typography>
              </Box>
            )}

            {hasOptions && options.length > 0 && (
              <>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>{t('questions.fieldOptions')}</Typography>
                <Stack spacing={1}>
                  {options.map((option, i) => (
                    <Box key={option.localId} sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Typography sx={{ minWidth: 32, fontWeight: 700, fontSize: '26px', lineHeight: 1, color: 'text.secondary', textAlign: 'center' }}>
                        {String.fromCharCode(65 + i)}.
                      </Typography>
                      <Typography variant="body2" sx={{ flex: 1 }}>{option.text}</Typography>
                    </Box>
                  ))}
                </Stack>
              </>
            )}
          </Paper>
        </Box>
      </Box>

      <DragOverlay>
        {draggedOption ? (
          <Box sx={{ p: 1.5, borderRadius: 1.5, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', boxShadow: '0 8px 24px rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', gap: 1.5, maxWidth: 280 }}>
            <Typography variant="body2" sx={{ flex: 1, fontWeight: 500, color: 'text.primary' }}>
              {draggedOption.text}
            </Typography>
          </Box>
        ) : null}
      </DragOverlay>

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
        <Button onClick={onCancel} disabled={isPending}>{t('common.cancel')}</Button>
        <Button variant="contained" disabled={!isValid || isPending} onClick={handleSubmit}>
          {isPending ? <CircularProgress size={20} color="inherit" /> : (submitLabel ?? t('common.save'))}
        </Button>
      </Box>
    </DndContext>
  );
};

/* ── Sub-components ────────────────────────────────── */

interface DraggableOptionRowProps {
  localId: string;
  option: QuestionOptionForm;
  questionType: QuestionType;
  canRemove: boolean;
  onTextChange: (localId: string, value: string) => void;
  onSwitchChange: (localId: string) => void;
  onRemove: (localId: string) => void;
}

const DraggableOptionRow: React.FC<DraggableOptionRowProps> = ({
  localId, option, questionType, canRemove,
  onTextChange, onSwitchChange, onRemove,
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: localId });

  return (
    <Box
      ref={setNodeRef}
      sx={{
        display: 'flex', alignItems: 'center', gap: 1, p: 1, borderRadius: 1.5,
        border: '1px solid', borderColor: 'divider',
        opacity: isDragging ? 0.4 : 1,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      }}
    >
      <IconButton size="small" sx={{ cursor: 'grab', touchAction: 'none', color: 'text.secondary' }} {...attributes} {...listeners}>
        <DragIndicatorIcon />
      </IconButton>
      <Switch checked={option.correct} onChange={() => onSwitchChange(localId)} size="small" />
      <TextField fullWidth size="small" value={option.text} onChange={(e) => onTextChange(localId, e.target.value)}
        disabled={questionType === 'TRUE_FALSE'} />
      {canRemove && (
        <IconButton color="error" size="small" onClick={() => onRemove(localId)}><DeleteIcon /></IconButton>
      )}
    </Box>
  );
};
