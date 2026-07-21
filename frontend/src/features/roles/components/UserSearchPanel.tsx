import React, { useCallback, useRef } from 'react';
import {
  Box,
  TextField,
  List,
  ListItemButton,
  ListItemText,
  Typography,
  Skeleton,
  Paper,
  InputAdornment,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import type { UserSearchResult } from '../api/roleAssignmentApi';

interface UserSearchPanelProps {
  query: string;
  results: UserSearchResult[];
  loading: boolean;
  error: string | null;
  selectedUserId: number | null;
  onSearchChange: (query: string) => void;
  onSelectUser: (user: UserSearchResult) => void;
}

export const UserSearchPanel: React.FC<UserSearchPanelProps> = ({
  query,
  results,
  loading,
  error,
  selectedUserId,
  onSearchChange,
  onSelectUser,
}) => {
  const { t } = useTranslation();
  const listRef = useRef<HTMLUListElement>(null);

  const handleKeyDown = useCallback((e: React.KeyboardEvent, user: UserSearchResult) => {
    if (e.key === 'Enter') onSelectUser(user);
  }, [onSelectUser]);

  const handleSearchKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' && results.length > 0 && listRef.current) {
      e.preventDefault();
      const first = listRef.current.querySelector<HTMLElement>('[role="button"]');
      first?.focus();
    }
  }, [results]);

  return (
    <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: '100%' }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5, fontSize: '0.875rem' }}>
        {t('roleAssignment.searchUsers')}
      </Typography>

      <TextField
        fullWidth
        size="small"
        placeholder={t('roleAssignment.searchPlaceholder')}
        value={query}
        onChange={(e) => onSearchChange(e.target.value)}
        onKeyDown={handleSearchKeyDown}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" color="action" />
              </InputAdornment>
            ),
            'aria-label': t('roleAssignment.searchPlaceholder'),
          },
        }}
        sx={{ mb: 1.5 }}
        autoComplete="off"
      />

      {query.trim().length > 0 && query.trim().length < 3 && !/^\d+$/.test(query.trim()) && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, ml: 0.5 }}>
          {t('roleAssignment.searchMinChars')}
        </Typography>
      )}

      <Box sx={{ maxHeight: 500, overflowY: 'auto' }} role="listbox" aria-label={t('roleAssignment.searchUsers')}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Box key={i} sx={{ p: 1.5 }}>
              <Skeleton variant="text" width="70%" />
              <Skeleton variant="text" width="45%" />
              <Skeleton variant="text" width="30%" />
            </Box>
          ))
        ) : error ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
            {t(error as 'roleAssignment.noResults')}
          </Typography>
        ) : results.length === 0 && query.length > 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
            {t('roleAssignment.noResults')}
          </Typography>
        ) : results.length === 0 ? (
          <Typography variant="body2" color="text.disabled" sx={{ p: 2, textAlign: 'center' }}>
            {t('roleAssignment.searchPlaceholder')}
          </Typography>
        ) : (
          <List disablePadding ref={listRef}>
            {results.map((user) => {
              const isSelected = selectedUserId === user.id;
              return (
                <ListItemButton
                  key={user.id}
                  selected={isSelected}
                  onClick={() => onSelectUser(user)}
                  onKeyDown={(e) => handleKeyDown(e, user)}
                  tabIndex={0}
                  role="option"
                  aria-selected={isSelected}
                  sx={{
                    borderRadius: 1,
                    mb: 0.5,
                    bgcolor: isSelected ? 'action.selected' : 'transparent',
                    border: isSelected ? 1 : 0,
                    borderColor: 'primary.main',
                    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                  }}
                >
                  <ListItemText
                    primary={
                      <Typography variant="body2" sx={{ fontWeight: 500 }}>
                        {user.displayName}
                      </Typography>
                    }
                    secondary={
                      <Box component="span" sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                        <Typography variant="caption" color="text.secondary" component="span">
                          {user.email ?? ''}
                        </Typography>
                        <Typography variant="caption" color="text.disabled" component="span">
                          {`${t('roleAssignment.id')}: ${user.id}`}
                        </Typography>
                      </Box>
                    }
                  />
                </ListItemButton>
              );
            })}
          </List>
        )}
      </Box>
    </Paper>
  );
};
