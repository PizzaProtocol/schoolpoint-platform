import React from 'react';
import { Box, Button } from '@mui/material';
import { Add as AddIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { PermissionCode, usePermissions } from '@/shared/rbac';
import {
  contentLessonCreateRoute,
  contentTopicCreateRoute,
  contentExerciseCreateRoute,
  contentTestCreateRoute,
} from '../../../../app/router/routes';

interface ActionConfig {
  label: string;
  route: string;
  permission: PermissionCode;
  tier: 'primary' | 'secondary' | 'tertiary';
}

const ACTIONS: ActionConfig[] = [
  { label: 'Урок', route: contentLessonCreateRoute(), permission: PermissionCode.LESSON_CREATE, tier: 'primary' },
  { label: 'Тема', route: contentTopicCreateRoute(), permission: PermissionCode.TOPIC_CREATE, tier: 'secondary' },
  { label: 'Упражнение', route: contentExerciseCreateRoute(), permission: PermissionCode.EXERCISE_CREATE, tier: 'tertiary' },
  { label: 'Тест', route: contentTestCreateRoute(), permission: PermissionCode.QUIZ_CREATE, tier: 'tertiary' },
];

/**
 * Быстрые действия создания контента: только реальные маршруты создания.
 * AI-генерация не показывается — соответствующей функциональности нет.
 */
export const QuickActions: React.FC = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermissions();

  const visible = ACTIONS.filter((action) => hasPermission(action.permission));

  return (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      {visible.map((action) => (
        <Button
          key={action.label}
          variant={action.tier === 'primary' ? 'contained' : action.tier === 'secondary' ? 'outlined' : 'text'}
          size="small"
          onClick={() => navigate(action.route)}
          startIcon={<AddIcon sx={{ fontSize: action.tier === 'tertiary' ? 14 : 16 }} />}
          sx={{
            minWidth: action.tier === 'tertiary' ? 100 : 130,
            ...(action.tier === 'tertiary' && { color: 'text.secondary', px: 1 }),
          }}
        >
          {action.label}
        </Button>
      ))}
    </Box>
  );
};