import { useState, useMemo, useEffect, type ReactNode } from 'react';
import {
  Box,
  Typography,
  InputBase,
  Chip,
  useTheme,
} from '@mui/material';
import { useQuestion } from '../../content-studio/questions/hooks/useQuestions';
import type { TaskNode } from '../model/types';

import { EquationPreview } from '../../lesson-editor/blocks/math/MathBlock';
import { ParagraphNodesView } from '../../lesson-editor/components/InlineNodesView';
import { useTaskEditorDocument, useTaskEditorStore } from '../model/editorStore';
import { INPUT_TYPE_LABELS } from '../../content-studio/activities/constants/activityLabels';
import { parseExplanation } from './parseExplanation';

function ContentElement({ node }: { node: TaskNode }): ReactNode {
  if (node.type === 'TEXT') {
    const children = node.data.children;
    const isEmpty =
      children.length === 0 ||
      children.every(
        (child) =>
          child.type === 'paragraph'
            ? child.children.length === 0 ||
              child.children.every(
                (n) => n.type === 'text' && n.text.length === 0,
              )
            : child.type === 'text'
              ? child.text.length === 0
              : false,
      );
    if (isEmpty) return null;
    return (
      <Box sx={{ '& p': { m: 0 }, '& p + p': { mt: 0.5 } }}>
        <ParagraphNodesView>{children}</ParagraphNodesView>
      </Box>
    );
  }

  if (node.type === 'MATH') {
    const value = node.data.value;
    return (
      <Box sx={{ textAlign: 'center', py: 1 }}>
        {value.trim().length > 0 ? (
          <EquationPreview latex={value} />
        ) : (
          <Typography variant="body2" color="text.disabled" fontStyle="italic">
            Добавить формулу
          </Typography>
        )}
      </Box>
    );
  }

  return null;
}

function ResponseInput({
  inputType,
  inputId,
}: {
  inputType: string;
  inputId: string;
}): ReactNode {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const typeLabel = INPUT_TYPE_LABELS[inputType as keyof typeof INPUT_TYPE_LABELS] ?? inputType;

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        mt: 1.5,
      }}
    >
      <Typography
        variant="caption"
        sx={{
          fontWeight: 500,
          color: 'text.secondary',
          whiteSpace: 'nowrap',
          fontSize: '0.75rem',
          letterSpacing: '0.02em',
        }}
      >
        Ответ
      </Typography>
      <InputBase
        data-input-id={inputId}
        placeholder=""
        aria-label={`Ответ (${typeLabel})`}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        sx={{
          height: 32,
          minWidth: 80,
          maxWidth: 120,
          px: 1.25,
          fontSize: '0.875rem',
          fontWeight: 500,
          fontFamily: 'inherit',
          borderRadius: '6px',
          border: '1px solid',
          borderColor: focused
            ? theme.palette.primary.main
            : theme.palette.mode === 'dark'
              ? 'rgba(255,255,255,0.12)'
              : 'rgba(0,0,0,0.08)',
          bgcolor: focused
            ? 'background.paper'
            : theme.palette.mode === 'dark'
              ? 'rgba(255,255,255,0.03)'
              : 'rgba(0,0,0,0.02)',
          transition: 'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
          boxShadow: focused
            ? `0 0 0 2px ${theme.palette.mode === 'dark' ? 'rgba(74,222,128,0.12)' : 'rgba(74,222,128,0.10)'}`
            : 'none',
          cursor: 'text',
          '& input': {
            p: 0,
            height: '100%',
            textAlign: 'center',
            fontSize: '0.875rem',
            fontWeight: 500,
          },
          '&:hover': {
            borderColor: focused
              ? theme.palette.primary.main
              : theme.palette.mode === 'dark'
                ? 'rgba(255,255,255,0.18)'
                : 'rgba(0,0,0,0.15)',
          },
        }}
        inputProps={{
          'data-input-id': inputId,
        }}
      />
      <Chip
        label={typeLabel}
        size="small"
        variant="outlined"
        sx={{
          height: 18,
          fontSize: '0.625rem',
          fontWeight: 500,
          color: 'text.secondary',
          borderColor: theme.palette.mode === 'dark'
            ? 'rgba(255,255,255,0.12)'
            : 'rgba(0,0,0,0.08)',
          bgcolor: 'transparent',
        }}
      />
    </Box>
  );
}

function ExplanationPreview({ value }: { value: string }): ReactNode {
  const segments = useMemo(() => parseExplanation(value), [value]);

  if (segments.length === 0) return null;

  return (
    <Box
      sx={{
        fontSize: '0.9375rem',
        lineHeight: 1.7,
        '& .katex-display': { my: 1, overflowX: 'auto' },
        '& .katex': { fontSize: '1em' },
        wordBreak: 'break-word',
      }}
    >
      {segments.map((seg, i) => {
        if (seg.type === 'text') {
          const lines = seg.content.split('\n');
          return lines.map((line, j) => (
            <Box key={`${i}-${j}`} component="span">
              {j > 0 && <br />}
              {line}
            </Box>
          ));
        }
        return (
          <Box
            key={i}
            dangerouslySetInnerHTML={{ __html: seg.html }}
            sx={{
              display: 'block',
              textAlign: 'center',
              my: 0.5,
            }}
          />
        );
      })}
    </Box>
  );
}

export function QuestionCard(): ReactNode {
  const theme = useTheme();
  const doc = useTaskEditorDocument();
  const setExplanation = useTaskEditorStore((s) => s.setExplanation);
  const { data: currentQuestion } = useQuestion(doc.questionId);

  // Гидратация объяснения из API, если в документе оно ещё пустое.
  // Не перезаписываем локальные правки пользователя.
  useEffect(() => {
    if (
      currentQuestion?.currentVersion?.explanation &&
      !doc.explanation
    ) {
      setExplanation(currentQuestion.currentVersion.explanation);
    }
  }, [currentQuestion?.currentVersion?.explanation, doc.explanation, setExplanation]);

  const isSentenceBuilder = currentQuestion?.currentVersion?.questionType === 'SENTENCE_BUILDER';

  const contentNodes = doc.nodes;

  const hasContent = contentNodes.length > 0 || doc.inputs.length > 0 || (Boolean(doc.questionId) && isSentenceBuilder);

  if (!hasContent) {
    return (
      <Box sx={{ py: 6, textAlign: 'center' }}>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 0.5 }}>
          Нет содержимого
        </Typography>
        <Typography variant="body2" color="text.disabled">
          Добавьте блоки в режиме редактирования
        </Typography>
      </Box>
    );
  }

  if (isSentenceBuilder) {
    const version: any = currentQuestion?.currentVersion;
    const tokens: any[] = version?.sentenceBuilderContent?.tokens ?? [];
    const displayText = version?.questionText ?? doc.questionText ?? 'I work every day';
    const shuffledForDisplay = [...tokens].sort(() => Math.random() - 0.5);
    const displayTokens = shuffledForDisplay.every((t: any, i: number) => t.id === tokens[i]?.id) && shuffledForDisplay.length > 1 ? [...shuffledForDisplay].reverse() : shuffledForDisplay;
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
        }}
      >
        <Box
          data-question-card
          sx={{
            position: 'relative',
            border: '1px solid',
            borderColor: theme.palette.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
            borderRadius: '12px',
            bgcolor: 'background.paper',
            px: { xs: 2.5, sm: 3 },
            py: 2.5,
          }}
        >
          <Box sx={{ textAlign: 'center', mb: 1.5 }}>
            <Typography variant="body1" sx={{ fontWeight: 600 }}>
              {displayText}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'center', mb: 1.5 }}>
            {displayTokens.map((token: any) => (
              <Chip
                key={token.id}
                label={token.text}
                variant="outlined"
                sx={{ borderColor: 'divider', color: 'text.secondary' }}
              />
            ))}
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic', textAlign: 'center' }}>
            Слова для сборки будут перемешаны для ученика автоматически.
          </Typography>
          {(() => {
            return doc.explanation.trim().length > 0 && (
              <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                <Typography
                  variant="caption"
                  sx={{
                    textTransform: 'uppercase',
                    letterSpacing: 0.5,
                    color: 'text.secondary',
                    fontWeight: 600,
                    display: 'block',
                    mb: 1,
                  }}
                >
                  Объяснение
                </Typography>
                <ExplanationPreview value={doc.explanation} />
              </Box>
            );
          })()}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
      }}
    >
      <Box
        data-question-card
        sx={{
          position: 'relative',
          border: '1px solid',
          borderColor: theme.palette.mode === 'dark'
            ? 'rgba(255,255,255,0.06)'
            : 'rgba(0,0,0,0.06)',
          borderRadius: '12px',
          bgcolor: 'background.paper',
          px: { xs: 2.5, sm: 3 },
          py: 2.5,
          transition: 'border-color 150ms ease',
          '&:hover': {
            borderColor: theme.palette.mode === 'dark'
              ? 'rgba(255,255,255,0.10)'
              : 'rgba(0,0,0,0.10)',
          },
        }}
      >
        {/* Question content */}
        <Box
          sx={{
            fontSize: '1.25rem',
            textAlign: 'center',
            minHeight: 36,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            '& .katex-display': { my: 0.2 },
            '& p': { m: 0, textAlign: 'center' },
          }}
        >
          {contentNodes.map((node) => (
            <ContentElement key={node.id} node={node} />
          ))}
        </Box>

        {/* Response area */}
        {doc.inputs.length > 0 && (
          <Box>
            {doc.inputs.map((input) => (
              <ResponseInput
                key={input.id}
                inputId={input.id}
                inputType={input.inputType}
              />
            ))}
          </Box>
        )}

        {/* Explanation area */}
        {(() => {
          return doc.explanation.trim().length > 0 && (
            <Box sx={{ mt: 2, pt: 2, borderTop: '1px solid', borderColor: 'divider' }}>
              <Typography
                variant="caption"
                sx={{
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  color: 'text.secondary',
                  fontWeight: 600,
                  display: 'block',
                  mb: 1,
                }}
              >
                Объяснение
              </Typography>
              <ExplanationPreview value={doc.explanation} />
            </Box>
          );
        })()}
      </Box>
    </Box>
  );
}
