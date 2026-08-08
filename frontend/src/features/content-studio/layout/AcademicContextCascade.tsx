import React from 'react';
import {
  Box, Typography,
  CircularProgress, Button,
  FormControl, InputLabel, Select, MenuItem, FormHelperText,
  type SxProps, type Theme,
} from '@mui/material';
import {
  ArrowForward as ArrowIcon,
  Refresh as RefreshIcon,
  School as SchoolIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { adminProgramStructureRoute } from '../../../app/router/routes';
import { useActivePrograms } from '@/shared/context/academic/useActivePrograms';
import { useContextSubjects } from '../hooks/useContextSubjects';
import { useContextGradesByProgram } from '../hooks/useContextGradesByProgram';
import { useEducationSystemsList } from '@/features/reference/education-systems/hooks/useEducationSystems';
import { useUpdateContextSelection } from '@/shared/context/academic/useAcademicContext';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { tokens } from '../../../shared/design-system/tokens';
import { PublishedProgramBanner } from '../components/PublishedProgramBanner';
import type { AcademicContext } from '@/shared/context/academic/academic-context.types';

const LEVEL_HEIGHT = 56;
const LEVEL_MIN_WIDTH = 190;
const ARROW_SX: SxProps<Theme> = { fontSize: 16, color: 'text.disabled', mx: 0.5, flexShrink: 0 };

interface LevelState {
  disabled: boolean;
  loading: boolean;
  error: Error | null;
  items: { id: number; name: string }[];
  value: number | undefined;
}

interface LevelSelectEmptyState {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

interface LevelSelectProps {
  label: string;
  state: LevelState;
  onChange: (item: { id: number; name: string }) => void;
  placeholder: string;
  emptyLabel: string;
  emptyDetail: string;
  emptyState?: LevelSelectEmptyState;
}

const LevelSelect: React.FC<LevelSelectProps> = ({
  label, state, onChange, placeholder, emptyLabel, emptyDetail, emptyState,
}) => {
  const hasItems = state.items.length > 0;
  const showEmpty = !state.loading && !state.error && !hasItems && !state.disabled;
  const showEmptyState = showEmpty && emptyState;
  const showLegacyEmpty = showEmpty && !emptyState;
  const showError = state.error != null;
  const showDropdown = hasItems && !state.loading && !state.error;

  if (showEmptyState) {
    return (
      <FormControl
        size="small"
        error={showError}
        disabled={state.disabled && !state.loading}
        sx={{ minWidth: LEVEL_MIN_WIDTH }}
      >
        <InputLabel sx={{ fontSize: '0.8rem' }}>{label}</InputLabel>
        <Select
          value=""
          label={label}
          displayEmpty
          disabled
          sx={{
            height: LEVEL_HEIGHT,
            fontSize: '0.8rem',
            '& .MuiSelect-select': { display: 'flex', alignItems: 'center' },
          }}
          renderValue={() => (
            <Typography variant="body2" color="text.secondary">{placeholder}</Typography>
          )}
        >
          <MenuItem disabled>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <CircularProgress size={13} />
              <Typography variant="body2">{placeholder}</Typography>
            </Box>
          </MenuItem>
        </Select>
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-start',
            gap: tokens.spacing.s2,
            px: 1.5,
            py: 1.5,
            mt: 0.5,
            borderRadius: 1,
            border: '1px dashed',
            borderColor: 'divider',
            bgcolor: 'action.hover',
          }}
        >
          {emptyState.icon && (
            <Box sx={{ color: 'text.secondary', '& .material-symbols-rounded': { fontSize: 28 } }}>
              {emptyState.icon}
            </Box>
          )}
          <Typography variant="body2" sx={{ fontWeight: tokens.font.weightSection }}>
            {emptyState.title}
          </Typography>
          {emptyState.description && (
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'normal' }}>
              {emptyState.description}
            </Typography>
          )}
          {emptyState.actions && (
            <Box sx={{ mt: tokens.spacing.s1 }}>
              {emptyState.actions}
            </Box>
          )}
        </Box>
      </FormControl>
    );
  }

  return (
    <FormControl
      size="small"
      error={showError}
      disabled={state.disabled && !state.loading}
      sx={{ minWidth: LEVEL_MIN_WIDTH, height: LEVEL_HEIGHT }}
    >
      <InputLabel sx={{ fontSize: '0.8rem' }}>{label}</InputLabel>
      <Select
        value={state.value ?? ''}
        label={label}
        onChange={(e) => {
          const id = Number(e.target.value);
          const item = state.items.find((i) => i.id === id);
          if (item) onChange(item);
        }}
        displayEmpty={showLegacyEmpty}
        sx={{ height: LEVEL_HEIGHT, fontSize: '0.8rem', '& .MuiSelect-select': { display: 'flex', alignItems: 'center' } }}
        renderValue={showLegacyEmpty ? () => <Typography variant="body2" color="text.secondary">{placeholder}</Typography> : undefined}
      >
        {state.loading && (
          <MenuItem disabled sx={{ display: 'flex', gap: 1 }}>
            <CircularProgress size={13} />
            <Typography variant="body2">Загрузка...</Typography>
          </MenuItem>
        )}
        {showLegacyEmpty && (
          <MenuItem disabled sx={{ flexDirection: 'column', alignItems: 'flex-start', py: 1.5 }}>
            <Typography variant="body2" fontWeight={600}>{emptyLabel}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.25, whiteSpace: 'normal' }}>{emptyDetail}</Typography>
          </MenuItem>
        )}
        {showDropdown && state.items.map((item) => (
          <MenuItem key={item.id} value={item.id} sx={{ fontSize: '0.8rem' }}>{item.name}</MenuItem>
        ))}
      </Select>
      {showError && (
        <FormHelperText sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mx: 0, fontSize: '0.7rem' }}>
          <span>Ошибка загрузки</span>
          <Button size="small" variant="text" onClick={() => {}} sx={{ minWidth: 0, p: 0, fontSize: '0.7rem', textTransform: 'none', textDecoration: 'underline', color: 'error.main' }}>
            Повторить
          </Button>
          <RefreshIcon sx={{ fontSize: 12, cursor: 'pointer', color: 'error.main' }} />
        </FormHelperText>
      )}
    </FormControl>
  );
};

interface AcademicContextCascadeProps {
  editing: AcademicContext;
  layout: 'row' | 'column';
  onApply?: () => void;
  onCancel?: () => void;
  applying?: boolean;
  isDirty?: boolean;
  showApplyButton?: boolean;
  hideButtons?: boolean;
}

export const AcademicContextCascade: React.FC<AcademicContextCascadeProps> = ({
  editing, layout, onApply, onCancel, applying = false, isDirty = false, showApplyButton = false, hideButtons = false,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const updateSelection = useUpdateContextSelection();
  const { data: educationSystems = [], isLoading: esysLoading } = useEducationSystemsList();
  const { data: programs, isLoading: programsLoading, error: programsError } = useActivePrograms();
  const { data: subjectsLocal, isLoading: subjectsLocalLoading, error: subjectsLocalError } = useContextSubjects(editing.programId, editing.gradeId);
  const { data: gradesLocal, isLoading: gradesLocalLoading, error: gradesLocalError } = useContextGradesByProgram(editing.programId);

  const filteredPrograms = programs?.filter((p) => p.educationSystemId === editing.educationSystemId);
  const selectedPublishedProgram = filteredPrograms?.find(
    (p) => p.id === editing.programId && p.status === 'PUBLISHED',
  );

  const sysLoading = esysLoading && educationSystems.length === 0;
  const progDisabled = editing.educationSystemId == null;
  const gradeDisabled = editing.programId == null;
  const subjDisabled = editing.gradeId == null;
  const hasFullContext = editing.educationSystemId != null && editing.programId != null && editing.gradeId != null && editing.subjectId != null;

  const gradeEmptyState: LevelSelectEmptyState | undefined = editing.programId != null
    ? {
        title: t('context.structureMissingTitle'),
        description: t('context.structureMissingDescription'),
        icon: <SchoolIcon />,
        actions: (
          <Button
            variant="contained"
            size="small"
            onClick={() => { if (editing.programId != null) navigate(adminProgramStructureRoute(editing.programId)); }}
            sx={{ textTransform: 'none' }}
          >
            {t('context.openProgramStructure')}
          </Button>
        ),
      }
    : undefined;

  const cascade = (
    <>
      <LevelSelect label="Образовательная система"
        state={{ disabled: false, loading: sysLoading, error: null, items: educationSystems, value: editing.educationSystemId }}
        onChange={(item) => updateSelection('educationSystemId', item)}
        placeholder="Выберите систему" emptyLabel="Нет образовательных систем" emptyDetail="Создайте систему в разделе «Образовательные системы»." />
      {layout === 'row' && <ArrowIcon sx={{ ...ARROW_SX, opacity: editing.educationSystemId != null ? 1 : 0.25 }} />}

      <LevelSelect label="Программа"
        state={{ disabled: progDisabled, loading: programsLoading && editing.educationSystemId != null, error: programsError, items: filteredPrograms ?? [], value: editing.programId }}
        onChange={(item) => updateSelection('programId', item)}
        placeholder="Выберите программу" emptyLabel="Нет программ" emptyDetail="Для выбранной образовательной системы не создано ни одной программы." />
      {layout === 'row' && <ArrowIcon sx={{ ...ARROW_SX, opacity: editing.programId != null ? 1 : 0.25 }} />}

      <LevelSelect label="Класс"
        state={{ disabled: gradeDisabled, loading: gradesLocalLoading && editing.programId != null, error: gradesLocalError, items: gradesLocal ?? [], value: editing.gradeId }}
        onChange={(item) => updateSelection('gradeId', item)}
        placeholder="Выберите класс"
        emptyLabel={t('context.structureMissingTitle')}
        emptyDetail=""
        emptyState={gradeEmptyState} />
      {layout === 'row' && <ArrowIcon sx={{ ...ARROW_SX, opacity: editing.gradeId != null ? 1 : 0.25 }} />}

      <LevelSelect label="Предмет"
        state={{ disabled: subjDisabled, loading: subjectsLocalLoading && editing.gradeId != null, error: subjectsLocalError, items: subjectsLocal ?? [], value: editing.subjectId }}
        onChange={(item) => updateSelection('subjectId', item)}
        placeholder="Выберите предмет" emptyLabel="Нет предметов" emptyDetail="Для выбранного класса не назначены предметы." />
    </>
  );

  if (layout === 'column') {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {cascade}
        {selectedPublishedProgram && (
          <PublishedProgramBanner programId={selectedPublishedProgram.id} />
        )}
        {!hideButtons && (
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 0.5 }}>
            <Button size="small" onClick={onCancel} sx={{ fontSize: '0.75rem' }}>Отмена</Button>
            <Button size="small" variant="contained" disabled={editing.subjectId == null || applying} onClick={onApply} sx={{ fontSize: '0.75rem' }}>
              {applying ? <CircularProgress size={13} sx={{ color: 'inherit' }} /> : 'Применить'}
            </Button>
          </Box>
        )}
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', height: LEVEL_HEIGHT, gap: 0 }}>
        {cascade}
        {isDirty && hasFullContext && showApplyButton && (
          <Button
            variant="contained"
            size="small"
            onClick={onApply}
            disabled={applying}
            sx={{ ml: 1.5, height: 36, fontSize: '0.8rem', textTransform: 'none', flexShrink: 0 }}
          >
            {applying ? <CircularProgress size={14} sx={{ color: 'inherit' }} /> : 'Применить'}
          </Button>
        )}
      </Box>
      {selectedPublishedProgram && (
        <Box sx={{ mt: 1 }}>
          <PublishedProgramBanner programId={selectedPublishedProgram.id} />
        </Box>
      )}
    </Box>
  );
};
