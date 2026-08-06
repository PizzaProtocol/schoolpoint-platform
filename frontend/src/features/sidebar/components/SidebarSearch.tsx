import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import {
  Box,
  IconButton,
  InputBase,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Popper,
  ClickAwayListener,
  Typography,
} from '@mui/material';
import { Search as SearchIcon, Close as CloseIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../../../shared/i18n/useTranslation';
import { NavigationLabelResolver } from '../../../shared/navigation/services/NavigationLabelResolver';
import { getNavigationIndex } from '../../../shared/navigation/services/NavigationIndexService';
import { resolveIconWithFallback } from '../services/IconResolver';

const R = { inner: 2, chip: '6px' };

interface SidebarSearchProps {
  collapsed: boolean;
}

export const SidebarSearch: React.FC<SidebarSearchProps> = React.memo(({ collapsed }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const index = getNavigationIndex();
    if (!index.isBuilt()) return [];
    const all = index.getAllNodes();
    const lower = query.trim().toLowerCase();
    return all.filter((node) => {
      const label = (NavigationLabelResolver.resolveLabel(node, t) ?? '').toLowerCase();
      if (label.includes(lower)) return true;
      if (node.description?.toLowerCase().includes(lower)) return true;
      if (node.featureCode?.toLowerCase().includes(lower)) return true;
      return false;
    }).slice(0, 8);
  }, [query, t]);

  useEffect(() => {
    setSelectedIndex(-1);
  }, [results.length]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setOpen(true);
  }, []);

  const handleSelect = useCallback(
    (code: string) => {
      const index = getNavigationIndex();
      const node = index.getByCode(code);
      if (node?.resolvedRoute) navigate(node.resolvedRoute);
      setQuery('');
      setOpen(false);
    },
    [navigate],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'Escape':
          setOpen(false);
          inputRef.current?.blur();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex((prev) => (prev < results.length - 1 ? prev + 1 : 0));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (selectedIndex >= 0 && selectedIndex < results.length) {
            handleSelect(results[selectedIndex].code);
          }
          break;
      }
    },
    [results, selectedIndex, handleSelect],
  );

  if (collapsed) return null;

  return (
    <ClickAwayListener onClickAway={() => setOpen(false)}>
      <Box ref={anchorRef} sx={{ px: 1.5, pb: 1 }}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            borderRadius: '6px',
            bgcolor: 'action.hover',
            px: 1.25,
            height: 30,
            transition: 'background-color 0.2s ease',
            '&:focus-within': { bgcolor: 'action.selected' },
          }}
          onClick={() => inputRef.current?.focus()}
        >
          <SearchIcon sx={{ fontSize: 15, color: 'text.disabled', mr: 0.75 }} />
          <InputBase
            inputRef={inputRef}
            placeholder={NavigationLabelResolver.resolveRaw('navigation.search', t)}
            value={query}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            onFocus={() => query.trim() && setOpen(true)}
            sx={{ flex: 1, fontSize: '0.8rem' }}
          />
          {query && (
            <IconButton size="small" onClick={() => { setQuery(''); inputRef.current?.focus(); }} sx={{ width: 18, height: 18 }}>
              <CloseIcon sx={{ fontSize: 12 }} />
            </IconButton>
          )}
          {!query && (
            <Typography variant="caption" sx={{ color: 'text.disabled', ml: 0.5, fontSize: '0.6rem', opacity: 0.5 }}>
              ⌘K
            </Typography>
          )}
        </Box>

        <Popper
          open={open && query.trim().length > 0}
          anchorEl={anchorRef.current}
          placement="bottom-start"
          style={{ zIndex: 1400, width: anchorRef.current?.offsetWidth }}
        >
          <Paper elevation={8} sx={{ mt: 0.5, borderRadius: R.inner, maxHeight: 320, overflow: 'auto' }}>
            {results.length === 0 ? (
              <Box sx={{ px: 2, py: 2, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                  {t('navigation.noResults', { query })}
                </Typography>
              </Box>
            ) : (
              <List disablePadding>
                {results.map((node, i) => (
                  <ListItemButton
                    key={node.code}
                    selected={i === selectedIndex}
                    onClick={() => handleSelect(node.code)}
                    sx={{ borderRadius: R.inner, mx: 0.5, my: 0.25 }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      {React.createElement(resolveIconWithFallback(node.icon), { sx: { fontSize: 16 } })}
                    </ListItemIcon>
                    <ListItemText
                      primary={NavigationLabelResolver.resolveLabel(node, t)}
                      primaryTypographyProps={{ variant: 'body2', fontSize: '0.825rem' }}
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </Paper>
        </Popper>
      </Box>
    </ClickAwayListener>
  );
});
