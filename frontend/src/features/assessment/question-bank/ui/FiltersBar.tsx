import React, { useState } from 'react';
import { Box, Button, Chip, FormControl, InputLabel, MenuItem, Select, TextField } from '@mui/material';
import { useBankStore } from '../stores/bankStore';
import { QuestionStatus, QuestionType } from '../../core/enums';

export const FiltersBar: React.FC = () => {
  const filters = useBankStore((s) => s.filters);
  const setFilters = useBankStore((s) => s.setFilters);
  const savedFilters = useBankStore((s) => s.savedFilters);
  const applySavedFilter = useBankStore((s) => s.applySavedFilter);
  const activeSavedFilter = useBankStore((s) => s.activeSavedFilter);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const update = (patch: Partial<typeof filters>) => setFilters({ ...filters, ...patch, page: 1 });

  const activeCount = [
    filters.status, filters.type, filters.difficultyMin,
    filters.subjectId, filters.topicId, filters.chapterId,
  ].filter(Boolean).length;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {/* Saved filters */}
      <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
        {Object.entries(savedFilters).map(([name]) => (
          <Chip
            key={name}
            size="small"
            label={name}
            variant={activeSavedFilter === name ? 'filled' : 'outlined'}
            color={activeSavedFilter === name ? 'primary' : 'default'}
            onClick={() => applySavedFilter(name)}
            sx={{ borderRadius: 1, height: 24, fontWeight: 600, fontSize: '0.7rem' }}
          />
        ))}
      </Box>

      {/* Primary filters */}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
        <TextField
          size="small" placeholder="Search questions..."
          value={filters.search ?? ''}
          onChange={(e) => update({ search: e.target.value || undefined })}
          sx={{ minWidth: 200 }}
        />

        <FormControl size="small" sx={{ minWidth: 110 }}>
          <InputLabel>Status</InputLabel>
          <Select value={filters.status ?? ''} label="Status" onChange={(e) => update({ status: (e.target.value as QuestionStatus) || undefined })}>
            <MenuItem value="">All</MenuItem>
            {Object.values(QuestionStatus).map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </Select>
        </FormControl>

        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Type</InputLabel>
          <Select value={filters.type ?? ''} label="Type" onChange={(e) => update({ type: (e.target.value as QuestionType) || undefined })}>
            <MenuItem value="">All</MenuItem>
            {Object.values(QuestionType).slice(0, 5).map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
          </Select>
        </FormControl>

        <Button size="small" onClick={() => setShowAdvanced(!showAdvanced)} sx={{ textTransform: 'none' }}>
          {showAdvanced ? 'Less filters' : `${activeCount > 0 ? `+${activeCount} active` : 'More filters'}`}
        </Button>
      </Box>

      {/* Advanced filters */}
      {showAdvanced && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <TextField size="small" type="number" label="Min difficulty" value={filters.difficultyMin ?? ''}
            onChange={(e) => update({ difficultyMin: e.target.value ? Number(e.target.value) as 1|2|3|4|5 : undefined })}
            sx={{ width: 120 }} />
          <TextField size="small" type="number" label="Max difficulty" value={filters.difficultyMax ?? ''}
            onChange={(e) => update({ difficultyMax: e.target.value ? Number(e.target.value) as 1|2|3|4|5 : undefined })}
            sx={{ width: 120 }} />
          <TextField size="small" type="number" label="Grade ID" value={filters.gradeId ?? ''}
            onChange={(e) => update({ gradeId: e.target.value ? Number(e.target.value) : undefined })} sx={{ width: 100 }} />
          <TextField size="small" type="number" label="Subject ID" value={filters.subjectId ?? ''}
            onChange={(e) => update({ subjectId: e.target.value ? Number(e.target.value) : undefined })} sx={{ width: 100 }} />
        </Box>
      )}
    </Box>
  );
};
