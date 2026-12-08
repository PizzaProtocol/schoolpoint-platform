import { useState, useCallback, useEffect } from 'react';
import { Box, Typography, Tooltip, IconButton, Button, Popover } from '@mui/material';
import { S } from '../../constants';
import {
  ExpandMore as ExpandMoreIcon, ExpandLess as ExpandLessIcon,
} from '@mui/icons-material';

/**
 * Compact math toolbar with 7 categories:
 * 1. Powers and roots (Степени и корни)
 * 2. Fractions (Дроби)
 * 3. Brackets (Скобки)
 * 4. Operators (Операторы)
 * 5. Comparisons (Сравнение)
 * 6. Functions (Функции)
 * 7. Symbols (Символы)
 */

export interface CompactMathToolbarProps {
  anchorEl: HTMLElement | null;
  onInsertSymbol: (symbol: string) => void;
  onOpenSystemBuilder?: () => void;
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  {
    name: 'Степени и корни',
    items: [
      { symbol: 'x^2', display: 'x²', label: 'Степень' },
      { symbol: 'x_1', display: 'x₁', label: 'Индекс' },
      { symbol: 'x_1^2', display: 'x₁²', label: 'Степень и индекс' },
      { symbol: '\\sqrt{x}', display: '√x', label: 'Квадратный корень' },
      { symbol: '\\sqrt[n]{x}', display: 'ⁿ√x', label: 'Корень n-й степени' },
    ]
  },
  {
    name: 'Дроби',
    items: [
      { symbol: '\\frac{a}{b}', display: '½', label: 'Дробь' },
    ]
  },
  {
    name: 'Скобки',
    items: [
      { symbol: '(x+1)', display: '()', label: 'Круглые скобки' },
      { symbol: '\\left[ x+1 \\right]', display: '[]', label: 'Квадратные скобки' },
      { symbol: '\\left\\{ x+1 \\right\\}', display: '{}', label: 'Фигурные скобки' },
    ]
  },
  {
    name: 'Операторы',
    items: [
      { symbol: '+', display: '+', label: 'Плюс' },
      { symbol: '−', display: '−', label: 'Минус' },
      { symbol: '\\cdot', display: '·', label: 'Умножение' },
      { symbol: '\\times', display: '×', label: 'Умножение' },
      { symbol: '\\div', display: '÷', label: 'Деление' },
    ]
  },
  {
    name: 'Сравнение',
    items: [
      { symbol: '=', display: '=', label: 'Равно' },
      { symbol: '\\neq', display: '≠', label: 'Не равно' },
      { symbol: '<', display: '<', label: 'Меньше' },
      { symbol: '>', display: '>', label: 'Больше' },
      { symbol: '\\leq', display: '≤', label: 'Меньше или равно' },
      { symbol: '\\geq', display: '≥', label: 'Больше или равно' },
    ]
  },
  {
    name: 'Функции',
    items: [
      { symbol: '\\sin x', display: 'sin', label: 'Синус' },
      { symbol: '\\cos x', display: 'cos', label: 'Косинус' },
      { symbol: '\\tan x', display: 'tan', label: 'Тангенс' },
      { symbol: '\\log x', display: 'log', label: 'Логарифм' },
    ]
  },
  {
    name: 'Символы',
    items: [
      { symbol: '\\infty', display: '∞', label: 'Бесконечность' },
      { symbol: '\\approx', display: '≈', label: 'Приблизительно' },
      { symbol: '\\pm', display: '±', label: 'Плюс-минус' },
      { symbol: '\\sum', display: '∑', label: 'Сумма' },
      { symbol: '\\prod', display: '∏', label: 'Произведение' },
    ]
  },
] as const;

export const CompactMathToolbar = ({
  anchorEl,
  onInsertSymbol,
  onOpenSystemBuilder,
  isOpen,
  onClose
}: CompactMathToolbarProps) => {
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);

  const closeCategory = useCallback(() => {
    setSelectedCategory(null);
  }, []);

  const handleCategoryClick = useCallback((categoryIndex: number, event: React.MouseEvent<HTMLElement>) => {
    setSelectedCategory(categoryIndex);
  }, []);

  const handleItemClick = useCallback((symbol: string) => {
    onInsertSymbol(symbol);
    closeCategory();
  }, [onInsertSymbol, closeCategory]);

  const handleCloseToolbar = useCallback(() => {
    onClose();
    closeCategory();
  }, [onClose, closeCategory]);

  return (
    <>
      {/* Category popover - anchored to QuestionComposer's Mathematics trigger button */}
      <Popover
        open={isOpen && selectedCategory === null}
        anchorEl={anchorEl}
        onClose={handleCloseToolbar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        PaperProps={{
          sx: {
            width: 280,
            maxHeight: '70vh',
            bgcolor: S.bgSecondary,
            border: `1px solid ${S.border}`,
            borderRadius: `${S.radius.md}px`,
            p: 1,
            color: S.textPrimary,
          }
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, p: 0.5 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, fontSize: '0.65rem' }}>
              Математические категории
            </Typography>
            <Tooltip title="Закрыть" arrow placement="top">
              <IconButton onClick={handleCloseToolbar} size="small" aria-label="Закрыть">
                <ExpandLessIcon sx={{ fontSize: 14 }} />
              </IconButton>
            </Tooltip>
          </Box>
          
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, maxHeight: '60vh', overflow: 'auto' }}>
            {CATEGORIES.map((category, index) => (
              <Tooltip key={index} title={category.name} arrow placement="top">
                <Button
                  onClick={(e) => handleCategoryClick(index, e)}
                  onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                  size="small"
                  fullWidth
                  sx={{
                    textTransform: 'none',
                    justifyContent: 'flex-start',
                    px: 1,
                    py: 0.5,
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    color: S.textPrimary,
                    border: `1px solid ${S.border}`,
                    borderRadius: `${S.radius.sm}px`,
                    '&:hover': { 
                      borderColor: S.accent, 
                      color: S.accent, 
                      bgcolor: S.accentSoft 
                    },
                    '&:focus-visible': { borderColor: S.accent, outline: `1px solid ${S.accent}` },
                  }}
                >
                  {category.name}
                </Button>
              </Tooltip>
            ))}
            
            {onOpenSystemBuilder != null && (
              <Tooltip title="Система уравнений" arrow placement="top">
                <Button
                  onClick={onOpenSystemBuilder}
                  onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                  size="small"
                  fullWidth
                  sx={{
                    textTransform: 'none',
                    justifyContent: 'flex-start',
                    px: 1,
                    py: 0.5,
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    color: S.textSecondary,
                    border: `1px dashed ${S.borderStrong}`,
                    borderRadius: `${S.radius.sm}px`,
                    '&:hover': { color: S.textPrimary, borderColor: S.accent },
                  }}
                >
                  {'{ }'} Система уравнений
                </Button>
              </Tooltip>
            )}
          </Box>
        </Box>
      </Popover>

      {/* Category items popover - opens when a category is selected */}
      {selectedCategory !== null && (
        <Popover
          open={true}
          anchorEl={anchorEl}
          onClose={handleCloseToolbar}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          PaperProps={{
            sx: {
              width: 300,
              maxHeight: '70vh',
              bgcolor: S.bgSecondary,
              border: `1px solid ${S.border}`,
              borderRadius: `${S.radius.md}px`,
              p: 1,
              color: S.textPrimary,
            }
          }}
        >
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, p: 0.5 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
              <Typography variant="caption" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: S.textMuted, fontWeight: 600, fontSize: '0.65rem' }}>
                {CATEGORIES[selectedCategory].name}
              </Typography>
              <Tooltip title="Назад" arrow placement="top">
                <IconButton onClick={closeCategory} size="small" aria-label="Назад">
                  <ExpandLessIcon sx={{ fontSize: 14 }} />
                </IconButton>
              </Tooltip>
            </Box>
            
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, maxHeight: '60vh', overflow: 'auto' }}>
              {CATEGORIES[selectedCategory].items.map((item) => (
                <Tooltip key={item.symbol} title={item.label} arrow placement="top">
                  <Button
                    onClick={() => handleItemClick(item.symbol)}
                    onMouseDown={(e: React.MouseEvent) => e.preventDefault()}
                    size="small"
                    fullWidth
                    sx={{
                      textTransform: 'none',
                      justifyContent: 'center',
                      px: 0.75,
                      py: 0.4,
                      fontSize: '0.85rem',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      border: `1px solid ${S.border}`,
                      borderRadius: `${S.radius.sm}px`,
                      color: S.textPrimary,
                      '&:hover': { borderColor: S.accent, color: S.accent, bgcolor: S.accentSoft },
                    }}
                  >
                    {item.display ?? item.symbol}
                  </Button>
                </Tooltip>
              ))}
            </Box>
          </Box>
        </Popover>
      )}
    </>
  );
};

export default CompactMathToolbar;