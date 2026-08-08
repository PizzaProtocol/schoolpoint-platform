import React, { useState } from 'react';
import { Box, Button, ClickAwayListener, Grow, MenuItem, MenuList, Paper, Popper } from '@mui/material';
import { Add as AddIcon, AutoAwesome as AiIcon, ExpandMore as ExpandIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import {
  contentLessonCreateRoute,
  contentTopicCreateRoute,
  contentExerciseCreateRoute,
  contentTestCreateRoute,
} from '../../../../app/router/routes';

interface ActionConfig {
  label: string;
  route: string;
  aiRoute: string;
  tier: 'primary' | 'secondary' | 'tertiary';
}

const ACTIONS: ActionConfig[] = [
  { label: 'Урок', route: contentLessonCreateRoute(), aiRoute: contentLessonCreateRoute({ ai: true }), tier: 'primary' },
  { label: 'Тема', route: contentTopicCreateRoute(), aiRoute: contentTopicCreateRoute({ ai: true }), tier: 'secondary' },
  { label: 'Упражнение', route: contentExerciseCreateRoute(), aiRoute: contentExerciseCreateRoute({ ai: true }), tier: 'tertiary' },
  { label: 'Тест', route: contentTestCreateRoute(), aiRoute: contentTestCreateRoute({ ai: true }), tier: 'tertiary' },
];

export const QuickActions: React.FC = () => {
  const navigate = useNavigate();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

  const handleToggle = (index: number, el: HTMLElement) => {
    if (openIndex === index) {
      setOpenIndex(null);
      setAnchorEl(null);
    } else {
      setOpenIndex(index);
      setAnchorEl(el);
    }
  };

  const handleClose = () => {
    setOpenIndex(null);
    setAnchorEl(null);
  };

  const handleNavigate = (route: string) => {
    handleClose();
    navigate(route);
  };

  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      {ACTIONS.map((action, index) => {
        const isPrimary = action.tier === 'primary';
        const isSecondary = action.tier === 'secondary';
        const isTertiary = action.tier === 'tertiary';

        return (
          <Box key={action.label}>
            <Button
              variant={isPrimary ? 'contained' : isSecondary ? 'outlined' : 'text'}
              size="small"
              onClick={(e) => handleToggle(index, e.currentTarget)}
              endIcon={isPrimary ? <ExpandIcon /> : undefined}
              sx={{
                minWidth: isTertiary ? 100 : 130,
                justifyContent: 'space-between',
                ...(isTertiary && {
                  color: 'text.secondary',
                  px: 1,
                }),
              }}
            >
              <AddIcon sx={{ mr: 0.5, fontSize: isTertiary ? 14 : 16 }} />
              {action.label}
            </Button>
            <Popper
              open={openIndex === index}
              anchorEl={openIndex === index ? anchorEl : null}
              placement="bottom-start"
              transition
              sx={{ zIndex: 1300 }}
            >
              {({ TransitionProps }) => (
                <Grow {...TransitionProps} style={{ transformOrigin: 'top left' }}>
                  <Paper variant="outlined" sx={{ mt: 0.5, minWidth: 200 }}>
                    <ClickAwayListener onClickAway={handleClose}>
                      <MenuList>
                        <MenuItem onClick={() => handleNavigate(action.route)}>
                          Создать вручную
                        </MenuItem>
                        <MenuItem onClick={() => handleNavigate(action.aiRoute)} sx={{ color: 'primary.main' }}>
                          <AiIcon sx={{ mr: 1, fontSize: 18 }} /> Создать с AI
                        </MenuItem>
                      </MenuList>
                    </ClickAwayListener>
                  </Paper>
                </Grow>
              )}
            </Popper>
          </Box>
        );
      })}
    </Box>
  );
};
