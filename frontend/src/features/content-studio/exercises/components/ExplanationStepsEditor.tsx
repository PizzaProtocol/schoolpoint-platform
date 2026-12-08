import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from 'react';
import {
    Box,
    Typography,
} from '@mui/material';
import { ExplanationStepCard, type ExplanationStepCardHandle } from './ExplanationStepCard';
import {
    parseExplanationSteps,
    serializeExplanationSteps,
    createStep,
    type ExplanationStep,
    type ParsedExplanation,
} from './explanationSteps';

interface ExplanationStepsEditorProps {
    value: string;
    onChange: (value: string) => void;
    readOnly?: boolean;
    generation: number;
}

export interface ExplanationStepsEditorHandle {
    commitPendingEdits: () => Promise<void>;
    addStep: () => void;
}

export const ExplanationStepsEditor = forwardRef<ExplanationStepsEditorHandle, ExplanationStepsEditorProps>(
    function ExplanationStepsEditor({ value, onChange, readOnly = false, generation }, ref) {
        const parsed: ParsedExplanation = useMemo(() => parseExplanationSteps(value), [value]);

        const parsedRef = useRef(parsed);
        parsedRef.current = parsed;

        const stepEditorRefs = useMemo(() => {
            const map = new Map<string, ExplanationStepCardHandle | null>();
            parsed.steps.forEach((step) => map.set(step.id, null));
            return map;
        }, [parsed.steps.map((s) => s.id).join(',')]);

        const stepEditorRefsRef = useRef(stepEditorRefs);
        stepEditorRefsRef.current = stepEditorRefs;

        const instanceGenRef = useRef(generation);

        // Helper to emit new serialized string
        const emit = useCallback(
            (steps: ExplanationStep[]) => {
                if (instanceGenRef.current !== generation) return;
                onChange(serializeExplanationSteps(parsedRef.current.general, steps));
            },
            [onChange, generation],
        );

        // Add new step logic (без неиспользуемой переменной general)
        const handleAddStep = useCallback(() => {
            const { steps } = parsedRef.current;
            const newStep = createStep('', 'AUTO', steps);
            const newSteps = [...steps, newStep];
            emit(newSteps);
        }, [emit]);

        useImperativeHandle(ref, () => ({
            commitPendingEdits: async () => {
                if (instanceGenRef.current !== generation) return;
                const stepEditors = Array.from(stepEditorRefsRef.current.values()).filter((e): e is ExplanationStepsEditorHandle => e != null);

                const promises: Promise<void>[] = [];
                for (const editor of stepEditors) {
                    promises.push(editor.commitPendingEdits());
                }
                await Promise.all(promises);

                if (instanceGenRef.current !== generation) return;
            },
            addStep: () => {
                handleAddStep();
            },
        }), [generation, handleAddStep]);

        const handleStepChange = useCallback(
            (updatedStep: ExplanationStep) => {
                const { steps } = parsedRef.current;
                const newSteps = steps.map((s) => (s.id === updatedStep.id ? updatedStep : s));
                emit(newSteps);
            },
            [emit],
        );

        const handleStepRemove = useCallback(
            (stepId: string) => {
                const { steps } = parsedRef.current;
                const newSteps = steps.filter((s) => s.id !== stepId);
                emit(newSteps);
            },
            [emit],
        );

        const handleStepMove = useCallback(
            (stepId: string, dir: -1 | 1) => {
                const { steps } = parsedRef.current;
                const from = steps.findIndex((s) => s.id === stepId);
                if (from < 0) return;
                const to = from + dir;
                if (to < 0 || to >= steps.length) return;
                const newSteps = [...steps];
                const [moved] = newSteps.splice(from, 1);
                newSteps.splice(to, 0, moved);
                const reindexed = newSteps.map((s, i) => ({ ...s, order: i }));
                emit(reindexed);
            },
            [emit],
        );

        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {parsed.steps.length === 0 ? (
                    <Box
                        sx={{
                            border: '1px dashed rgba(255,255,255,0.15)',
                            borderRadius: 2,
                            px: 2,
                            py: 3,
                            textAlign: 'center',
                            color: '#64748B',
                        }}
                    >
                        <Typography variant="body2" sx={{ color: '#94A3B8' }}>
                            Шагов нет. Нажмите «Добавить шаг», чтобы начать пошаговое решение.
                        </Typography>
                    </Box>
                ) : (
                    parsed.steps.map((step, index) => {
                        const setStepRef = (el: ExplanationStepCardHandle | null) => {
                            if (el) stepEditorRefs.set(step.id, el);
                            else stepEditorRefs.delete(step.id);
                        };
                        return (
                            <ExplanationStepCard
                                key={step.id}
                                ref={setStepRef}
                                step={step}
                                index={index}
                                total={parsed.steps.length}
                                onChange={handleStepChange}
                                onRemove={handleStepRemove}
                                onMove={handleStepMove}
                                readOnly={readOnly}
                                generation={generation}
                            />
                        );
                    })
                )}
            </Box>
        );
    });