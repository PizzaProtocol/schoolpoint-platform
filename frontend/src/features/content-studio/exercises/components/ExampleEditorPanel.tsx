import { useCallback, type ReactNode } from 'react';
import { Box, IconButton, Typography, Button } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CloseIcon from '@mui/icons-material/Close';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SubjectIcon from '@mui/icons-material/Subject';
import FormatListBulletedIcon from '@mui/icons-material/FormatListBulleted';
import MenuIcon from '@mui/icons-material/Menu';
import type { MathExampleTarget } from './explanationSections';
import { EquationPreview } from '../../../lesson-editor/blocks/math/MathBlock';
import { ExplanationVisualEditor, type ExplanationVisualEditorHandle } from '../../../task-editor/components/ExplanationVisualEditor';
import {
    ExplanationStepsEditor,
    type ExplanationStepsEditorHandle,
} from './ExplanationStepsEditor';

export interface ExampleEditorPanelProps {
    activeExampleId: string | null;
    examples: MathExampleTarget[];
    onBack: () => void;
    readOnly?: boolean;
    generalExplanation: string;
    onChangeGeneral: (next: string) => void;
    generation: number;
    generalEditorRef: React.RefObject<ExplanationVisualEditorHandle | null>;
    exampleExplanation: string;
    onChangeExampleExplanation: (next: string) => void;
    exampleEditorRef: (element: ExplanationStepsEditorHandle | null) => void;
    onAddFirstStep: () => void;
    onSelectExample: (blockId: string) => void;
    children?: ReactNode;
}

export function ExampleEditorPanel({
    activeExampleId,
    examples,
    onBack,
    readOnly = false,
    generalExplanation,
    onChangeGeneral,
    generation,
    generalEditorRef,
    exampleExplanation,
    onChangeExampleExplanation,
    exampleEditorRef,
    onAddFirstStep,
    onSelectExample,
}: ExampleEditorPanelProps) {
    const activeIndex = examples.findIndex((ex) => ex.blockId === activeExampleId);
    const activeExample = activeIndex !== -1 ? examples[activeIndex] : null;
    const totalCount = examples.length;

    const handlePrev = useCallback(() => {
        if (activeIndex > 0) {
            onSelectExample(examples[activeIndex - 1]!.blockId);
        }
    }, [activeIndex, examples, onSelectExample]);

    const handleNext = useCallback(() => {
        if (activeIndex < totalCount - 1) {
            onSelectExample(examples[activeIndex + 1]!.blockId);
        }
    }, [activeIndex, examples, totalCount, onSelectExample]);

    const hasSteps = exampleExplanation.trim().length > 0;

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                bgcolor: '#1e2329',
                color: '#F8FAFC',
                overflowY: 'auto',
            }}
        >
            {/* 1. Шапка (Header) */}
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    p: 2,
                    borderBottom: '1px solid rgba(255,255,255,0.08)',
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <IconButton
                        onClick={onBack}
                        size="small"
                        sx={{ color: '#94A3B8', '&:hover': { color: '#F8FAFC', bgcolor: 'rgba(255,255,255,0.06)' } }}
                    >
                        <ArrowBackIcon fontSize="small" />
                    </IconButton>
                    <Typography variant="body2" sx={{ fontWeight: 500, color: '#F8FAFC', fontSize: '0.95rem' }}>
                        Объяснение примера
                    </Typography>
                </Box>
                <IconButton
                    onClick={onBack}
                    size="small"
                    sx={{ color: '#94A3B8', '&:hover': { color: '#F8FAFC', bgcolor: 'rgba(255,255,255,0.06)' } }}
                >
                    <CloseIcon fontSize="small" />
                </IconButton>
            </Box>

            {/* Контейнер с отступами для карточек */}
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 2 }}>
                
                {/* 2. Карточка навигации по примерам */}
                {activeExample && (
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            bgcolor: '#232930',
                            borderRadius: '8px',
                            border: '1px solid rgba(255,255,255,0.06)',
                            p: 1.5,
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}>
                            <IconButton
                                size="small"
                                onClick={handlePrev}
                                disabled={activeIndex <= 0}
                                sx={{ color: '#94A3B8', '&.Mui-disabled': { color: 'rgba(255,255,255,0.1)' } }}
                            >
                                <ChevronLeftIcon />
                            </IconButton>
                            <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                                Пример {activeExample.index}
                            </Typography>
                            <Box sx={{ minWidth: 0, overflow: 'hidden' }}>
                                <EquationPreview latex={activeExample.latex} displayMode={false} />
                            </Box>
                        </Box>

                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pl: 2 }}>
                            <Typography variant="caption" sx={{ color: '#64748B', whiteSpace: 'nowrap' }}>
                                {activeIndex + 1} из {totalCount}
                            </Typography>
                            <IconButton
                                size="small"
                                onClick={handleNext}
                                disabled={activeIndex >= totalCount - 1}
                                sx={{ color: '#94A3B8', '&.Mui-disabled': { color: 'rgba(255,255,255,0.1)' } }}
                            >
                                <ChevronRightIcon />
                            </IconButton>
                        </Box>
                    </Box>
                )}

                {/* 3. Блок «Общее объяснение» (Использует ExplanationVisualEditor) */}
                <Box
                    sx={{
                        bgcolor: '#232930',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.06)',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.5,
                            p: 1.5,
                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Box
                            sx={{
                                bgcolor: 'rgba(255,255,255,0.05)',
                                p: 0.75,
                                borderRadius: '6px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <SubjectIcon sx={{ fontSize: 18, color: '#94A3B8' }} />
                        </Box>
                        <Box>
                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#F8FAFC' }}>
                                Общее объяснение
                            </Typography>
                        </Box>
                    </Box>

                    <Box sx={{ p: 1.5 }}>
                        <ExplanationVisualEditor
                            ref={generalEditorRef}
                            value={generalExplanation}
                            onChange={onChangeGeneral}
                            readOnly={readOnly}
                        />
                    </Box>
                </Box>

                {/* 4. Блок «Пошаговое решение» (Использует ExplanationStepsEditor) */}
                <Box
                    sx={{
                        bgcolor: '#232930',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.06)',
                        overflow: 'hidden',
                        display: 'flex',
                        flexDirection: 'column',
                    }}
                >
                    <Box
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            p: 1.5,
                            borderBottom: '1px solid rgba(255,255,255,0.06)',
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                            <FormatListBulletedIcon sx={{ fontSize: 18, color: '#94A3B8' }} />
                            <Typography variant="body2" sx={{ fontWeight: 600, color: '#F8FAFC' }}>
                                Пошаговое решение
                            </Typography>
                        </Box>
                        <Button
                            size="small"
                            onClick={onAddFirstStep}
                            sx={{
                                color: '#4ADE80',
                                textTransform: 'none',
                                fontWeight: 500,
                                '&:hover': { bgcolor: 'rgba(74, 222, 128, 0.08)' },
                            }}
                        >
                            + Добавить шаг
                        </Button>
                    </Box>

                    {hasSteps ? (
                        <Box sx={{ p: 1.5 }}>
                            <ExplanationStepsEditor
                                ref={exampleEditorRef}
                                value={exampleExplanation}
                                onChange={onChangeExampleExplanation}
                                readOnly={readOnly}
                                generation={generation}
                            />
                        </Box>
                    ) : (
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                p: 6,
                            }}
                        >
                            <MenuIcon sx={{ fontSize: 32, color: '#64748B', mb: 2 }} />
                            <Typography variant="body1" sx={{ fontWeight: 600, color: '#F8FAFC', mb: 1 }}>
                                Пока нет шагов
                            </Typography>
                            <Typography variant="body2" sx={{ color: '#64748B', mb: 3, maxWidth: 280 }}>
                                Добавьте первый шаг, чтобы начать пошаговое решение.
                            </Typography>
                            <Button
                                variant="contained"
                                onClick={onAddFirstStep}
                                sx={{
                                    bgcolor: '#4ADE80',
                                    color: '#000000',
                                    fontWeight: 600,
                                    textTransform: 'none',
                                    borderRadius: '8px',
                                    px: 3,
                                    '&:hover': { bgcolor: '#22c55e' },
                                }}
                            >
                                + Добавить шаг
                            </Button>
                        </Box>
                    )}
                </Box>

            </Box>
        </Box>
    );
}
