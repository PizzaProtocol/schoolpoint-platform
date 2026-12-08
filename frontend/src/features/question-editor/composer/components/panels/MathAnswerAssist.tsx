/**
 * MathAnswerAssist - Displays computed math results with "Use as answer" action.
 * Extracted from the monolithic QuestionComposer component.
 */

import { useState } from 'react';
import { Box, Typography, Alert, Button } from '@mui/material';
import { EquationPreview } from '@/features/lesson-editor/blocks/math/MathBlock';
import type { MathAnswerAssistProps } from '../../types';
import { getMathFinalLatex, getMathFinalPayload } from '@/features/lesson-editor/model/math/mathAnswerView';
import { validateExpressionCorrectAnswer } from '../../utils/expressionValidation';
import { S } from '../../constants';

const MathAnswerAssist = ({ items, onUseAsAnswer, readOnly, questionType }: MathAnswerAssistProps) => {
  const [validationWarnings, setValidationWarnings] = useState<Record<string, string>>({});

  const visible = items.filter(
    (item) =>
      item.anchored &&
      (item.analysis.status === 'ok' ||
        item.analysis.status === 'invalid' ||
        item.analysis.status === 'non-evaluable'),
  );
  if (visible.length === 0) return null;

  const isExpression = questionType === 'EXPRESSION';

  const handleUseAsAnswer = (payload: string, blockId: string) => {
    // Validate EXPRESSION format before allowing — only for EXPRESSION type
    if (isExpression) {
      const validation = validateExpressionCorrectAnswer(payload);
      if (!validation.valid) {
        setValidationWarnings((prev) => ({ ...prev, [blockId]: validation.error ?? 'Неверный формат ответа' }));
        return;
      }
    }
    // Clear warning on success
    setValidationWarnings((prev) => {
      const next = { ...prev };
      delete next[blockId];
      return next;
    });
    onUseAsAnswer(payload);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {visible.map((item) => {
        const { analysis } = item;
        const blockId = item.blockId;
        const warning = validationWarnings[blockId];
        
        if (analysis.status === 'invalid') {
          return (
            <Alert key={blockId} data-testid="math-computed-error" severity="warning" sx={{ py: 0.25 }}>
              {analysis.message ?? 'Не удалось вычислить выражение'}
            </Alert>
          );
        }
        if (analysis.status === 'non-evaluable') {
          return (
            <Typography key={blockId} data-testid="math-computed-hint" variant="caption" sx={{ color: S.textMuted }}>
              {analysis.message ?? 'Выражение не вычисляется на этом этапе'}
            </Typography>
          );
        }
        const latex = getMathFinalLatex(analysis);
        const payload = getMathFinalPayload(analysis);
        if (latex == null || payload == null) return null;
        
        // Check if payload would be valid for EXPRESSION (only for EXPRESSION type)
        const payloadValidation = isExpression ? validateExpressionCorrectAnswer(payload) : { valid: true };
        
        return (
          <Box key={blockId} data-testid="math-computed-answer" sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            {visible.length > 1 && (
              <Typography variant="caption" sx={{ color: S.textMuted, fontWeight: 600 }}>
                Пример {item.index}
              </Typography>
            )}
            <Typography variant="caption" sx={{ color: S.textMuted }}>
              Вычислено:
            </Typography>
            <Box data-testid="math-computed-formula" sx={{ display: 'inline-flex' }}>
              <EquationPreview latex={latex} displayMode={false} />
            </Box>
            {!readOnly && (
              <Button
                size="small"
                variant="contained"
                onClick={() => handleUseAsAnswer(payload, blockId)}
                disabled={!payloadValidation.valid}
                sx={{ 
                  textTransform: 'none', 
                  bgcolor: payloadValidation.valid ? S.accent : '#757575', 
                  color: payloadValidation.valid ? '#0F172A' : 'rgba(0,0,0,0.38)', 
                  fontWeight: 600, 
                  '&:hover': { 
                    bgcolor: payloadValidation.valid ? '#3BCC6B' : '#757575' 
                  } 
                }}
              >
                {payloadValidation.valid ? 'Использовать как ответ' : isExpression ? 'Формат не подходит для EXPRESSION' : 'Нельзя использовать как ответ'}
              </Button>
            )}
            {warning && (
              <Alert severity="warning" sx={{ mt: 0.5, py: 0.25, width: '100%' }}>
                {warning}
              </Alert>
            )}
          </Box>
        );
      })}
    </Box>
  );
};

export { MathAnswerAssist };
