import React, { useState, useCallback, useMemo } from 'react';
import { Box, Button, Chip, FormControl, IconButton, InputAdornment, InputLabel, MenuItem, Paper, Select, TextField, Typography, Tooltip } from '@mui/material';
import { Add as AddIcon, Search as SearchIcon, Clear as ClearIcon, FilterList as FilterIcon } from '@mui/icons-material';
import { useNavigate, generatePath } from 'react-router-dom';
import { ROUTES } from '../../../../app/router/routes';
import { useQuestionList } from '../hooks/useQuestionList';
import { useBankStore } from '../stores/bankStore';
import { useLearningContext } from '../../hooks/useLearningContext';
import { QuestionList } from '../ui/QuestionList';
import { QuestionDetailPanel } from '../ui/QuestionDetailPanel';
import { QuestionContextSelector } from '../ui/QuestionContextSelector';
import { ListSkeleton } from '../../shared/ui/LoadingSkeleton';
import { ErrorBanner } from '../../shared/ui/ErrorBanner';
import { EmptyState } from '../../shared/ui/EmptyState';
import type { Question, QuestionFilters as Filters } from '../../shared/model';

const DEFAULT_FILTERS: Filters = { page: 1, size: 50 };

export const QuestionBankPage: React.FC = () => {
  const navigate = useNavigate();

  const { context, setProgram, setCurriculum, setCurriculumGrade, setCurriculumGradeSubject, setTopic, setSection, setLesson, clearContext } = useLearningContext();

  const [filters, setFilters] = useState<Filters>(() => ({
    ...DEFAULT_FILTERS,
  }));
  const [searchFocused, setSearchFocused] = useState(false);
  const [globalSearch, setGlobalSearch] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const { data, isLoading, isError, refetch } = useQuestionList();
  const selectedId = useBankStore((s) => s.selectedId);
  const selectQuestion = useBankStore((s) => s.selectQuestion);
  const bulkSelection = useBankStore((s) => s.bulkSelection);
  const clearBulk = useBankStore((s) => s.clearBulk);

  const questions = data?.content ?? [];
  const total = data?.totalElements ?? 0;

  const selectedQuestion = useMemo(
    () => questions.find((q) => q.id === selectedId) ?? null,
    [questions, selectedId],
  );

  const hasActivityFilter = Boolean(filters.activityId);

  const handleView = useCallback((q: Question) => {
    navigate(generatePath(ROUTES.assessmentQuestionDetails, { id: q.id }));
  }, [navigate]);

  const handleEdit = useCallback((q: Question) => {
    navigate(generatePath(ROUTES.assessmentQuestionEdit, { id: q.id }));
  }, [navigate]);

  const activeContextCount = Object.values(context).filter((v) => v !== undefined).length;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      {/* Breadcrumbs */}
      <Typography variant="caption" color="text.disabled" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Typography variant="caption" component="span" onClick={() => navigate(ROUTES.content)}
          sx={{ cursor: 'pointer', '&:hover': { color: 'primary.main' } }}>
          Контент-центр
        </Typography>
        <Typography variant="caption" component="span">›</Typography>
        <Typography variant="caption" component="span" sx={{ fontWeight: 600, color: 'text.primary' }}>
          Банк вопросов
        </Typography>
      </Typography>

      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, letterSpacing: '-0.02em', mb: 0.5 }}>
            Банк вопросов
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Просмотр и управление вопросами в контексте учебной программы.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => navigate(ROUTES.assessmentQuestionsNew)}
          sx={{ textTransform: 'none', fontWeight: 600, borderRadius: 1.5, px: 2.5, py: 1, bgcolor: '#2e7d32', '&:hover': { bgcolor: '#1b5e20' } }}
        >
          Создать вопрос
        </Button>
      </Box>

      {/* Context selector */}
      <QuestionContextSelector
        context={context}
        setProgram={setProgram}
        setCurriculum={setCurriculum}
        setCurriculumGrade={setCurriculumGrade}
        setCurriculumGradeSubject={setCurriculumGradeSubject}
        setTopic={setTopic}
        setSection={setSection}
        setLesson={setLesson}
        clearContext={clearContext}
      />

      {/* Activity info bar */}
      {hasActivityFilter && (
        <Paper variant="outlined" sx={{ px: 2.5, py: 1.5, borderRadius: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Активность:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>#{filters.activityId}</Typography>
            </Box>
            <Typography variant="caption" color="text.disabled">|</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Вопросов:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>{total}</Typography>
            </Box>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Typography variant="caption" color={!globalSearch ? 'text.primary' : 'text.disabled'}
              onClick={() => setGlobalSearch(false)}
              sx={{ cursor: 'pointer', fontWeight: !globalSearch ? 600 : 400, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Внутри
            </Typography>
            <Typography variant="caption" color="text.disabled">|</Typography>
            <Typography variant="caption" color={globalSearch ? 'text.primary' : 'text.disabled'}
              onClick={() => setGlobalSearch(true)}
              sx={{ cursor: 'pointer', fontWeight: globalSearch ? 600 : 400, fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Глобально
            </Typography>
          </Box>
        </Paper>
      )}

      {/* Search + filters */}
      {hasActivityFilter && (
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField
            size="small"
            placeholder="Поиск по тексту вопроса..."
            value={filters.search ?? ''}
            onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value || undefined, page: 1 }))}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            sx={{ minWidth: 280 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color={searchFocused ? 'primary' : 'disabled'} />
                </InputAdornment>
              ),
              endAdornment: filters.search ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setFilters((prev) => ({ ...prev, search: undefined, page: 1 }))}>
                    <ClearIcon fontSize="small" />
                  </IconButton>
                </InputAdornment>
              ) : null,
            }}
          />

          <FormControl size="small" sx={{ minWidth: 110 }}>
            <InputLabel>Статус</InputLabel>
            <Select value={filters.status ?? ''} label="Статус" onChange={(e) => setFilters((prev) => ({ ...prev, status: (e.target.value || undefined) as import('../../types/question').QuestionStatus | undefined, page: 1 }))}>
              <MenuItem value="">Все</MenuItem>
              <MenuItem value="DRAFT">Черновик</MenuItem>
              <MenuItem value="PUBLISHED">Опубликовано</MenuItem>
              <MenuItem value="ARCHIVED">Архив</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 100 }}>
            <InputLabel>Тип</InputLabel>
            <Select value={filters.type ?? ''} label="Тип" onChange={(e) => setFilters((prev) => ({ ...prev, type: (e.target.value || undefined) as import('../../types/question').QuestionType | undefined, page: 1 }))}>
              <MenuItem value="">Все</MenuItem>
              <MenuItem value="SINGLE_CHOICE">Один выбор</MenuItem>
              <MenuItem value="MULTIPLE_CHOICE">Множественный</MenuItem>
              <MenuItem value="TRUE_FALSE">Верно/Неверно</MenuItem>
              <MenuItem value="SHORT_TEXT">Текст</MenuItem>
              <MenuItem value="NUMBER">Число</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 90 }}>
            <InputLabel>Сложность</InputLabel>
            <Select value={filters.difficultyMin ?? ''} label="Сложность"
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) as 1|2|3|4|5 : undefined;
                setFilters((prev) => ({ ...prev, difficultyMin: val, difficultyMax: val, page: 1 }));
              }}>
              <MenuItem value="">Все</MenuItem>
              {[1,2,3,4,5].map((d) => <MenuItem key={d} value={d}>{'●'.repeat(d)}{'○'.repeat(5-d)}</MenuItem>)}
            </Select>
          </FormControl>

          <Tooltip title="Дополнительные фильтры">
            <IconButton size="small" onClick={() => setShowFilters(!showFilters)} sx={{ color: showFilters ? 'primary.main' : 'text.secondary' }}>
              <FilterIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )}

      {/* Empty state — no context selected */}
      {!hasActivityFilter && activeContextCount === 0 && (
        <Paper variant="outlined" sx={{ textAlign: 'center', py: 12, px: 3, borderRadius: 2 }}>
          <Box sx={{ fontSize: 56, mb: 2, color: 'text.disabled' }}>📋</Box>
          <Typography variant="h5" sx={{ fontWeight: 600, mb: 1, color: 'text.secondary' }}>
            Банк вопросов
          </Typography>
          <Typography variant="body2" color="text.disabled" sx={{ mb: 3, maxWidth: 400, mx: 'auto' }}>
            Выберите место в учебной программе для просмотра вопросов.
          </Typography>
        </Paper>
      )}

      {/* Main workspace — only when activity is selected */}
      {hasActivityFilter && (
        <Paper variant="outlined" sx={{ flex: 1, display: 'flex', overflow: 'hidden', borderRadius: 2, minHeight: 480 }}>
          {/* Left panel — question list */}
          <Box sx={{ width: '60%', borderRight: '1px solid', borderColor: 'divider', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            {isLoading ? (
              <ListSkeleton rows={10} />
            ) : isError ? (
              <ErrorBanner onRetry={refetch} />
            ) : questions.length === 0 ? (
              <EmptyState title="Вопросы не найдены" description="В этой активности пока нет вопросов." />
            ) : (
              <QuestionList
                questions={questions}
                onSelect={(q) => selectQuestion(q.id)}
                onEdit={handleEdit}
              />
            )}
          </Box>

          {/* Right panel — question inspector */}
          <Box sx={{ width: '40%', overflow: 'auto', minWidth: 0 }}>
            <QuestionDetailPanel
              question={selectedQuestion}
              isLoading={isLoading && !!selectedId}
              onEdit={() => selectedQuestion && handleEdit(selectedQuestion)}
              onView={handleView}
            />
          </Box>
        </Paper>
      )}

      {/* Bulk operations */}
      {bulkSelection.size > 0 && (
        <Paper sx={{ px: 2.5, py: 1.5, borderRadius: 2, display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: 'action.selected', border: '1px solid', borderColor: 'primary.light' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>Выбрано: {bulkSelection.size}</Typography>
          <Chip size="small" label="Опубликовать" onClick={() => {}} sx={{ borderRadius: 1, cursor: 'pointer' }} />
          <Chip size="small" label="Архивировать" onClick={() => {}} sx={{ borderRadius: 1, cursor: 'pointer' }} />
          <Chip size="small" label="Удалить" onClick={() => {}} sx={{ borderRadius: 1, cursor: 'pointer' }} />
          <Chip size="small" label="Изменить активность" onClick={() => {}} sx={{ borderRadius: 1, cursor: 'pointer' }} />
          <Box sx={{ flex: 1 }} />
          <Typography variant="caption" color="text.secondary" onClick={clearBulk} sx={{ cursor: 'pointer', fontWeight: 600 }}>
            Очистить
          </Typography>
        </Paper>
      )}

      {/* Pagination */}
      {hasActivityFilter && total > 0 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5, pt: 0.5 }}>
          {Array.from({ length: Math.min(data?.totalPages ?? 1, 10) }).map((_, i) => (
            <Box key={i} onClick={() => setFilters((prev) => ({ ...prev, page: i + 1 }))}
              sx={{
                width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: 'pointer', fontSize: '0.75rem', fontWeight: filters.page === i + 1 ? 700 : 400,
                bgcolor: filters.page === i + 1 ? 'primary.main' : 'transparent',
                color: filters.page === i + 1 ? '#fff' : 'text.secondary',
                transition: 'all 0.15s',
                '&:hover': { bgcolor: filters.page === i + 1 ? 'primary.dark' : 'action.hover' },
              }}>
              {i + 1}
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
};
