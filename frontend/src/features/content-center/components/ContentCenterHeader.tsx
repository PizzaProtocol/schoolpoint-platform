import React from 'react';
import { Box, Chip, FormControl, InputAdornment, MenuItem, Select, TextField, Typography } from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';

export const ContentCenterHeader: React.FC = () => {
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
        <Typography variant="h5" sx={{ fontWeight: 700 }}>Контент-центр</Typography>
        <Chip label="Ctrl+K" size="small" variant="outlined" sx={{ borderRadius: 1, fontSize: '0.65rem', color: 'text.disabled', borderColor: 'divider' }} />
      </Box>
      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          placeholder="Поиск предметов, тем, уроков…"
          sx={{ flex: 1, minWidth: 260 }}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start"><SearchIcon sx={{ color: 'text.secondary', fontSize: 20 }} /></InputAdornment> },
          }}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">Все классы</MenuItem>
            <MenuItem value="5">5 класс</MenuItem>
            <MenuItem value="6">6 класс</MenuItem>
            <MenuItem value="7">7 класс</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">Все предметы</MenuItem>
            <MenuItem value="math">Математика</MenuItem>
            <MenuItem value="russian">Русский язык</MenuItem>
            <MenuItem value="biology">Биология</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <Select defaultValue="" displayEmpty>
            <MenuItem value="">Все статусы</MenuItem>
            <MenuItem value="full">Заполнено</MenuItem>
            <MenuItem value="partial">Частично</MenuItem>
            <MenuItem value="empty">Пусто</MenuItem>
          </Select>
        </FormControl>
      </Box>
    </Box>
  );
};
