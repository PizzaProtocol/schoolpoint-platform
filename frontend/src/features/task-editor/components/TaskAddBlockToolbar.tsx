import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import { Divider, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Paper, Tooltip } from '@mui/material';
import { Add as AddIcon, NearMe as SelectIcon, PanTool as HandIcon, TextFields as TextIcon, Input as InputIcon, Functions as MathIcon } from '@mui/icons-material';
import { useReactFlow } from '@xyflow/react';
import { useTaskEditorStore } from '../model/editorStore';
import { createTextNode, createMathNode } from '../model/types';
import { generateAnswerId } from '../model/contentAdapter';
import { createAnswerDefinition } from '../model/answerDefinitions';
import { triggerInlineAnswerInsertion } from '../model/inlineAnswerInsertion';
import type { TaskNode } from '../model/types';

export type ToolMode = 'select' | 'pan';

interface BlockDefinition {
  type: 'TEXT' | 'INPUT' | 'MATH';
  label: string;
  description: string;
  icon: ReactNode;
}

const BLOCK_DEFINITIONS: readonly BlockDefinition[] = [
  {
    type: 'TEXT',
    label: 'Текст',
    description: 'Текстовый блок с содержимым задания',
    icon: <TextIcon fontSize="small" />,
  },
  {
    type: 'INPUT',
    label: 'Поле ответа',
    description: 'Интерактивное поле для ответа ученика',
    icon: <InputIcon fontSize="small" />,
  },
  {
    type: 'MATH',
    label: 'Новый вопрос',
    description: 'Формула с полем для ответа',
    icon: <MathIcon fontSize="small" />,
  },
];

const BUTTON_SIZE = 36;

const MATH_WIDTH = 560;
const MATH_HEIGHT = 120;
const INPUT_HEIGHT = 80;
const INPUT_OFFSET_Y = 80;
const NODE_PADDING = 16;
const STEP_Y = 120;

function boxesOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function findFreePosition(
  viewportCenter: { x: number; y: number },
  nodes: readonly TaskNode[],
): { x: number; y: number } {
  const candidate = {
    x: viewportCenter.x - MATH_WIDTH / 2,
    y: viewportCenter.y,
  };

  const newBox = {
    x: candidate.x - NODE_PADDING,
    y: candidate.y - NODE_PADDING,
    w: MATH_WIDTH + NODE_PADDING * 2,
    h: MATH_HEIGHT + INPUT_OFFSET_Y + INPUT_HEIGHT + NODE_PADDING * 2,
  };

  const existingBoxes = nodes.map((n) => {
    const h = n.type === 'MATH' ? MATH_HEIGHT : 60;
    const w = MATH_WIDTH;
    return {
      x: n.position.x - NODE_PADDING,
      y: n.position.y - NODE_PADDING,
      w: w + NODE_PADDING * 2,
      h: h + NODE_PADDING * 2,
    };
  });

  let pos = { x: candidate.x, y: candidate.y };
  let box = { ...newBox };
  const MAX_STEPS = 10;

  for (let step = 0; step <= MAX_STEPS; step++) {
    const hasCollision = existingBoxes.some((eb) => boxesOverlap(box, eb));
    if (!hasCollision) return pos;
    pos = { x: pos.x, y: pos.y + STEP_Y };
    box = { ...box, y: box.y + STEP_Y };
  }

  return pos;
}

interface CanvasToolbarProps {
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
}

export function TaskAddBlockToolbar({ toolMode, onToolModeChange }: CanvasToolbarProps): ReactNode {
  const reactFlow = useReactFlow();
  const insertNode = useTaskEditorStore((s) => s.insertNode);
  const selectNode = useTaskEditorStore((s) => s.selectNode);
  const selectAnswer = useTaskEditorStore((s) => s.selectAnswer);
  const focusNode = useTaskEditorStore((s) => s.focusNode);
  const addInputDefinition = useTaskEditorStore((s) => s.addInputDefinition);
  const nodes = useTaskEditorStore((s) => s.document.nodes);
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null);

  const getViewportCenter = useCallback(() => {
    try {
      const canvasContainer = document.querySelector('.react-flow') as HTMLElement | null;

      if (canvasContainer) {
        const rect = canvasContainer.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;

          const flowPos = reactFlow.screenToFlowPosition({ x: centerX, y: centerY });

          if (Number.isFinite(flowPos.x) && Number.isFinite(flowPos.y)) {
            return flowPos;
          }
        }
      }
    } catch {
      // fallback below
    }

    return { x: 250, y: 200 };
  }, [reactFlow]);

  const handleOpenMenu = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    setMenuAnchor(e.currentTarget);
  }, []);

  const handleCloseMenu = useCallback(() => {
    setMenuAnchor(null);
  }, []);

  const handleCreateBlock = useCallback(
    (type: 'TEXT' | 'INPUT' | 'MATH') => {
      handleCloseMenu();
      const center = getViewportCenter();

      if (type === 'TEXT') {
        const id = `text_${Date.now()}`;
        const textNode = createTextNode(id, center, [
          {
            type: 'paragraph',
            children: [{ type: 'text', text: '' }],
          },
        ]);

        insertNode(textNode);

        setTimeout(() => {
          selectNode(id);
          focusNode(id);
        }, 50);
        return;
      } else if (type === 'MATH') {
        const pos = findFreePosition(center, nodes);
        const mathId = `math_${Date.now()}`;
        const textId = `text_${Date.now()}`;
        const answerId = generateAnswerId(nodes);

        const paragraph: import('../../lesson-editor/model/types').ParagraphNode = {
          type: 'paragraph',
          children: [
            { type: 'text', text: '' },
            { type: 'inline-answer', id: answerId, answerType: 'NUMBER' },
          ],
        };

        const textNode = createTextNode(textId, { x: pos.x, y: pos.y + INPUT_OFFSET_Y }, [paragraph]);
        textNode.data.parentQuestionId = mathId;

        insertNode(createMathNode(mathId, pos));
        insertNode(textNode);
        addInputDefinition(createAnswerDefinition(answerId, 'NUMBER'));
        selectNode(mathId);
        focusNode(mathId);
        selectAnswer(answerId);
      } else {
        const inserted = triggerInlineAnswerInsertion();
        if (!inserted) {
          const textId = `text_${Date.now()}`;
          const answerId = generateAnswerId(nodes);
          const paragraph: import('../../lesson-editor/model/types').ParagraphNode = {
            type: 'paragraph',
            children: [
              { type: 'text', text: '' },
              { type: 'inline-answer', id: answerId, answerType: 'TEXT' },
            ],
          };
          const textNode = createTextNode(textId, center, [paragraph]);
          insertNode(textNode);
          addInputDefinition(createAnswerDefinition(answerId, 'TEXT'));
          selectNode(textId);
          focusNode(textId);
          selectAnswer(answerId);
        }
      }
    },
    [getViewportCenter, insertNode, selectNode, selectAnswer, focusNode, addInputDefinition, handleCloseMenu, nodes],
  );

  return (
    <>
      <Paper
        data-canvas-toolbar
        elevation={2}
        sx={{
          position: 'absolute',
          left: 12,
          bottom: 120,
          zIndex: 6,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          p: 0.5,
          borderRadius: 2,
          border: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Tooltip title="Добавить блок (N)" placement="right" arrow>
          <IconButton
            id="task-add-block-button"
            aria-label="Добавить блок"
            onClick={handleOpenMenu}
            size="small"
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              borderRadius: 1.5,
              color: 'text.primary',
              '&:hover': { bgcolor: 'action.hover' },
              transition: 'background-color 120ms ease, color 120ms ease',
            }}
          >
            <AddIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Divider sx={{ my: 0.5, width: '60%' }} />

        <Tooltip title="Выделение рамкой (V)" placement="right" arrow>
          <IconButton
            aria-label="Выделение рамкой"
            size="small"
            onClick={() => onToolModeChange('select')}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              borderRadius: 1.5,
              color: toolMode === 'select' ? 'primary.main' : 'text.primary',
              bgcolor: toolMode === 'select' ? 'action.selected' : 'transparent',
              '&:hover': { bgcolor: toolMode === 'select' ? 'action.selected' : 'action.hover' },
              transition: 'background-color 120ms ease, color 120ms ease',
            }}
          >
            <SelectIcon fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip title="Перемещение холста (H / Пробел)" placement="right" arrow>
          <IconButton
            aria-label="Перемещение холста"
            size="small"
            onClick={() => onToolModeChange('pan')}
            sx={{
              width: BUTTON_SIZE,
              height: BUTTON_SIZE,
              borderRadius: 1.5,
              color: toolMode === 'pan' ? 'primary.main' : 'text.primary',
              bgcolor: toolMode === 'pan' ? 'action.selected' : 'transparent',
              '&:hover': { bgcolor: toolMode === 'pan' ? 'action.selected' : 'action.hover' },
              transition: 'background-color 120ms ease, color 120ms ease',
            }}
          >
            <HandIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Paper>

      <Menu
        anchorEl={menuAnchor}
        open={menuAnchor != null}
        onClose={handleCloseMenu}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        disableRestoreFocus
        slotProps={{ paper: { sx: { maxHeight: 420, width: 240 } } }}
      >
        {BLOCK_DEFINITIONS.map((definition) => (
          <MenuItem key={definition.type} onClick={() => handleCreateBlock(definition.type)}>
            <ListItemIcon>{definition.icon}</ListItemIcon>
            <ListItemText
              primary={definition.label}
              secondary={definition.description}
              slotProps={{
                primary: { sx: { fontSize: '0.875rem' } },
                secondary: { sx: { fontSize: '0.75rem' } },
              }}
            />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
